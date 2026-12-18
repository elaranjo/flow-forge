"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { hasPermission, type Permission } from "../../lib/permissions";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Users, ListTodo, GitBranch, Settings, MessageSquare, ChevronDown, Bell, Calendar, Shield, Bot } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { cn } from '@flowforge/ui/lib/utils';
import { trpc } from '@/lib/trpc';
import { usePermissions } from "../../hooks/use-permissions";
import { RoleBadge } from "../auth/role-badge";
import { useI18n } from "@/providers/i18n-provider";
import { TopBar } from "./top-bar";
import { SecondaryNav } from "./secondary-nav";

interface NavItemChild {
  href: string;
  labelKey: string;
  label?: string;
  icon?: LucideIcon;
  requirePermission?: Permission;
}

interface NavItem {
  href: string;
  labelKey: string;
  label?: string;
  icon?: LucideIcon;
  children?: NavItemChild[];
  requirePermission?: Permission;
}

const navConfig: NavItem[] = [
  { href: "/dashboard", labelKey: "navigation.dashboard", icon: LayoutDashboard },
  { href: "/bookings", labelKey: "navigation.bookings", icon: Calendar },
  { href: "/notifications", labelKey: "navigation.notifications", icon: Bell },
  {
    href: "/crm",
    labelKey: "navigation.crm",
    icon: Users,
    children: [
      { href: "/crm/leads", labelKey: "navigation.leads" },
      { href: "/crm/companies", labelKey: "navigation.companies" },
      { href: "/crm/contacts", labelKey: "navigation.contacts" },
      { href: "/crm/deals", labelKey: "navigation.deals" },
      { href: "/crm/jobs", labelKey: "navigation.jobs" },
      { href: "/crm/analytics", labelKey: "navigation.analytics" },
      { href: "/crm/automations", labelKey: "navigation.automations" },
    ],
  },
  { href: "/tasks", labelKey: "navigation.tasks", icon: ListTodo },
  {
    href: "/workflows",
    labelKey: "navigation.workflows.title",
    icon: GitBranch,
    children: [
      { href: "/workflows/list", labelKey: "navigation.workflows.list" },
      { href: "/workflows/builder", labelKey: "navigation.workflows.builder" },
      { href: "/workflows/marketplace", labelKey: "navigation.workflows.marketplace" },
      { href: "/workflows/executions", labelKey: "navigation.workflows.executions" },
      { href: "/workflows/tasks", labelKey: "navigation.workflows.tasks" },
      { href: "/workflows/alerts", labelKey: "navigation.workflows.alerts" },
      { href: "/workflows/analytics", labelKey: "navigation.workflows.analytics" },
    ],
  },
  { href: "/inbox", labelKey: "navigation.inbox", icon: MessageSquare },
  { href: "/next-actions", labelKey: "navigation.nextActions", label: "Fila diária", icon: ListTodo },
  { href: "/sales-sequences", labelKey: "navigation.salesSequences", label: "Sequências comerciais", icon: GitBranch },
  {
    href: "/agents",
    labelKey: "navigation.agents.title",
    icon: Bot,
    children: [
      { href: "/agents", labelKey: "navigation.agents.list" },
      { href: "/agents/marketplace", labelKey: "navigation.agents.marketplace" },
    ],
  },
  {
    href: "/settings",
    labelKey: "navigation.settings",
    icon: Settings,
    children: [
      { href: "/settings/integrations", labelKey: "settings.cards.integrations.title" },
      { href: "/settings/integrations/sales-workflow", labelKey: "navigation.salesWorkflowSettings", label: "Fluxo comercial" },
      { href: "/settings/branding", labelKey: "settings.cards.branding.title" },
      { href: "/settings/domains", labelKey: "settings.cards.domains.title" },
      { href: "/settings/services", labelKey: "settings.cards.services.title", icon: Calendar },
      { href: "/settings/pipelines", labelKey: "settings.cards.pipelines.title" },
      { href: "/settings/users", labelKey: "settings.cards.users.title" },
      { href: "/settings/permissions", labelKey: "settings.cards.permissions.title" },
      { href: "/settings/audit-logs", labelKey: "settings.cards.auditLogs.title" },
      { href: "/settings/sso", labelKey: "settings.cards.sso.title" },
      { href: "/settings/sso/sessions", labelKey: "settings.cards.ssoSessions.title" },
      { href: "/settings/security/encryption", labelKey: "settings.cards.encryption.title" },
      { href: "/settings/api-keys", labelKey: "settings.cards.apiKeys.title" },
    ],
  },
  {
    href: "/admin",
    labelKey: "navigation.admin",
    icon: Shield,
    requirePermission: "admin.panel",
    children: [
      { href: "/admin/tenants", labelKey: "admin.tenants.title" },
      { href: "/admin/clients", labelKey: "admin.clients.title" },
      { href: "/admin/analytics", labelKey: "admin.analytics.title" },
      { href: "/admin/knowledge", labelKey: "admin.knowledge.title" },
      { href: "/admin/models", labelKey: "admin.models.title" },
      { href: "/admin/credentials", labelKey: "admin.credentials.title" },
      { href: "/admin/agents", labelKey: "admin.agents.title" },
      { href: "/admin/integrations", labelKey: "admin.integrations.providers", label: "Prontidão de provedores" },
    ],
  },
];

export function MainLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { userRole } = usePermissions();
  const { t } = useI18n();
  const { data: tenantData } = trpc.tenant.getTenant.useQuery();
  const tenantPlan = (tenantData?.tenant?.plan as string | undefined) ?? undefined;
  const [openSections, setOpenSections] = useState<string[]>(() =>
    navConfig
      .filter((item) => item.children?.some((child) => pathname === child.href || pathname?.startsWith(`${child.href}/`)))
      .map((item) => item.href)
  );
  
  // Adicionar traduções aos itens de navegação
  const translatedNavItems = useMemo(
    () =>
      navConfig.map((item) => ({
        ...item,
        label: t(item.labelKey),
        children: item.children?.map((child) => ({
          ...child,
          label: t(child.labelKey),
        })),
      })),
    [t],
  );

  // O plano ESSENTIAL não inclui CRM nem workflows avançados.
  const planAdjustedNav = useMemo(
    () =>
      (tenantPlan === "ESSENTIAL"
        ? translatedNavItems
            .filter((item) => item.href !== "/crm" && item.href !== "/workflows")
        : translatedNavItems) as NavItem[],
    [tenantPlan, translatedNavItems],
  );

  const navItems = useMemo(
    () =>
      planAdjustedNav.filter(
        (item) =>
          (!item.requirePermission || hasPermission(userRole, item.requirePermission)) &&
          (!item.children || item.children.length > 0),
      ),
    [planAdjustedNav, userRole],
  );

  // Sections that should be open based on current path (e.g., when refreshing inside a child route)
  const parentsWithActiveChild = useMemo(
    () =>
      navItems
        .filter((item) => item.children?.some((child) => pathname === child.href || pathname?.startsWith(`${child.href}/`)))
        .map((item) => item.href),
    [navItems, pathname],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional state sync from external data source
    setOpenSections((prev) => {
      const merged = new Set([...prev, ...parentsWithActiveChild]);
      const mergedArr = Array.from(merged);
      const isSame =
        mergedArr.length === prev.length && mergedArr.every((href) => prev.includes(href));
      return isSame ? prev : mergedArr;
    });
  }, [parentsWithActiveChild]);

  const toggleSection = (href: string) => {
    setOpenSections((prev) => (prev.includes(href) ? prev.filter((id) => id !== href) : [...prev, href]));
  };

  const flattenNav = useMemo(
    () =>
      navItems.flatMap((item) => {
        const parentLabel = item.label ?? t(item.labelKey);
        const base = { href: item.href, label: parentLabel, Icon: item.icon };
        const children =
          item.children?.map((child) => ({
            href: child.href,
            label: child.label ?? t(child.labelKey),
            Icon: child.icon ?? item.icon,
          })) ?? [];
        return [base, ...children];
      }),
    [navItems, t],
  );

  const activeNav =
    flattenNav
      .filter((entry) => pathname && (pathname === entry.href || pathname.startsWith(`${entry.href}/`)))
      .sort((a, b) => b.href.length - a.href.length)[0] ?? null;

  const topBarTitle = activeNav?.label ?? t("navigation.dashboard");
  const TopBarIcon = activeNav?.Icon ?? LayoutDashboard;

  return (
    <div className="flex h-screen overflow-hidden bg-brand-surface text-brand-foreground">
      <aside className="w-64 flex-shrink-0 border-r border-brand-border bg-brand-surface-muted flex flex-col justify-between overflow-y-auto">
        <div>
          <div className="h-16 flex items-center px-4 font-semibold text-lg border-b border-brand-border shrink-0">
            {t("common.appName")}
          </div>
          <nav className="p-2 space-y-1">
            {navItems.map((item) => {
              // Check permission if required
              if (item.requirePermission) {
                if (!hasPermission(userRole, item.requirePermission)) {
                  return null;
                }
              }
              
              const itemLabel = item.label ?? t(item.labelKey);
              const active = pathname === item.href || pathname?.startsWith(item.href + "/");
              
              if ('children' in item && item.children) {
                const isOpen = openSections.includes(item.href);
                return (
                  <div key={item.href} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => toggleSection(item.href)}
                      className={cn(
                        "flex w-full items-center justify-between rounded-[3px] px-3 py-2 text-sm font-medium transition-colors",
                        isOpen
                          ? "bg-brand-surface text-brand-foreground"
                          : "text-brand-foreground hover:bg-brand-surface hover:text-brand-foreground-strong",
                      )}
                    >
                      <span className="flex items-center gap-2 text-brand-muted">
                        {itemLabel}
                      </span>
                      <ChevronDown className={cn("h-4 w-4 text-brand-muted transition-transform", isOpen ? "rotate-180" : "")} />
                    </button>
                    {isOpen &&
                      item.children.map((child) => {
                        // Match exato da rota - não ativa em subrotas
                        const childActive = pathname === child.href;
                        
                        return (
                          <Link
                            key={child.href}
                            href={child.href}
                            className={cn(
                              "flex items-center rounded-[3px] px-3 py-2 text-sm transition-colors ml-4",
                              childActive
                                ? "bg-brand-primary text-brand-on-primary"
                                : "text-brand-foreground hover:bg-brand-surface hover:text-brand-foreground-strong",
                            )}
                          >
                            {child.icon && <child.icon className="mr-2 h-4 w-4" />}
                            {child.label ?? t(child.labelKey)}
                          </Link>
                        );
                      })}
                  </div>
                );
              }
              
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center rounded-[3px] px-3 py-2 text-sm transition-colors",
                    active
                      ? "bg-brand-primary text-brand-on-primary"
                      : "text-brand-foreground hover:bg-brand-surface hover:text-brand-foreground-strong",
                  )}
                >
                  {item.icon && <item.icon className="mr-2 h-4 w-4" />}
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </aside>
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-brand-surface">
        <TopBar title={topBarTitle} Icon={TopBarIcon} />
        <SecondaryNav navEntries={flattenNav} />
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
