"use client";

import { availableLocales, useI18n } from "@/providers/i18n-provider";
import { cn } from "@flowforge/ui/lib/utils";
import type { Locale } from "@/lib/i18n/translations";

interface LanguageSwitcherProps {
  className?: string;
}

export function LanguageSwitcher({ className }: LanguageSwitcherProps) {
  const { locale, setLocale, t } = useI18n();

  const handleChange = (value: string) => {
    if (value === locale) return;
    setLocale(value as Locale);
  };

  return (
    <label className={cn("flex items-center gap-2 text-xs text-brand-muted", className)}>
      <span className="font-medium">{t("common.language")}</span>
      <select
        value={locale}
        onChange={(event) => handleChange(event.target.value)}
        className="rounded-md border border-brand-border bg-brand-surface px-2 py-1 text-xs text-brand-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-primary"
      >
        {availableLocales.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
