import type { Locale } from '@/lib/i18n/translations';
import type { NavigationState } from '@/lib/navigation';
import type { UserRole } from '@/lib/permissions';
import type { BrandingTheme } from '@/lib/branding';

export interface TenantBootstrap {
  id: string;
  name: string | null;
  plan: string | null;
  language?: string | null;
  theme?: BrandingTheme | null;
}

export interface AppBootstrapData {
  locale: Locale;
  preferBrowserLocale: boolean;
  userRole: UserRole | null;
  tenant: TenantBootstrap | null;
  navigation: NavigationState;
}

export const FALLBACK_LOCALE: Locale = 'en';

export function resolveLocale(language?: string | null): Locale {
  if (!language) return FALLBACK_LOCALE;

  const candidates = language
    .toLowerCase()
    .split(',')
    .map((entry) => entry.trim().split(';')[0])
    .filter(Boolean);

  for (const candidate of candidates) {
    if (candidate.startsWith('pt')) return 'pt';
    if (candidate.startsWith('es')) return 'es';
    if (candidate.startsWith('en')) return 'en';
  }

  return FALLBACK_LOCALE;
}
