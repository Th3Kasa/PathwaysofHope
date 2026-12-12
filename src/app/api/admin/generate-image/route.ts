import { NextRequest, NextResponse } from "next/server";
import { isAuthed } from "@/lib/admin/auth";
import { uploadFile, dbSetImage } from "@/lib/admin/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MUAPI_BASE = "https://api.muapi.ai/api/v1";
const MODEL = "flux-2-pro";

async function pollResult(requestId: string, apiKey: string): Promise<string> {
  const maxAttempts = 20; // 20 × 2s = 40s max, leaving headroom within the 60s function limit
  for (let i = 0; i < maxAttempts; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const res = await fetch(`${MUAPI_BASE}/predictions/${requestId}/result`, {
      headers: { "x-api-key": apiKey },
    });
    if (!res.ok) throw new Error(`Poll failed: ${res.status}`);
    const data = await res.json();
    // MUAPI returns results in `outputs` (array). Fall back to `output` for safety.
    const out = data.outputs ?? data.output;
    if (out && (!Array.isArray(out) || out.length > 0)) {
      const outputUrl = Array.isArray(out) ? out[0] : out;
      return String(outputUrl);
    }
    const failed = ["failed", "error", "cancelled"].includes(String(data.status).toLowerCase());
    if (failed) throw new Error(`Image generation failed (status: ${data.status})`);
  }
  throw new Error("Timed out waiting for image");
}

export async function POST(req: NextRequest) {
  if (!(await isAuthed())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const apiKey = process.env.MUAPI_API_KEY_POH;
  if (!apiKey) return NextResponse.json({ error: "MUAPI not configured" }, { status: 503 });

  let goalId: string, prompt: string, commit: boolean;
  try {
    const body = await req.json();
    goalId = String(body.goalId ?? "");
    prompt = String(body.prompt ?? "");
    commit = body.commit !== false;
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  if (!goalId || !prompt) return NextResponse.json({ error: "Invalid goal or prompt" }, { status: 400 });

  const submitRes = await fetch(`${MUAPI_BASE}/${MODEL}`, {
    method: "POST",
    headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, aspect_ratio: "16:9", num_images: 1 }),
  });
  if (!submitRes.ok) {
    const err = await submitRes.text();
    return NextResponse.json({ error: `MUAPI submit failed (${submitRes.status}): ${err.slice(0, 200)}` }, { status: 502 });
  }

  try {
    const submitData = await submitRes.json();
    // Some models return the image directly on submit; otherwise we poll by id.
    // Match the robust shape-handling used by src/lib/translate.ts so a different
    // response key (id / requestId / prediction_id) doesn't break generation.
    const directOut = submitData.outputs ?? submitData.output;
    const directUrl = Array.isArray(directOut) ? directOut[0] : typeof directOut === "string" ? directOut : null;
    const requestId =
      submitData.request_id ?? submitData.id ?? submitData.requestId ?? submitData.prediction_id;

    if (!directUrl && !requestId) {
      return NextResponse.json(
        { error: `Unexpected MUAPI response: ${JSON.stringify(submitData).slice(0, 200)}` },
        { status: 502 }
      );
    }

    const imageUrl = directUrl ? String(directUrl) : await pollResult(String(requestId), apiKey);
    const imgRes = await fetch(imageUrl);
    if (!imgRes.ok) throw new Error(`Failed to download generated image (${imgRes.status})`);
    const imgBuffer = Buffer.from(await imgRes.arrayBuffer());
    const contentType = imgRes.headers.get("content-type") || "image/jpeg";

    const blobUrl = await uploadFile(`sections/${goalId}-ai.jpg`, imgBuffer, contentType);
    if (commit) await dbSetImage(goalId, blobUrl);

    return NextResponse.json({ ok: true, url: blobUrl, committed: commit });
  } catch (e) {
    // Always return a clean JSON error (timeout, download, or Blob upload).
    return NextResponse.json({ error: `Image generation failed: ${(e as Error).message}` }, { status: 502 });
  }
}
