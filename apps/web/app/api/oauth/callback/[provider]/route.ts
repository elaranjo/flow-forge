import { NextResponse } from 'next/server';
import { getApiBaseUrl, getFrontendBaseUrl } from '@/lib/env';

const allowedProviders = new Set(['google', 'microsoft']);

export async function GET(request: Request, props: { params: Promise<{ provider?: string }> }) {
  const params = await props.params;
  const provider = params.provider?.toUpperCase();

  if (!provider || !allowedProviders.has(provider.toLowerCase())) {
    return NextResponse.json({ error: 'Invalid OAuth provider' }, { status: 400 });
  }

  const backendBaseUrl = getApiBaseUrl();
  const incomingUrl = new URL(request.url);
  const targetUrl = new URL(`/api/oauth/callback/${provider}`, backendBaseUrl);

  // Copy all query params to the backend URL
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
    const fallbackUrl = new URL('/settings/integrations', frontendBase);
    fallbackUrl.searchParams.set('error', 'network_error');
    return buildReplaceResponse(fallbackUrl.toString());
  }

  const frontendBase = getFrontendBaseUrl(request.url);
  const defaultUrl = new URL('/settings/integrations', frontendBase);

  // Parse success/error from backend redirect
  const redirectTarget = backendResponse.headers.get('location');

  if (redirectTarget) {
    // Backend already redirected to the correct URL, just pass it along
    return buildReplaceResponse(redirectTarget);
  }

  // Fallback
  defaultUrl.searchParams.set(backendResponse.ok ? 'success' : 'error', 'oauth_completed');
  return buildReplaceResponse(defaultUrl.toString());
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
