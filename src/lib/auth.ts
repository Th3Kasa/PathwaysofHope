import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { Pool } from "pg";
import { sql } from "@/lib/db";

// ─── Better Auth (admin authentication) ────────────────────────────────────
// Email + password auth backed by the same Neon Postgres database the rest of
// the app uses. Registration is closed after the first account: the first
// sign-up becomes the admin, and every later sign-up is rejected. No email
// matching required, so the client and server can't drift out of sync.
//
// Required env:
//   DATABASE_URL          Neon connection string (use the -pooler endpoint)
//   BETTER_AUTH_SECRET    long random secret (openssl rand -base64 32)
//   NEXT_PUBLIC_SITE_URL  e.g. https://pathwaysofhope.org.au (optional on Vercel)

// Resolve the site URL from explicit config first, then Vercel's own env vars.
// If none are set we leave it undefined so Better Auth infers it from the
// request — never fall back to localhost, which would reject production calls.
const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const vercelUrl = process.env.VERCEL_URL;
const SITE_URL =
  process.env.BETTER_AUTH_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  (vercelProd ? `https://${vercelProd}` : undefined) ||
  (vercelUrl ? `https://${vercelUrl}` : undefined);

const trustedOrigins = [
  process.env.NEXT_PUBLIC_SITE_URL,
  vercelProd ? `https://${vercelProd}` : undefined,
  vercelUrl ? `https://${vercelUrl}` : undefined,
].filter((u): u is string => Boolean(u));

export const auth = betterAuth({
  database: new Pool({ connectionString: process.env.DATABASE_URL }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: SITE_URL,
  trustedOrigins,
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    // No email-verification step for a single internal admin account.
    requireEmailVerification: false,
  },
  databaseHooks: {
    user: {
      create: {
        // Single-admin bootstrap: allow the very first account to be created,
        // then close registration. Whoever sets it up first is the admin.
        before: async (user) => {
          const existing = (await sql`SELECT 1 FROM "user" LIMIT 1`) as unknown[];
          if (existing.length > 0) {
            throw new Error("An admin account already exists — sign in instead.");
          }
          return { data: user };
        },
      },
    },
  },
  // Must be last so Set-Cookie headers from sign-in/out are persisted in Next.
  plugins: [nextCookies()],
});
