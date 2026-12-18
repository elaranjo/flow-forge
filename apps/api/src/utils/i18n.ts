import type { IncomingMessage } from 'http';

export type Locale = 'en' | 'pt';

const defaultLocale: Locale = 'en';

export function resolveLocale(req?: IncomingMessage): Locale {
  const header = req?.headers['accept-language'];
  if (typeof header === 'string' && header.length > 0) {
    const [primary] = header.split(',');
    if (primary?.toLowerCase().startsWith('pt')) {
      return 'pt';
    }
  }
  return defaultLocale;
}
