"use client";

import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import { useT, type Dict } from "@/lib/i18n";

const NAV_LINKS: { href: string; label: Dict<string> }[] = [
  { href: "/", label: { en: "Home", ar: "الرئيسية" } },
  { href: "/missions/kapoeta", label: { en: "Kapoeta Shelter", ar: "ملجأ كاپويتا" } },
  { href: "/impact", label: { en: "Impact", ar: "الأثر" } },
  { href: "/about", label: { en: "About Us", ar: "من نحن" } },
  { href: "/newsletter", label: { en: "Updates", ar: "أخبار" } },
  { href: "/governance", label: { en: "Governance", ar: "الحوكمة" } },
  { href: "/financials", label: { en: "Transparency", ar: "الشفافية" } },
  { href: "/reports", label: { en: "Annual Reports", ar: "التقارير السنوية" } },
  { href: "/faq", label: { en: "FAQ", ar: "الأسئلة الشائعة" } },
  { href: "/donate", label: { en: "Give Now", ar: "تبرّع الآن" } },
];

const PROMISES: Dict<string>[] = [
  { en: "100% of donations support the children (less any unavoidable bank, transfer or currency conversion fees)", ar: "100% من التبرّعات تدعم الأطفال (باستثناء أي رسوم بنكية أو تحويل أو تحويل عملة لا مناص منها)" },
  { en: "All travel costs self-funded by volunteers", ar: "المتطوّعون يموّلون كل نفقات سفرهم بأنفسهم" },
  { en: "DGR-endorsed — every gift gets a tax-deductible receipt", ar: "معتمدة كجهة DGR — كل تبرّع يحصل على إيصال معفى من الضرائب" },
  { en: "Full financial transparency on request", ar: "شفافية مالية كاملة عند الطلب" },
];

export function Footer() {
  const t = useT();
  return (
    <motion.footer
      className="bg-foreground text-gold-muted mt-auto relative"
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-50px" }}
      transition={{ duration: 0.6, ease: "easeOut" }}
    >
      {/* Gold accent line */}
      <div className="h-[2px] w-full bg-gold" />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 sm:gap-12 mb-8 sm:mb-12">
          {/* Brand */}
          <div>
            <div className="flex items-center gap-3 mb-4">
              <Image
                src="/logo.png"
                alt="Pathways of Hope logo"
                width={40}
                height={40}
                className="object-contain opacity-90"
              />
              <span
                className="text-gold-foreground text-lg font-semibold"
                style={{ fontFamily: "var(--font-serif)" }}
              >
                {t({ en: "Pathways of Hope", ar: "دروب الأمل" })}
              </span>
            </div>
            <p className="text-sm leading-relaxed text-gold-muted mb-4">
              {t({
                en: "A compassion-driven charity partnering with local leaders to bring safety, dignity, and a future to children in South Sudan.",
                ar: "جمعية خيرية يحرّكها التعاطف، تشارك القادة المحليين لتوفير الأمان والكرامة ومستقبلٍ لأطفال جنوب السودان.",
              })}
            </p>
            <p className="text-xs text-footer-fg">Pathways of Hope Ltd · ABN 40 686 574 630</p>
            <p className="text-xs text-footer-fg mt-1">
              {t({
                en: "Registered with the ACNC · Public company limited by guarantee",
                ar: "مسجّلة لدى ACNC · شركة عامة محدودة بالضمان",
              })}
            </p>
          </div>

          {/* Navigate */}
          <div>
            <h3 className="text-white text-xs font-semibold uppercase tracking-widest mb-5">
              {t({ en: "Navigate", ar: "تصفّح" })}
            </h3>
            <nav className="flex flex-col gap-2.5">
              {NAV_LINKS.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="text-sm text-gold-muted hover:text-gold-foreground transition-colors duration-200"
                >
                  {t(l.label)}
                </Link>
              ))}
            </nav>
          </div>

          {/* Our Promise */}
          <div>
            <h3 className="text-white text-xs font-semibold uppercase tracking-widest mb-5">
              {t({ en: "Our Promise", ar: "وعدنا" })}
            </h3>
            <ul className="flex flex-col gap-3 text-sm text-gold-muted-dark">
              {PROMISES.map((item) => (
                <li key={item.en} className="flex items-start gap-2">
                  <span className="text-gold-foreground mt-0.5 flex-shrink-0">✓</span>
                  <span>{t(item)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="border-t border-footer-border pt-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-footer-fg">
          <span>
            © {new Date().getFullYear()} {t({ en: "Pathways of Hope. All rights reserved.", ar: "دروب الأمل. جميع الحقوق محفوظة." })}
          </span>
          <div className="flex items-center gap-5">
            <Link href="/faq" className="hover:text-gold-muted transition-colors duration-200">
              {t({ en: "FAQ", ar: "الأسئلة الشائعة" })}
            </Link>
            <Link href="/privacy" className="hover:text-gold-muted transition-colors duration-200">
              {t({ en: "Privacy Policy", ar: "سياسة الخصوصية" })}
            </Link>
            <Link href="/terms" className="hover:text-gold-muted transition-colors duration-200">
              {t({ en: "Terms of Use", ar: "شروط الاستخدام" })}
            </Link>
            <Link href="/donate" className="hover:text-gold-muted transition-colors duration-200">
              {t({ en: "Donate", ar: "تبرّع" })}
            </Link>
          </div>
        </div>
      </div>
    </motion.footer>
  );
}
