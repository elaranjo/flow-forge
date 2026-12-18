const DEV_API_URL = 'http://localhost:3006';
const LOCAL_FRONTEND_PORTS = new Set(['3000', '3001', '3007']);

function normalizeUrl(value: string): string {
  return value.replace(/\/$/, '');
}

function isLocalFrontendUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    const isLocalHost =
      parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';

    return isLocalHost && LOCAL_FRONTEND_PORTS.has(parsed.port);
  } catch {
    return false;
  }
}

function getDevBrowserApiUrl(): string {
  if (typeof window === 'undefined') {
    return DEV_API_URL;
  }

  return `${window.location.protocol}//${window.location.hostname}:3006`;
}

export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined' && process.env.NODE_ENV === 'production') {
    return `${window.location.origin}/api/backend`;
  }

  const apiUrl = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL;

  if (apiUrl) {
    if (process.env.NODE_ENV !== 'production' && isLocalFrontendUrl(apiUrl)) {
      const fallbackUrl = getDevBrowserApiUrl();
      console.warn(
        `[env] Ignoring local frontend URL "${apiUrl}" as API base URL. Falling back to ${fallbackUrl}.`,
      );
      return fallbackUrl;
    }

    return normalizeUrl(apiUrl);
  }

  if (process.env.NODE_ENV !== 'production') {
    return getDevBrowserApiUrl();
  }

  throw new Error('Missing API base URL. Set API_URL or NEXT_PUBLIC_API_URL.');
}

export function getFrontendBaseUrl(requestUrl?: string): string {
  const appUrl = process.env.APP_URL || process.env.NEXTAUTH_URL;

  if (appUrl) {
    return normalizeUrl(appUrl);
  }

  if (requestUrl) {
    return normalizeUrl(new URL(requestUrl).origin);
  }

  if (process.env.NODE_ENV !== 'production') {
    return 'http://localhost:3007';
  }

  throw new Error('Missing frontend base URL. Set APP_URL or NEXTAUTH_URL.');
}
