"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Settings,
  MessageSquare,
  ChevronDown,
  Bot,
  Building2,
  ArrowRight,
  ShieldAlert,
} from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@flowforge/ui/lib/utils";
import { trpc } from "@/lib/trpc";
import { usePermissions } from "@/hooks/use-permissions";
import { useI18n } from "@/providers/i18n-provider";
import { TopBar } from "./top-bar";

interface NavItemChild {
  href: string;
  labelKey?: string;
  label?: string;
  icon?: LucideIcon;
}

interface NavItem {
  href: string;
  labelKey?: string;
  label?: string;
  icon?: LucideIcon;
  children?: NavItemChild[];
}

const forgeNavConfig: NavItem[] = [
  { href: "/forge", label: "Painel", icon: LayoutDashboard },
  { href: "/forge/inbox", label: "Caixa de Entrada", icon: MessageSquare },
  {
    href: "/forge/crm",
    label: "CRM & Vendas",
    icon: Users,
    children: [
      { href: "/forge/crm/leads", label: "Leads & Contatos" },
      { href: "/forge/crm/companies", label: "Empresas" },
      { href: "/forge/crm/deals", label: "Funis & Oportunidades" },
      { href: "/forge/crm/analytics", label: "Análises de Vendas" },
      { href: "/forge/crm/workflows", label: "Automações do CRM" },
    ],
  },
  {
    href: "/forge/agents",
    label: "Agentes de IA",
    icon: Bot,
    children: [
      { href: "/forge/agents", label: "Meus Agentes" },
      { href: "/forge/agents/marketplace", label: "Marketplace de Agentes" },
      { href: "/forge/agents/knowledge", label: "Base de Conhecimento" },
      { href: "/forge/agents/workflows", label: "Fluxos de Execução" },
    ],
  },
  {
    href: "/forge/admin",
    label: "Configurações da Empresa",
    icon: Settings,
    children: [
      { href: "/forge/admin/team", label: "Membros da Equipe" },
      { href: "/forge/admin/branding", label: "Identidade & Marca" },
      { href: "/forge/admin/integrations", label: "Canais & Integrações" },
      { href: "/forge/admin/domains", label: "Domínios Próprios" },
      { href: "/forge/admin/billing", label: "Assinatura & Faturas" },
      { href: "/forge/admin/api-keys", label: "Chaves de API" },
      { href: "/forge/admin/audit-logs", label: "Logs de Auditoria" },
      { href: "/forge/admin/sso", label: "Single Sign-On (SSO)" },
    ],
  },
];

export function ForgeLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { isRoot } = usePermissions();
  const { t } = useI18n();
  const { data: tenantData } = trpc.tenant.getTenant.useQuery();
  const tenantName = tenantData?.tenant?.name ?? "Workspace";
  const tenantPlan = tenantData?.tenant?.plan;
  const visibleNavItems = useMemo(
    () => tenantPlan === "ESSENTIAL"
      ? forgeNavConfig.filter((item) => item.href !== "/forge/crm")
      : forgeNavConfig,
    [tenantPlan],
  );

  const [openSections, setOpenSections] = useState<string[]>(() =>
    forgeNavConfig
      .filter((item) =>
        item.children?.some(
          (child) => pathname === child.href || pathname?.startsWith(`${child.href}/`)
        )
      )
      .map((item) => item.href)
  );

  const toggleSection = (href: string) => {
    setOpenSections((prev) =>
      prev.includes(href) ? prev.filter((h) => h !== href) : [...prev, href]
    );
  };

  return (
    <div className="flex h-screen overflow-hidden bg-brand-background">
      {/* Sidebar */}
      <aside className="w-64 flex-shrink-0 border-r border-brand-border bg-brand-surface flex flex-col justify-between">
        <div className="overflow-y-auto">
          {/* Logo & Tenant Header */}
          <div className="h-16 flex items-center justify-between px-6 border-b border-brand-border">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-[3px] bg-brand-primary flex items-center justify-center text-white font-mono font-bold text-xs shadow-sm">
                FF
              </div>
              <div className="overflow-hidden">
                <span className="font-bold text-brand-foreground tracking-tight block text-sm truncate">
                  {tenantName}
                </span>
                <span className="text-[10px] uppercase font-mono font-semibold text-brand-muted tracking-wider">
                  Workspace
                </span>
              </div>
            </div>
          </div>

          {/* Navigation Items */}
          <nav className="p-4 space-y-1.5">
            <div className="px-3 py-1.5 text-[11px] font-mono font-semibold uppercase tracking-wider text-brand-muted">
              Módulos Operacionais
            </div>
            {visibleNavItems.map((item) => {
              const hasChildren = Boolean(item.children?.length);
              const isSectionActive =
                pathname === item.href ||
                item.children?.some(
                  (child) => pathname === child.href || pathname?.startsWith(`${child.href}/`)
                );
              const isOpen = openSections.includes(item.href);
              const Icon = item.icon;

              if (hasChildren) {
                return (
                  <div key={item.href} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => toggleSection(item.href)}
                      className={cn(
                        "w-full flex items-center justify-between px-3 py-2 rounded-[3px] text-sm font-medium transition-colors text-left",
                        isSectionActive
                          ? "bg-brand-surface-highlight text-brand-foreground font-semibold"
                          : "text-brand-muted hover:text-brand-foreground hover:bg-brand-surface-highlight"
                      )}
                    >
                      <div className="flex items-center gap-2.5">
                        {Icon && (
                          <Icon
                            className={cn(
                              "h-4 w-4",
                              isSectionActive ? "text-brand-primary" : "text-brand-muted"
                            )}
                          />
                        )}
                        <span>{item.label}</span>
                      </div>
                      <ChevronDown
                        className={cn(
                          "h-3.5 w-3.5 transition-transform text-brand-muted",
                          isOpen ? "rotate-180" : ""
                        )}
                      />
                    </button>

                    {isOpen && (
                      <div className="ml-4 pl-3 border-l border-brand-border space-y-1 py-1">
                        {item.children?.map((child) => {
                          const isChildActive =
                            pathname === child.href || pathname?.startsWith(`${child.href}/`);
                          return (
                            <Link
                              key={child.href}
                              href={child.href}
                              className={cn(
                                "block px-2.5 py-1.5 rounded-[3px] text-xs font-medium transition-colors",
                                isChildActive
                                  ? "bg-brand-primary/10 text-brand-primary font-semibold"
                                  : "text-brand-muted hover:text-brand-foreground hover:bg-brand-surface-highlight"
                              )}
                            >
                              {child.label}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-2.5 px-3 py-2 rounded-[3px] text-sm font-medium transition-colors",
                    pathname === item.href
                      ? "bg-brand-primary/10 text-brand-primary font-semibold"
                      : "text-brand-muted hover:text-brand-foreground hover:bg-brand-surface-highlight"
                  )}
                >
                  {Icon && (
                    <Icon
                      className={cn(
                        "h-4 w-4",
                        pathname === item.href ? "text-brand-primary" : "text-brand-muted"
                      )}
                    />
                  )}
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Footer - Root Backoffice shortcut */}
        {isRoot && (
          <div className="p-4 border-t border-brand-border bg-brand-surface/50">
            <Link
              href="/backoffice"
              className="flex items-center justify-between w-full px-3 py-2 text-xs font-medium text-brand-danger bg-brand-danger-surface border border-brand-danger/30 rounded-[3px] shadow-sm hover:bg-brand-danger/20 transition-colors"
            >
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-3.5 w-3.5 text-brand-danger" />
                <span>Painel Root (Backoffice)</span>
              </div>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Persistent Impersonation / Root Notice */}
        {isRoot && (
          <div className="bg-amber-500/10 border-b border-amber-500/20 px-6 py-1.5 flex items-center justify-between text-xs text-amber-700 dark:text-amber-300 font-medium">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
              <span>
                Você está operando no workspace <strong>{tenantName}</strong> como Super Administrador.
              </span>
            </div>
            <Link
              href="/backoffice/tenants"
              className="underline font-semibold hover:text-amber-900 dark:hover:text-amber-100"
            >
              Voltar para Gerenciamento de Tenants &rarr;
            </Link>
          </div>
        )}

        <TopBar />
        <main className="flex-1 overflow-y-auto p-6 bg-brand-background">
          {children}
        </main>
      </div>
    </div>
  );
}
