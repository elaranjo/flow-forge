import { getApiBaseUrl } from '@/lib/env';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const requestHopHeaders = [
  'connection', 'content-length', 'host', 'keep-alive', 'proxy-authenticate',
  'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade',
];
const responseHopHeaders = [
  'connection', 'content-encoding', 'content-length', 'keep-alive',
  'transfer-encoding', 'upgrade',
];

async function forward(request: Request): Promise<Response> {
  let backendUrl: URL;
  try {
    const base = getApiBaseUrl();
    const inbound = new URL(request.url);
    const path = inbound.pathname.slice('/api/backend'.length);
    backendUrl = new URL(`${base}${path}${inbound.search}`);
    if (!['http:', 'https:'].includes(backendUrl.protocol)) throw new Error('Invalid API protocol');
  } catch {
    return Response.json({ message: 'Serviço indisponível. Tente novamente em instantes.' }, { status: 503 });
  }

  const headers = new Headers(request.headers);
  for (const name of requestHopHeaders) headers.delete(name);
  headers.delete('x-forwarded-host');
  headers.delete('x-forwarded-proto');

  try {
    const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
    const response = await fetch(backendUrl, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      duplex: hasBody ? 'half' : undefined,
      redirect: 'manual',
      cache: 'no-store',
      signal: request.signal,
    } as RequestInit & { duplex?: 'half' });
    const responseHeaders = new Headers(response.headers);
    for (const name of responseHopHeaders) responseHeaders.delete(name);
    responseHeaders.delete('set-cookie');
    for (const cookie of response.headers.getSetCookie()) responseHeaders.append('set-cookie', cookie);
    return new Response(response.body, { status: response.status, headers: responseHeaders });
  } catch {
    return Response.json({ message: 'Não foi possível conectar à API. Tente novamente em instantes.' }, { status: 503 });
  }
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE, forward as HEAD };
