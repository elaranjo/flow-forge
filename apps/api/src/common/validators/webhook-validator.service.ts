import { Injectable, BadRequestException } from '@nestjs/common';
import { UrlValidatorService } from './url-validator.service';

/**
 * Webhook domain whitelist entry.
 */
export interface WebhookDomainEntry {
  domain: string;
  description?: string;
  allowSubdomains?: boolean;
}

/**
 * Service for validating webhook URLs with domain whitelisting.
 *
 * Features:
 * - Domain whitelist management
 * - Subdomain wildcard support (*.example.com)
 * - SSRF protection via UrlValidatorService
 * - Protocol validation (HTTPS only by default)
 * - Tenant-specific whitelists (future: database-backed)
 *
 * Usage:
 * ```typescript
 * await this.webhookValidator.validateWebhookUrl('https://api.example.com/webhook', tenantId);
 * ```
 */
@Injectable()
export class WebhookValidatorService {
  /**
   * Default global whitelist (common webhook providers).
   * In production, this should be extended with tenant-specific whitelists from database.
   */
  private readonly DEFAULT_WHITELIST: WebhookDomainEntry[] = [
    { domain: 'webhook.site', description: 'Webhook.site testing', allowSubdomains: true },
    { domain: 'hooks.slack.com', description: 'Slack webhooks', allowSubdomains: false },
    { domain: 'discord.com', description: 'Discord webhooks', allowSubdomains: true },
    { domain: 'zapier.com', description: 'Zapier', allowSubdomains: true },
    { domain: 'make.com', description: 'Make (Integromat)', allowSubdomains: true },
    { domain: 'n8n.cloud', description: 'n8n Cloud', allowSubdomains: true },
    { domain: 'pipedream.com', description: 'Pipedream', allowSubdomains: true },
    { domain: 'github.com', description: 'GitHub', allowSubdomains: true },
  ];

  /**
   * In-memory tenant whitelist cache.
   * In production, this should be backed by database (PrismaService).
   */
  private tenantWhitelists = new Map<string, WebhookDomainEntry[]>();

  constructor(private readonly urlValidator: UrlValidatorService) {}

  /**
   * Validate a webhook URL against whitelist and SSRF checks.
   *
   * @param url - Webhook URL to validate
   * @param tenantId - Tenant ID for tenant-specific whitelist
   * @param options - Validation options
   * @throws BadRequestException if URL is invalid
   */
  async validateWebhookUrl(
    url: string,
    tenantId?: string,
    options?: {
      requireHttps?: boolean;
      allowPrivateIPs?: boolean;
    },
  ): Promise<void> {
    const requireHttps = options?.requireHttps !== false; // Default: true

    // Step 1: Basic SSRF protection
    const allowedProtocols = requireHttps ? ['https:'] : ['http:', 'https:'];
    await this.urlValidator.validateUrl(url, {
      allowedProtocols,
      allowPrivateIPs: options?.allowPrivateIPs || false,
    });

    // Step 2: Extract hostname
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch (error) {
      throw new BadRequestException('Invalid webhook URL format');
    }

    const hostname = parsed.hostname.toLowerCase();

    // Step 3: Check against whitelist
    const whitelist = this.getWhitelist(tenantId);
    const isAllowed = this.isHostnameAllowed(hostname, whitelist);

    if (!isAllowed) {
      throw new BadRequestException(
        `Webhook domain "${hostname}" is not in the allowed whitelist. ` +
        `Contact support to add this domain.`
      );
    }
  }

  /**
   * Get combined whitelist (global + tenant-specific).
   */
  private getWhitelist(tenantId?: string): WebhookDomainEntry[] {
    const globalList = this.DEFAULT_WHITELIST;

    if (!tenantId) {
      return globalList;
    }

    const tenantList = this.tenantWhitelists.get(tenantId) || [];
    return [...globalList, ...tenantList];
  }

  /**
   * Check if hostname is allowed by whitelist.
   */
  private isHostnameAllowed(
    hostname: string,
    whitelist: WebhookDomainEntry[],
  ): boolean {
    for (const entry of whitelist) {
      const domain = entry.domain.toLowerCase();

      // Exact match
      if (hostname === domain) {
        return true;
      }

      // Subdomain match (if allowed)
      if (entry.allowSubdomains && hostname.endsWith('.' + domain)) {
        return true;
      }

      // Wildcard match (*.example.com)
      if (domain.startsWith('*.')) {
        const baseDomain = domain.substring(2); // Remove "*."
        if (hostname === baseDomain || hostname.endsWith('.' + baseDomain)) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Add a domain to tenant whitelist.
   * In production, this should persist to database.
   *
   * @param tenantId - Tenant ID
   * @param entry - Domain entry to add
   */
  addTenantDomain(tenantId: string, entry: WebhookDomainEntry): void {
    const existing = this.tenantWhitelists.get(tenantId) || [];
    existing.push(entry);
    this.tenantWhitelists.set(tenantId, existing);
  }

  /**
   * Remove a domain from tenant whitelist.
   *
   * @param tenantId - Tenant ID
   * @param domain - Domain to remove
   */
  removeTenantDomain(tenantId: string, domain: string): void {
    const existing = this.tenantWhitelists.get(tenantId) || [];
    const filtered = existing.filter((entry) => entry.domain !== domain);
    this.tenantWhitelists.set(tenantId, filtered);
  }

  /**
   * Get all whitelisted domains for a tenant.
   */
  getTenantWhitelist(tenantId: string): WebhookDomainEntry[] {
    return this.getWhitelist(tenantId);
  }

  /**
   * Get global default whitelist.
   */
  getGlobalWhitelist(): WebhookDomainEntry[] {
    return [...this.DEFAULT_WHITELIST];
  }

  /**
   * Clear tenant whitelist cache (for testing).
   */
  clearTenantCache(tenantId?: string): void {
    if (tenantId) {
      this.tenantWhitelists.delete(tenantId);
    } else {
      this.tenantWhitelists.clear();
    }
  }

  /**
   * Validate multiple webhook URLs.
   */
  async validateWebhookUrls(
    urls: string[],
    tenantId?: string,
    options?: {
      requireHttps?: boolean;
      allowPrivateIPs?: boolean;
    },
  ): Promise<void> {
    for (const url of urls) {
      await this.validateWebhookUrl(url, tenantId, options);
    }
  }

  /**
   * Check if a URL would be allowed (without throwing).
   *
   * @returns true if URL is valid and allowed
   */
  async isWebhookUrlAllowed(
    url: string,
    tenantId?: string,
    options?: {
      requireHttps?: boolean;
      allowPrivateIPs?: boolean;
    },
  ): Promise<boolean> {
    try {
      await this.validateWebhookUrl(url, tenantId, options);
      return true;
    } catch {
      return false;
    }
  }
}
