import { translations, type Locale, type TranslationTree } from '@/lib/i18n/translations';
import { hasPermission, type Permission, type UserRole } from '@/lib/permissions';

export type IconKey =
  | 'dashboard'
  | 'bookings'
  | 'crm'
  | 'tasks'
  | 'workflows'
  | 'inbox'
  | 'settings'
  | 'admin';

interface NavItemConfig {
  href: string;
  labelKey: string;
  icon?: IconKey;
  requirePermission?: Permission;
  children?: Array<{
    href: string;
    labelKey: string;
    icon?: IconKey;
    requirePermission?: Permission;
  }>;
}

export interface ResolvedNavChild {
  href: string;
  labelKey: string;
  label: string;
  icon?: IconKey;
  requirePermission?: Permission;
}

export interface ResolvedNavItem {
  href: string;
  labelKey: string;
  label: string;
  icon?: IconKey;
  requirePermission?: Permission;
  children?: ResolvedNavChild[];
}

export interface NavigationState {
  items: ResolvedNavItem[];
}

const navConfig: NavItemConfig[] = [
  { href: '/dashboard', labelKey: 'navigation.dashboard', icon: 'dashboard' },
  { href: '/bookings', labelKey: 'navigation.bookings', icon: 'bookings' },
  { href: '/notifications', labelKey: 'navigation.notifications', icon: 'inbox' },
  {
    href: '/crm',
    labelKey: 'navigation.crm',
    icon: 'crm',
    children: [
      { href: '/crm/leads', labelKey: 'navigation.leads' },
      { href: '/crm/companies', labelKey: 'navigation.companies' },
      { href: '/crm/contacts', labelKey: 'navigation.contacts' },
      { href: '/crm/deals', labelKey: 'navigation.deals' },
      { href: '/crm/jobs', labelKey: 'navigation.jobs' },
      { href: '/crm/analytics', labelKey: 'navigation.analytics' },
      { href: '/crm/automations', labelKey: 'navigation.automations' },
    ],
  },
  { href: '/tasks', labelKey: 'navigation.tasks', icon: 'tasks' },
  {
    href: '/workflows',
    labelKey: 'navigation.workflows.title',
    icon: 'workflows',
    children: [
      { href: '/workflows/list', labelKey: 'navigation.workflows.list' },
      { href: '/workflows/builder', labelKey: 'navigation.workflows.builder' },
      { href: '/workflows/marketplace', labelKey: 'navigation.workflows.marketplace' },
      { href: '/workflows/executions', labelKey: 'navigation.workflows.executions' },
      { href: '/workflows/tasks', labelKey: 'navigation.workflows.tasks' },
      { href: '/workflows/alerts', labelKey: 'navigation.workflows.alerts' },
      { href: '/workflows/analytics', labelKey: 'navigation.workflows.analytics' },
      { href: '/workflows/plugins', labelKey: 'navigation.workflows.plugins' },
    ],
  },
  { href: '/inbox', labelKey: 'navigation.inbox', icon: 'inbox' },
  {
    href: '/settings',
    labelKey: 'navigation.settings',
    icon: 'settings',
    children: [
      { href: '/settings/integrations', labelKey: 'settings.cards.integrations.title' },
      { href: '/settings/branding', labelKey: 'settings.cards.branding.title' },
      { href: '/settings/domains', labelKey: 'settings.cards.domains.title' },
      { href: '/settings/services', labelKey: 'settings.cards.services.title' },
      { href: '/settings/pipelines', labelKey: 'settings.cards.pipelines.title' },
      { href: '/settings/users', labelKey: 'settings.cards.users.title' },
      { href: '/settings/permissions', labelKey: 'settings.cards.permissions.title' },
      { href: '/settings/audit-logs', labelKey: 'settings.cards.auditLogs.title' },
      { href: '/settings/sso', labelKey: 'settings.cards.sso.title' },
      { href: '/settings/sso/sessions', labelKey: 'settings.cards.ssoSessions.title' },
      { href: '/settings/security/encryption', labelKey: 'settings.cards.encryption.title' },
    ],
  },
  {
    href: '/admin',
    labelKey: 'navigation.admin',
    icon: 'admin',
    requirePermission: 'admin.panel',
    children: [
      { href: '/admin/tenants', labelKey: 'admin.tenants.title' },
      { href: '/admin/clients', labelKey: 'admin.clients.title' },
      { href: '/admin/analytics', labelKey: 'admin.analytics.title' },
      { href: '/admin/knowledge', labelKey: 'admin.knowledge.title' },
      { href: '/admin/models', labelKey: 'admin.models.title' },
      { href: '/admin/credentials', labelKey: 'admin.credentials.title' },
      { href: '/admin/agents', labelKey: 'admin.agents.title' },
    ],
  },
];

function getNestedTranslation(tree: TranslationTree | string, path: string[]): string | TranslationTree | undefined {
  return path.reduce<string | TranslationTree | undefined>((acc, segment) => {
    if (acc && typeof acc === 'object') {
      return acc[segment];
    }
    return undefined;
  }, tree);
}

function translate(locale: Locale, key: string): string {
  const localeTree = translations[locale] ?? translations.en;
  const fallbackTree = translations.en;
  const path = key.split('.');

  const value =
    getNestedTranslation(localeTree, path) ??
    getNestedTranslation(fallbackTree, path) ??
    key;

  return typeof value === 'string' ? value : key;
}

function applyPlanRules(items: ResolvedNavItem[], tenantPlan?: string | null): ResolvedNavItem[] {
  if (tenantPlan !== 'ESSENTIAL') {
    return items;
  }

  return items
    .filter((item) => item.href !== '/workflows')
    .map((item) => {
      if (item.href !== '/crm' || !item.children) {
        return item;
      }

      return {
        ...item,
        children: item.children.filter((child) => child.href === '/crm/contacts'),
      };
    });
}

function filterByPermissions(items: ResolvedNavItem[], userRole: UserRole): ResolvedNavItem[] {
  return items
    .map((item) => {
      const children = item.children?.filter((child) => {
        if (!child.requirePermission) return true;
        return hasPermission(userRole, child.requirePermission);
      });

      return {
        ...item,
        children,
      };
    })
    .filter((item) => {
      if (item.requirePermission && !hasPermission(userRole, item.requirePermission)) {
        return false;
      }

      if (item.children && item.children.length === 0) {
        return false;
      }

      return true;
    });
}

export function buildNavigationState({
  locale,
  tenantPlan,
  userRole,
}: {
  locale: Locale;
  tenantPlan?: string | null;
  userRole?: UserRole | null;
}): NavigationState {
  const resolvedLocale: Locale = locale === 'pt' || locale === 'es' ? locale : 'en';
  const effectiveRole: UserRole = userRole ?? 'VIEWER';

  const translated = navConfig.map<ResolvedNavItem>((item) => ({
    href: item.href,
    labelKey: item.labelKey,
    label: translate(resolvedLocale, item.labelKey),
    icon: item.icon,
    requirePermission: item.requirePermission,
    children: item.children?.map((child) => ({
      href: child.href,
      labelKey: child.labelKey,
      label: translate(resolvedLocale, child.labelKey),
      icon: child.icon,
      requirePermission: child.requirePermission,
    })),
  }));

  const byPlan = applyPlanRules(translated, tenantPlan);
  const filtered = filterByPermissions(byPlan, effectiveRole);

  return {
    items: filtered,
  };
}

export type { NavItemConfig };
