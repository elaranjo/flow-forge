"use client";

import { useState, useRef, useEffect } from "react";
import { useSession, signOut } from "next-auth/react";
import { User, LogOut, Settings, ChevronDown } from "lucide-react";
import Link from "next/link";
import { Badge } from "@flowforge/ui";
import { useI18n } from "@/providers/i18n-provider";

export function UserMenu() {
  const { t } = useI18n();
  const { data: session, status } = useSession();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleEscape);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen]);

  const getInitials = (name: string | null | undefined) => {
    if (!name) return "U";
    const parts = name.split(" ");
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  };

  const getDisplayName = (name: string | null | undefined) => {
    if (!name) return t("legacy.auth.common.user");
    const parts = name.split(" ");
    if (parts.length === 1) return parts[0];
    return `${parts[0]} ${parts[parts.length - 1]}`;
  };

  const handleSignOut = () => {
    signOut({ callbackUrl: "/login" });
  };

  // Show a skeleton or loading state if session is loading
  if (status === "loading") {
    return (
      <div className="flex items-center gap-2 rounded-[3px] px-3 py-2 animate-pulse">
        <div className="h-8 w-8 rounded-[3px] bg-brand-surface-muted" />
        <div className="h-4 w-20 rounded-[3px] bg-brand-surface-muted hidden sm:block" />
      </div>
    );
  }

  // Fallback for unauthenticated state (though middleware should catch this)
  const userInitials = getInitials(session?.user?.name);
  const userName = getDisplayName(session?.user?.name);
  const userEmail = session?.user?.email;

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 rounded-[3px] px-3 py-2 text-sm font-medium text-brand-foreground transition-all hover:bg-brand-surface-hover focus:outline-none focus:ring-2 focus:ring-brand-primary focus:ring-offset-2 border border-transparent hover:border-brand-border"
        aria-label={t("legacy.auth.common.userMenuAria")}
        aria-expanded={isOpen}
      >
        <div className="flex h-8 w-8 items-center justify-center rounded-[3px] bg-brand-primary text-brand-on-primary font-mono text-xs font-bold shadow-sm">
          {userInitials}
        </div>
        <div className="hidden sm:flex flex-col items-start text-xs">
          <span className="font-semibold">{userName}</span>
        </div>
        <ChevronDown className={`h-4 w-4 text-brand-muted transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full z-50 mt-2 w-72 rounded-[3px] border border-brand-border bg-brand-surface shadow-xl ring-1 ring-black/5 animate-in fade-in zoom-in-95 duration-100">
          <div className="p-4 border-b border-brand-border bg-brand-surface-muted/30">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-[3px] bg-brand-primary text-brand-on-primary font-mono font-bold text-base shadow-sm">
                {userInitials}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-brand-foreground truncate">
                  {session?.user?.name || t("legacy.auth.common.guestUser")}
                </p>
                <p className="text-xs text-brand-muted truncate font-mono">
                  {userEmail || t("legacy.auth.common.noEmail")}
                </p>
                <div className="mt-1.5">
                  <Badge variant="cyan">
                    {session?.user?.role || t("legacy.auth.common.user")}
                  </Badge>
                </div>
              </div>
            </div>
          </div>

          <div className="p-2 space-y-1">
            <Link
              href="/profile"
              className="flex items-center gap-3 rounded-[3px] px-3 py-2 text-sm text-brand-foreground transition-colors hover:bg-brand-surface-hover group"
              onClick={() => setIsOpen(false)}
            >
              <Settings className="h-4 w-4 text-brand-muted group-hover:text-brand-primary transition-colors" />
              <span>{t("navigation.settings")}</span>
            </Link>

            <div className="my-1 h-px bg-brand-border" role="none" />

            <button
              onClick={handleSignOut}
              className="flex w-full items-center gap-3 rounded-[3px] px-3 py-2 text-sm text-brand-danger transition-colors hover:bg-brand-danger-surface group"
            >
              <LogOut className="h-4 w-4 group-hover:scale-110 transition-transform" />
              <span className="font-medium">{t("legacy.auth.common.signOut")}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
