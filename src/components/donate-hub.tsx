"use client";

import Link from "next/link";
import { motion, type Variants } from "framer-motion";
import { Sun, Egg, Droplets, HeartHandshake, Baby, Heart, ArrowRight } from "lucide-react";
import { type GoalId, type Goal } from "@/lib/goals";
import { formatAUDFull } from "@/lib/utils";
import { useLang, useT } from "@/lib/i18n";
import { GOAL_AR } from "@/lib/goals-i18n";

interface Props {
  totals: Record<string, { raised: number; supporters: number }> | null;
  imageOverrides?: Record<string, string>;
  captionOverrides?: Record<string, string>;
  goals: Goal[];
}

const ICONS: Record<GoalId, React.ElementType> = {
  "solar-system": Sun,
  "chicken-coop": Egg,
  "water-pump": Droplets,
  "ongoing-operations": HeartHandshake,
  "sponsor-a-child": Baby,
  "where-most-needed": Heart,
};

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 28 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] } },
};
const stagger: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.1 } } };

function hrefFor(goal: Goal): string {
  return goal.kind === "bundle" ? `/donate/${goal.id}/parts` : `/donate/${goal.id}`;
}

export function DonateHub({ totals, goals }: Props) {
  const { lang } = useLang();
  const t = useT();
  return (
    <motion.div
      className="grid grid-cols-1 md:grid-cols-2 gap-6"
      initial="hidden"
      animate="show"
      variants={stagger}
    >
      {goals.map((goal) => {
        const Icon = ICONS[goal.id as GoalId] ?? Heart;
        const arGoal = GOAL_AR[goal.id as GoalId];
        const title = lang === "ar" && arGoal ? arGoal.title : goal.title;
        const short = lang === "ar" && arGoal ? arGoal.short : goal.short;
        const unitLabel = lang === "ar" && arGoal ? (arGoal.unitLabel ?? goal.unitLabel) : goal.unitLabel;
        const raised = totals?.[goal.id]?.raised ?? 0;
        const supporters = totals?.[goal.id]?.supporters ?? 0;
        const pct = goal.goalAmount > 0
          ? Math.min(Math.round((raised / goal.goalAmount) * 100), 100)
          : 0;

        return (
          <motion.div
            key={goal.id}
            variants={fadeUp}
            className="bg-card rounded-2xl p-6 sm:p-8 border border-border shadow-sm flex flex-col"
          >
            <div className="flex items-start gap-4 mb-3">
              <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                {Icon && <Icon size={20} className="text-primary" strokeWidth={1.75} />}
              </div>
              <div>
                <h3 className="text-xl sm:text-2xl font-semibold text-foreground leading-tight" style={{ fontFamily: "var(--font-serif)" }}>
                  {title}
                </h3>
                {unitLabel && (
                  <span className="inline-block mt-1.5 text-xs px-2 py-0.5 rounded-full bg-muted text-primary font-medium">
                    {unitLabel}
                  </span>
                )}
              </div>
            </div>

            <p className="text-muted-foreground text-sm leading-relaxed mb-5 flex-grow">{short}</p>

            {/* Progress meter — hidden for open-ended custom gifts */}
            {goal.hideMeter ? (
              <div className="mb-6 rounded-xl bg-muted border border-border px-4 py-3 flex items-center gap-2.5">
                <Heart size={14} className="text-primary flex-shrink-0" />
                <span className="text-xs text-muted-foreground leading-relaxed">
                  {t({ en: "You choose the amount — we direct it where it's needed most.", ar: "أنت تحدّد المبلغ — ونحن نوجّهه إلى حيثما يكون الاحتياج أشدّ." })}
                </span>
              </div>
            ) : (
              <div className="mb-6">
                <div className="flex items-end justify-between mb-2">
                  <span className="text-lg font-bold text-gold" style={{ fontFamily: "var(--font-serif)" }}>
                    {formatAUDFull(raised)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t({ en: "of", ar: "من" })} {formatAUDFull(goal.goalAmount)}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, background: "linear-gradient(90deg, var(--color-gold), var(--color-gold-mid), var(--color-gold-soft))" }}
                  />
                </div>
                <div className="flex items-center justify-between mt-2">
                  <div>
                    <span className="text-xs font-semibold text-gold">{pct}% {t({ en: "funded", ar: "مموَّل" })}</span>
                    {pct < 100 && (
                      <span className="text-xs text-muted-foreground ml-2">
                        · {formatAUDFull(Math.max(goal.goalAmount - raised, 0))} {t({ en: "to go", ar: "متبقٍّ" })}
                      </span>
                    )}
                  </div>
                  {supporters > 0 && (
                    <span className="text-xs text-muted-foreground">{supporters.toLocaleString()} {t({ en: "supporters", ar: "داعمًا" })}</span>
                  )}
                </div>
              </div>
            )}

            <Link
              href={hrefFor(goal)}
              className="inline-flex items-center justify-center gap-2 w-full py-3.5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors"
            >
              {goal.kind === "bundle" ? t({ en: "See the breakdown", ar: "اطّلع على التفاصيل" }) : t({ en: "Donate", ar: "تبرّع" })} <ArrowRight size={16} />
            </Link>
          </motion.div>
        );
      })}
    </motion.div>
  );
}
