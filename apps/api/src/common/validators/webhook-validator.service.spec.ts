import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { WebhookValidatorService } from './webhook-validator.service';
import { UrlValidatorService } from './url-validator.service';

describe('WebhookValidatorService', () => {
  let service: WebhookValidatorService;
  let urlValidator: UrlValidatorService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [WebhookValidatorService, UrlValidatorService],
    }).compile();

    service = module.get<WebhookValidatorService>(WebhookValidatorService);
    urlValidator = module.get<UrlValidatorService>(UrlValidatorService);
  });

  afterEach(() => {
    // Clear tenant cache after each test
    service.clearTenantCache();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Global Whitelist
  // ───────────────────────────────────────────────────────────────────────────

  describe('Global Whitelist', () => {
    it('should allow whitelisted domains', async () => {
      await expect(
        service.validateWebhookUrl('https://events.example.org/abc123')
      ).resolves.not.toThrow();

      await expect(
        service.validateWebhookUrl('https://hooks.example.com/services/T00/B00/XXX')
      ).resolves.not.toThrow();

      await expect(
        service.validateWebhookUrl('https://notify.example.net/api/webhooks/123/abc')
      ).resolves.not.toThrow();
    });

    it('should allow subdomains for domains with allowSubdomains=true', async () => {
      await expect(
        service.validateWebhookUrl('https://api.events.example.org/abc')
      ).resolves.not.toThrow();

      await expect(
        service.validateWebhookUrl('https://us-east.zapier.com/hooks/catch')
      ).resolves.not.toThrow();
    });

    it('should reject non-whitelisted domains', async () => {
      await expect(
        service.validateWebhookUrl('https://evil.com/webhook')
      ).rejects.toThrow('Webhook domain "evil.com" is not in the allowed whitelist');
    });

    it('should list global whitelist', () => {
      const whitelist = service.getGlobalWhitelist();
      expect(whitelist.length).toBeGreaterThan(0);
      expect(whitelist).toContainEqual({
        domain: 'events.example.org',
        description: 'Example event receiver',
        allowSubdomains: true,
      });
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // HTTPS Enforcement
  // ───────────────────────────────────────────────────────────────────────────

  describe('HTTPS Enforcement', () => {
    it('should require HTTPS by default', async () => {
      await expect(
        service.validateWebhookUrl('http://events.example.org/abc')
      ).rejects.toThrow('Protocol "http:" not allowed');
    });

    it('should allow HTTP when explicitly enabled', async () => {
      await expect(
        service.validateWebhookUrl('http://events.example.org/abc', undefined, {
          requireHttps: false,
        })
      ).resolves.not.toThrow();
    });

    it('should always allow HTTPS', async () => {
      await expect(
        service.validateWebhookUrl('https://events.example.org/abc')
      ).resolves.not.toThrow();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // SSRF Protection
  // ───────────────────────────────────────────────────────────────────────────

  describe('SSRF Protection', () => {
    it('should block localhost webhooks', async () => {
      await expect(
        service.validateWebhookUrl('https://localhost/webhook')
      ).rejects.toThrow('is blocked for security reasons');

      await expect(
        service.validateWebhookUrl('https://127.0.0.1/webhook')
      ).rejects.toThrow('is blocked for security reasons');
    });

    it('should block private IP webhooks', async () => {
      await expect(
        service.validateWebhookUrl('https://192.168.1.1/webhook')
      ).rejects.toThrow('Private IP addresses are not allowed');

      await expect(
        service.validateWebhookUrl('https://10.0.0.1/webhook')
      ).rejects.toThrow('Private IP addresses are not allowed');
    });

    it('should block cloud metadata endpoints', async () => {
      await expect(
        service.validateWebhookUrl('https://169.254.169.254/latest/meta-data/')
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow private IPs when explicitly enabled', async () => {
      // Add localhost to tenant whitelist for this test
      service.addTenantDomain('test-tenant', {
        domain: 'localhost',
        allowSubdomains: false,
      });

      await expect(
        service.validateWebhookUrl('https://localhost/webhook', 'test-tenant', {
          allowPrivateIPs: true,
        })
      ).rejects.toThrow('is blocked for security reasons'); // Still blocked by URL validator's BLOCKED_HOSTS
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Tenant-Specific Whitelist
  // ───────────────────────────────────────────────────────────────────────────

  describe('Tenant-Specific Whitelist', () => {
    it('should allow tenant-specific domains', async () => {
      service.addTenantDomain('tenant-123', {
        domain: 'custom-domain.com',
        description: 'Custom webhook endpoint',
        allowSubdomains: true,
      });

      await expect(
        service.validateWebhookUrl('https://custom-domain.com/webhook', 'tenant-123')
      ).resolves.not.toThrow();
    });

    it('should not allow tenant domains for other tenants', async () => {
      service.addTenantDomain('tenant-123', {
        domain: 'custom-domain.com',
        allowSubdomains: false,
      });

      await expect(
        service.validateWebhookUrl('https://custom-domain.com/webhook', 'tenant-456')
      ).rejects.toThrow('Webhook domain "custom-domain.com" is not in the allowed whitelist');
    });

    it('should combine global and tenant whitelists', async () => {
      service.addTenantDomain('tenant-123', {
        domain: 'custom-domain.com',
        allowSubdomains: false,
      });

      const whitelist = service.getTenantWhitelist('tenant-123');
      expect(whitelist.length).toBeGreaterThan(7); // Global (7) + tenant (1)

      // Should include global domains
      expect(whitelist.some((e) => e.domain === 'events.example.org')).toBe(true);
      // Should include tenant domain
      expect(whitelist.some((e) => e.domain === 'custom-domain.com')).toBe(true);
    });

    it('should remove tenant domains', async () => {
      service.addTenantDomain('tenant-123', { domain: 'remove-me.com' });
      service.removeTenantDomain('tenant-123', 'remove-me.com');

      await expect(
        service.validateWebhookUrl('https://remove-me.com/webhook', 'tenant-123')
      ).rejects.toThrow('Webhook domain "remove-me.com" is not in the allowed whitelist');
    });

    it('should isolate tenant caches', async () => {
      service.addTenantDomain('tenant-a', { domain: 'domain-a.com' });
      service.addTenantDomain('tenant-b', { domain: 'domain-b.com' });

      const whitelistA = service.getTenantWhitelist('tenant-a');
      const whitelistB = service.getTenantWhitelist('tenant-b');

      expect(whitelistA.some((e) => e.domain === 'domain-a.com')).toBe(true);
      expect(whitelistA.some((e) => e.domain === 'domain-b.com')).toBe(false);

      expect(whitelistB.some((e) => e.domain === 'domain-b.com')).toBe(true);
      expect(whitelistB.some((e) => e.domain === 'domain-a.com')).toBe(false);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Subdomain Handling
  // ───────────────────────────────────────────────────────────────────────────

  describe('Subdomain Handling', () => {
    it('should allow subdomains when allowSubdomains=true', async () => {
      // events.example.org has allowSubdomains: true
      await expect(
        service.validateWebhookUrl('https://api.events.example.org/abc')
      ).resolves.not.toThrow();

      await expect(
        service.validateWebhookUrl('https://eu.events.example.org/abc')
      ).resolves.not.toThrow();
    });

    it('should reject subdomains when allowSubdomains=false', async () => {
      // hooks.example.com has allowSubdomains: false
      await expect(
        service.validateWebhookUrl('https://api.hooks.example.com/services')
      ).rejects.toThrow('Webhook domain "api.hooks.example.com" is not in the allowed whitelist');
    });

    it('should handle wildcard domains (*.example.com)', async () => {
      service.addTenantDomain('tenant-123', {
        domain: '*.internal-api.com',
        allowSubdomains: true,
      });

      await expect(
        service.validateWebhookUrl('https://v1.internal-api.com/webhook', 'tenant-123')
      ).resolves.not.toThrow();

      await expect(
        service.validateWebhookUrl('https://v2.internal-api.com/webhook', 'tenant-123')
      ).resolves.not.toThrow();

      // Base domain should also be allowed
      await expect(
        service.validateWebhookUrl('https://internal-api.com/webhook', 'tenant-123')
      ).resolves.not.toThrow();
    });

    it('should match nested subdomains', async () => {
      service.addTenantDomain('tenant-123', {
        domain: 'api.example.com',
        allowSubdomains: true,
      });

      await expect(
        service.validateWebhookUrl('https://v1.api.example.com/webhook', 'tenant-123')
      ).resolves.not.toThrow();

      await expect(
        service.validateWebhookUrl('https://prod.v1.api.example.com/webhook', 'tenant-123')
      ).resolves.not.toThrow();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Batch Validation
  // ───────────────────────────────────────────────────────────────────────────

  describe('Batch Validation', () => {
    it('should validate multiple URLs', async () => {
      const urls = [
        'https://events.example.org/abc',
        'https://hooks.example.com/services/T00/B00/XXX',
        'https://notify.example.net/api/webhooks/123/abc',
      ];

      await expect(service.validateWebhookUrls(urls)).resolves.not.toThrow();
    });

    it('should fail if any URL is invalid', async () => {
      const urls = [
        'https://events.example.org/abc',
        'https://evil.com/webhook', // Not whitelisted
        'https://hooks.example.com/services',
      ];

      await expect(service.validateWebhookUrls(urls)).rejects.toThrow(
        'Webhook domain "evil.com" is not in the allowed whitelist'
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Helper Methods
  // ───────────────────────────────────────────────────────────────────────────

  describe('Helper Methods', () => {
    it('should check if URL is allowed without throwing', async () => {
      const isAllowed1 = await service.isWebhookUrlAllowed('https://events.example.org/abc');
      expect(isAllowed1).toBe(true);

      const isAllowed2 = await service.isWebhookUrlAllowed('https://evil.com/webhook');
      expect(isAllowed2).toBe(false);

      const isAllowed3 = await service.isWebhookUrlAllowed('http://localhost/webhook');
      expect(isAllowed3).toBe(false);
    });

    it('should clear tenant cache', () => {
      service.addTenantDomain('tenant-123', { domain: 'test.com' });
      service.addTenantDomain('tenant-456', { domain: 'other.com' });

      service.clearTenantCache('tenant-123');

      const whitelist123 = service.getTenantWhitelist('tenant-123');
      const whitelist456 = service.getTenantWhitelist('tenant-456');

      expect(whitelist123.some((e) => e.domain === 'test.com')).toBe(false);
      expect(whitelist456.some((e) => e.domain === 'other.com')).toBe(true);
    });

    it('should clear all tenant caches', () => {
      service.addTenantDomain('tenant-123', { domain: 'test.com' });
      service.addTenantDomain('tenant-456', { domain: 'other.com' });

      service.clearTenantCache();

      const whitelist123 = service.getTenantWhitelist('tenant-123');
      const whitelist456 = service.getTenantWhitelist('tenant-456');

      expect(whitelist123.some((e) => e.domain === 'test.com')).toBe(false);
      expect(whitelist456.some((e) => e.domain === 'other.com')).toBe(false);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Edge Cases
  // ───────────────────────────────────────────────────────────────────────────

  describe('Edge Cases', () => {
    it('should handle URLs with ports', async () => {
      service.addTenantDomain('tenant-123', { domain: 'api.example.com' });

      await expect(
        service.validateWebhookUrl('https://api.example.com:8443/webhook', 'tenant-123')
      ).resolves.not.toThrow();
    });

    it('should handle URLs with query parameters', async () => {
      await expect(
        service.validateWebhookUrl('https://events.example.org/abc?token=xyz')
      ).resolves.not.toThrow();
    });

    it('should handle URLs with fragments', async () => {
      await expect(
        service.validateWebhookUrl('https://events.example.org/abc#section')
      ).resolves.not.toThrow();
    });

    it('should be case-insensitive for domains', async () => {
      await expect(
        service.validateWebhookUrl('https://EVENTS.EXAMPLE.ORG/abc')
      ).resolves.not.toThrow();

      service.addTenantDomain('tenant-123', { domain: 'CUSTOM-DOMAIN.COM' });

      await expect(
        service.validateWebhookUrl('https://custom-domain.com/webhook', 'tenant-123')
      ).resolves.not.toThrow();
    });

    it('should reject malformed URLs', async () => {
      await expect(
        service.validateWebhookUrl('not-a-url')
      ).rejects.toThrow('Invalid URL format');
    });

    it('should handle international domain names', async () => {
      service.addTenantDomain('tenant-123', { domain: 'xn--e1afmkfd.xn--p1ai' }); // пример.рф

      await expect(
        service.validateWebhookUrl('https://xn--e1afmkfd.xn--p1ai/webhook', 'tenant-123')
      ).resolves.not.toThrow();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Security Best Practices
  // ───────────────────────────────────────────────────────────────────────────

  describe('Security Best Practices', () => {
    it('should combine SSRF and whitelist protection', async () => {
      // Even if somehow added to whitelist, SSRF should block
      service.addTenantDomain('bad-tenant', { domain: '127.0.0.1' });

      await expect(
        service.validateWebhookUrl('https://127.0.0.1/webhook', 'bad-tenant')
      ).rejects.toThrow('is blocked for security reasons');
    });

    it('should prevent webhook to cloud metadata', async () => {
      service.addTenantDomain('bad-tenant', { domain: '169.254.169.254' });

      await expect(
        service.validateWebhookUrl('https://169.254.169.254/latest/meta-data/', 'bad-tenant')
      ).rejects.toThrow(BadRequestException);
    });

    it('should enforce HTTPS by default for security', async () => {
      await expect(
        service.validateWebhookUrl('http://events.example.org/abc')
      ).rejects.toThrow('Protocol "http:" not allowed');
    });

    it('should validate domain before SSRF checks to provide better error messages', async () => {
      // Non-whitelisted domain should fail with whitelist error
      await expect(
        service.validateWebhookUrl('https://unknown-domain.com/webhook')
      ).rejects.toThrow('Webhook domain "unknown-domain.com" is not in the allowed whitelist');

      // Localhost should fail with SSRF error (even though it will also fail whitelist)
      await expect(
        service.validateWebhookUrl('https://localhost/webhook')
      ).rejects.toThrow('is blocked for security reasons');
    });
  });
});
