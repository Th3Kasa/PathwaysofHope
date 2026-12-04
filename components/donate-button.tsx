"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";

interface DonateButtonProps {
  goalId?: string;
  className?: string;
  size?: "sm" | "md" | "lg";
  variant?: "primary" | "outline" | "ghost";
  children?: React.ReactNode;
}

export function DonateButton({
  goalId,
  className,
  size = "md",
  variant = "primary",
  children,
}: DonateButtonProps) {
  const t = useT();
  const href = goalId ? `/donate?goal=${goalId}` : "/donate";
  const label = children ?? t({ en: "Give Now", ar: "تبرّع الآن" });

  const sizeClasses = {
    sm: "px-4 py-2 text-sm",
    md: "px-6 py-3 text-sm",
    lg: "px-8 py-4 text-base",
  };

  const variantClasses = {
    primary: "bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm",
    outline: "border-2 border-primary text-primary hover:bg-primary hover:text-primary-foreground",
    ghost: "text-primary hover:bg-muted",
  };

  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center justify-center font-semibold rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
        sizeClasses[size],
        variantClasses[variant],
        className
      )}
    >
      {label}
    </Link>
  );
}
