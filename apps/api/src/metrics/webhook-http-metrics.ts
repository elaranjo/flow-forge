const webhookPrefixes: ReadonlyArray<readonly [string, string]> = [
  ['/stripe/webhook', 'stripe'],
  ['/webhooks/telegram', 'telegram'],
  ['/webhooks/whatsapp', 'meta_whatsapp'],
  ['/webhooks/twilio/whatsapp', 'twilio_whatsapp'],
  ['/api/calendar/webhook', 'calendar'],
  ['/api/v1/webhooks/messages', 'message_sync'],
  ['/webhooks/incoming', 'generic'],
  ['/webhooks', 'generic'],
];

/** Returns only a fixed provider label; never returns the request path or token. */
export function classifyWebhookSource(path: string): string | null {
  const normalizedPath = path.split('?', 1)[0].replace(/\/+$/, '') || '/';
  const entry = webhookPrefixes.find(([prefix]) => normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`));
  return entry?.[1] ?? null;
}
