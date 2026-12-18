"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Building2, Shield, Settings, ArrowLeft, Bot, Sparkles, Headphones } from "lucide-react";
import { cn } from "@flowforge/ui/lib/utils";
import { usePermissions } from "@/hooks/use-permissions";
import { TopBar } from "./top-bar";
import { useI18n } from "@/providers/i18n-provider";
import { ProtectedRoute } from "@/components/auth/protected-route";

interface BackofficeNavItem {
  href: string;
  label: string;
  icon: any;
  exact?: boolean;
}

const backofficeNavConfig: BackofficeNavItem[] = [
  { href: "/backoffice", label: "Visão Geral", icon: LayoutDashboard, exact: true },
  { href: "/backoffice/tenants", label: "Organizações (Tenants)", icon: Building2 },
  { href: "/backoffice/admin", label: "Administradores", icon: Shield },
  { href: "/backoffice/support", label: "Fila de suporte", icon: Headphones },
  { href: "/backoffice/configuration", label: "Configurações Globais", icon: Settings },
];

export function BackofficeLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { isRoot } = usePermissions();
  const { t } = useI18n();

  return (
    <ProtectedRoute requiredPermissions={["admin.panel"]}>
      <div className="flex h-screen overflow-hidden bg-brand-background">
        {/* Sidebar */}
        <aside className="w-64 flex-shrink-0 border-r border-brand-border bg-brand-surface flex flex-col justify-between">
          <div>
            {/* Logo / Header */}
            <div className="h-16 flex items-center justify-between px-6 border-b border-brand-border">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-[3px] bg-brand-danger flex items-center justify-center text-white font-mono font-bold text-xs shadow-sm">
                  BO
                </div>
                <div>
                  <span className="font-bold text-brand-foreground tracking-tight block text-sm">FlowForge</span>
                  <span className="text-[10px] uppercase font-mono font-semibold text-brand-danger tracking-wider">Control Plane</span>
                </div>
              </div>
            </div>

            {/* Navigation */}
            <nav className="p-4 space-y-1">
              <div className="px-3 py-2 text-[11px] font-mono font-semibold uppercase tracking-wider text-brand-muted">
                Administração da Plataforma
              </div>
              {backofficeNavConfig.map((item) => {
                const isActive = item.exact
                  ? pathname === item.href
                  : pathname === item.href || pathname?.startsWith(`${item.href}/`);
                const Icon = item.icon;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2 rounded-[3px] text-sm font-medium transition-colors",
                      isActive
                        ? "bg-brand-primary/10 text-brand-primary font-semibold border-l-2 border-brand-primary"
                        : "text-brand-muted hover:text-brand-foreground hover:bg-brand-surface-highlight"
                    )}
                  >
                    <Icon className={cn("h-4 w-4", isActive ? "text-brand-primary" : "text-brand-muted")} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Footer - Switch to Forge Workspace */}
          <div className="p-4 border-t border-brand-border bg-brand-surface/50">
            <Link
              href="/forge"
              className="flex items-center justify-center gap-2 w-full px-3 py-2 text-xs font-medium text-brand-muted hover:text-brand-foreground bg-brand-surface border border-brand-border rounded-[3px] shadow-sm hover:bg-brand-surface-highlight transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Ir para Workspace (Forge)</span>
            </Link>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <TopBar title="Platform Control Plane" />
          <main className="flex-1 overflow-y-auto p-6 bg-brand-background">
            {children}
          </main>
        </div>
      </div>
    </ProtectedRoute>
  );
}
