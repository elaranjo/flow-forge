import { classifyWebhookSource } from './webhook-http-metrics';

describe('classifyWebhookSource', () => {
  it.each([
    ['/stripe/webhook', 'stripe'],
    ['/webhooks/telegram/tenant-secret/agent-secret', 'telegram'],
    ['/webhooks/whatsapp/tenant-secret', 'meta_whatsapp'],
    ['/webhooks/twilio/whatsapp/tenant-secret', 'twilio_whatsapp'],
    ['/api/calendar/webhook', 'calendar'],
    ['/api/v1/webhooks/messages/tenant-secret', 'message_sync'],
    ['/webhooks/incoming/token-secret', 'generic'],
  ])('maps %s to a fixed, non-sensitive provider label', (path, expected) => {
    expect(classifyWebhookSource(path)).toBe(expected);
    expect(classifyWebhookSource(path)).not.toContain('secret');
  });

  it('ignores non-webhook paths and query strings', () => {
    expect(classifyWebhookSource('/crm/leads/tenant-secret')).toBeNull();
    expect(classifyWebhookSource('/stripe/webhook?token=secret')).toBe('stripe');
  });
});
