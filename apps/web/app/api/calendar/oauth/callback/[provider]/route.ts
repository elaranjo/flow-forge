import { NextResponse } from 'next/server';
import { getApiBaseUrl, getFrontendBaseUrl } from '@/lib/env';

const allowedProviders = new Set(['google', 'outlook']);

export async function GET(request: Request, props: { params: Promise<{ provider?: string }> }) {
  const params = await props.params;
  const provider = params.provider?.toLowerCase();

  if (!provider || !allowedProviders.has(provider)) {
    return NextResponse.json({ error: 'Invalid calendar provider' }, { status: 400 });
  }

  const backendBaseUrl = getApiBaseUrl();
  const incomingUrl = new URL(request.url);
  const targetUrl = new URL(`/api/calendar/oauth/callback/${provider}`, backendBaseUrl);

  incomingUrl.searchParams.forEach((value, key) => {
    if (value !== undefined && value !== null) {
      targetUrl.searchParams.set(key, value);
    }
  });

  let backendResponse: Response;
  try {
    backendResponse = await fetch(targetUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'x-forwarded-for': request.headers.get('x-forwarded-for') ?? '',
        'user-agent': request.headers.get('user-agent') ?? 'nextjs',
      },
    });
  } catch (error) {
    const frontendBase = getFrontendBaseUrl(request.url);
    const fallbackUrl = new URL('/settings/integrations/calendar', frontendBase);
    fallbackUrl.searchParams.set('status', 'error');
    fallbackUrl.searchParams.set('reason', 'network_error');
    return buildReplaceResponse(fallbackUrl.toString());
  }

  const frontendBase = getFrontendBaseUrl(request.url);
  const defaultUrl = new URL('/settings/integrations/calendar', frontendBase);
  defaultUrl.searchParams.set('status', backendResponse.ok ? 'success' : 'error');

  let redirectTarget = backendResponse.headers.get('location') || defaultUrl.toString();

  // Ensure redirect target is absolute and falls back to default when invalid
  try {
    redirectTarget = new URL(redirectTarget).toString();
  } catch (error) {
    redirectTarget = defaultUrl.toString();
  }

  return buildReplaceResponse(redirectTarget);
}

function buildReplaceResponse(targetUrl: string) {
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>Redirecting...</title><script>window.location.replace(${JSON.stringify(
    targetUrl,
  )});</script></head><body></body></html>`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}
