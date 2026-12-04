"use client";

import { DonateHub } from "@/components/donate-hub";
import { useT, type Dict } from "@/lib/i18n";
import { ShieldCheck, FileText, HeartHandshake, type LucideIcon } from "lucide-react";
import type { Goal } from "@/lib/goals";

interface Props {
  totals: Record<string, { raised: number; supporters: number }> | null;
  imageOverrides?: Record<string, string>;
  captionOverrides?: Record<string, string>;
  goals: Goal[];
}

const TRUST: { icon: LucideIcon; label: Dict<string> }[] = [
  { icon: ShieldCheck, label: { en: "Secure checkout via Stripe", ar: "دفع آمن عبر Stripe" } },
  { icon: FileText, label: { en: "DGR — tax-deductible invoice emailed", ar: "فاتورة معفاة من الضرائب (DGR) تُرسل بالبريد" } },
  { icon: HeartHandshake, label: { en: "100% of donations support the children (less unavoidable fees)", ar: "100% من التبرّعات تدعم الأطفال (باستثناء الرسوم التي لا مناص منها)" } },
];

export function DonateClient({ totals, imageOverrides, captionOverrides, goals }: Props) {
  const t = useT();
  return (
    <div className="bg-muted min-h-screen">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 pt-24 sm:py-20 sm:pt-28">
        <div className="text-center mb-10 sm:mb-14">
          <p className="text-primary text-sm uppercase tracking-widest mb-3 sm:mb-4 font-medium">
            {t({ en: "Give with confidence", ar: "تبرّع بثقة" })}
          </p>
          <h1
            className="text-[2rem] sm:text-5xl font-light text-foreground mb-3 sm:mb-4"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            {t({ en: "Choose where your gift goes.", ar: "اختر إلى أين يذهب تبرّعك." })}
          </h1>
          <p className="text-muted-foreground text-base sm:text-lg max-w-lg mx-auto">
            {t({
              en: "Every dollar reaches the Kapoeta Children's Shelter. Pick a project below to give.",
              ar: "كل دولار يصل إلى ملجأ كاپويتا للأطفال. اختر مشروعًا أدناه للتبرّع.",
            })}
          </p>
        </div>

        <DonateHub totals={totals} imageOverrides={imageOverrides} captionOverrides={captionOverrides} goals={goals} />

        <div className="mt-8 sm:mt-14 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 text-center">
          {TRUST.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label.en} className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Icon className="h-4 w-4 text-primary flex-shrink-0" strokeWidth={2} />
                <span>{t(item.label)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
