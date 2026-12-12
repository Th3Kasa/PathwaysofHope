"use client";

import { useLang, LANGS, type Lang } from "@/lib/i18n";

/**
 * Compact EN / ع segmented control. Lives top-right in the nav and adapts
 * to the transparent (over-hero) and scrolled (solid) header states.
 */
export function LanguageToggle({ scrolled = false }: { scrolled?: boolean }) {
  const { lang, setLang } = useLang();

  return (
    <div
      className="inline-flex items-center rounded-full p-0.5 border border-border/60 dark:border-border/40"
      role="group"
      aria-label="Select language"
    >
      {LANGS.map((l) => {
        const active = lang === l.code;
        return (
          <button
            key={l.code}
            onClick={() => setLang(l.code as Lang)}
            aria-pressed={active}
            lang={l.code}
            className={`px-2.5 py-1 text-xs font-semibold rounded-full transition-colors duration-200 ${
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground dark:hover:text-foreground"
            }`}
            title={l.label}
          >
            {l.code === "ar" ? "ع" : "EN"}
          </button>
        );
      })}
    </div>
  );
}
