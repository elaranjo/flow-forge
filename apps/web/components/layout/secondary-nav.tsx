"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { useI18n } from "@/providers/i18n-provider";

type NavEntry = {
  href: string;
  label: string;
  Icon?: LucideIcon;
};

export function SecondaryNav({ navEntries }: { navEntries: NavEntry[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useI18n();
  const [canGoBack] = useState(
    () => typeof window !== "undefined" && window.history.length > 1
  );

  const segments = useMemo(() => {
    if (!pathname) return [];
    const parts = pathname.split("/").filter(Boolean);
    let acc = "";
    return parts.map((segment) => {
      acc += `/${segment}`;
      return { segment, href: acc };
    });
  }, [pathname]);

  const crumbs = segments.map((seg) => {
    const match = navEntries
      .filter((entry) => seg.href === entry.href || seg.href.startsWith(`${entry.href}/`))
      .sort((a, b) => b.href.length - a.href.length)[0];

    const label = match?.label ?? decodeURIComponent(seg.segment).replace(/-/g, " ");
    return { ...seg, label, Icon: match?.Icon };
  });

  const dashboardEntry = navEntries.find((entry) => entry.href === "/dashboard");
  const dashboardCrumb = {
    href: "/dashboard",
    label: dashboardEntry?.label ?? t("navigation.dashboard"),
    Icon: dashboardEntry?.Icon,
  };

  const fullCrumbs =
    crumbs.length === 0 || crumbs[0]?.href === "/dashboard"
      ? crumbs
      : [dashboardCrumb, ...crumbs];

  return (
    <div className="flex items-center justify-between px-6 py-3 bg-brand-surface">
      <div className="flex items-center gap-2 text-sm text-brand-muted">
        {fullCrumbs.map((crumb, idx) => {
          const isLast = idx === fullCrumbs.length - 1;
          const Icon = crumb.Icon;
          return (
            <div key={crumb.href} className="flex items-center gap-2">
              {idx > 0 && <ChevronRight className="h-4 w-4" />}
              {isLast ? (
                <span className="inline-flex items-center gap-2 font-medium text-brand-foreground">
                  {Icon ? <Icon className="h-4 w-4" /> : null}
                  <span className="capitalize">{crumb.label}</span>
                </span>
              ) : (
                <Link
                  href={crumb.href}
                  className="inline-flex items-center gap-2 hover:text-brand-foreground text-brand-muted transition-colors"
                >
                  {Icon ? <Icon className="h-4 w-4" /> : null}
                  <span className="capitalize">{crumb.label}</span>
                </Link>
              )}
            </div>
          );
        })}
      </div>
      {canGoBack && (
        <button
          type="button"
          onClick={() => router.back()}
          className="inline-flex items-center gap-2 rounded-md border border-brand-border px-3 py-1.5 text-sm text-brand-foreground transition-colors hover:bg-brand-surface-muted"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t("common.actions.back")}</span>
        </button>
      )}
    </div>
  );
}
