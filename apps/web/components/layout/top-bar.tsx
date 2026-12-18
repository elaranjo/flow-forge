"use client";

import type { LucideIcon } from "lucide-react";
import { NotificationPanel } from "@/components/notifications/notification-panel";
import { UserMenu } from "@/components/layout/user-menu";

type TopBarProps = {
  title?: string;
  Icon?: LucideIcon;
};

export function TopBar({ title = "", Icon }: TopBarProps) {
  return (
    <header className="relative z-[100] w-full border-b border-brand-border bg-brand-surface/80 backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div className="text-sm font-semibold uppercase tracking-wide text-brand-muted">
          <span className="inline-flex items-center gap-2">
            {Icon ? <Icon className="h-4 w-4" /> : null}
            <span>{title}</span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <NotificationPanel />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
