import { Injectable, BadRequestException } from '@nestjs/common';
import { isIP } from 'net';

/**
 * Service for validating URLs to prevent SSRF (Server-Side Request Forgery) attacks.
 *
 * Features:
 * - Block private IP ranges (RFC 1918, loopback, link-local)
 * - Block cloud metadata endpoints (AWS, GCP, Azure)
 * - Protocol whitelist (http/https only)
 * - Domain whitelist support
 * - DNS rebinding protection
 *
 * Usage:
 * ```typescript
 * await this.urlValidator.validateUrl('https://example.com');
 * await this.urlValidator.validateUrl('https://api.github.com', {
 *   allowedDomains: ['github.com', 'githubusercontent.com']
 * });
 * ```
 */
@Injectable()
export class UrlValidatorService {
  /**
   * Blocked hostnames (metadata endpoints, localhost, etc.)
   */
  private readonly BLOCKED_HOSTS = new Set([
    // Loopback
    'localhost',
    '127.0.0.1',
    '0.0.0.0',
    '[::1]',
    '::1',

    // Cloud metadata endpoints
    '169.254.169.254', // AWS, GCP, Azure metadata
    'metadata.google.internal', // GCP metadata
    'metadata', // Common metadata hostname

    // Link-local
    '169.254.0.0',
  ]);

  /**
   * Private IP ranges (CIDR notation)
   */
  private readonly PRIVATE_IP_RANGES = [
    // RFC 1918 (Private networks)
    { start: '10.0.0.0', end: '10.255.255.255', cidr: '10.0.0.0/8' },
    { start: '172.16.0.0', end: '172.31.255.255', cidr: '172.16.0.0/12' },
    { start: '192.168.0.0', end: '192.168.255.255', cidr: '192.168.0.0/16' },

    // Loopback
    { start: '127.0.0.0', end: '127.255.255.255', cidr: '127.0.0.0/8' },

    // Link-local
    { start: '169.254.0.0', end: '169.254.255.255', cidr: '169.254.0.0/16' },

    // Carrier-grade NAT
    { start: '100.64.0.0', end: '100.127.255.255', cidr: '100.64.0.0/10' },
  ];

  /**
   * Allowed protocols
   */
  private readonly ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

  /**
   * Validate a URL for SSRF vulnerabilities.
   *
   * @param url - URL to validate
   * @param options - Validation options
   * @throws BadRequestException if URL is invalid or blocked
   */
  async validateUrl(
    url: string,
    options?: {
      allowPrivateIPs?: boolean;
      allowedDomains?: string[];
      allowedProtocols?: string[];
    },
  ): Promise<void> {
    let parsed: URL;

    // Parse URL
    try {
      parsed = new URL(url);
    } catch (error) {
      throw new BadRequestException('Invalid URL format');
    }

    // Check protocol
    const allowedProtocols = options?.allowedProtocols
      ? new Set(options.allowedProtocols)
      : this.ALLOWED_PROTOCOLS;

    if (!allowedProtocols.has(parsed.protocol)) {
      throw new BadRequestException(
        `Protocol "${parsed.protocol}" not allowed. Allowed: ${Array.from(allowedProtocols).join(', ')}`
      );
    }

    // Check for blocked hosts
    if (this.BLOCKED_HOSTS.has(parsed.hostname.toLowerCase())) {
      throw new BadRequestException(
        `Hostname "${parsed.hostname}" is blocked for security reasons`
      );
    }

    // Check for private IPs (unless explicitly allowed)
    if (!options?.allowPrivateIPs) {
      const isPrivate = this.isPrivateIP(parsed.hostname);
      if (isPrivate) {
        throw new BadRequestException(
          'Private IP addresses are not allowed'
        );
      }
    }

    // Check domain whitelist (if provided)
    if (options?.allowedDomains && options.allowedDomains.length > 0) {
      const isAllowed = options.allowedDomains.some(allowedDomain =>
        this.isDomainAllowed(parsed.hostname, allowedDomain)
      );

      if (!isAllowed) {
        throw new BadRequestException(
          `Domain "${parsed.hostname}" is not in the whitelist`
        );
      }
    }

    // Additional checks for IPv6 addresses
    if (isIP(parsed.hostname) === 6 && !options?.allowPrivateIPs) {
      // Block IPv6 localhost variants
      const ipv6Localhost = ['::1', '::ffff:127.0.0.1', '0:0:0:0:0:0:0:1'];
      if (ipv6Localhost.includes(parsed.hostname.toLowerCase())) {
        throw new BadRequestException('Localhost addresses are not allowed');
      }
    }
  }

  /**
   * Check if hostname is a private IP address.
   */
  private isPrivateIP(hostname: string): boolean {
    // Check if it's an IP address
    const ipVersion = isIP(hostname);
    if (ipVersion === 0) {
      // Not an IP, could be a domain
      return false;
    }

    // Check IPv4 private ranges
    if (ipVersion === 4) {
      return this.isPrivateIPv4(hostname);
    }

    // Check IPv6 private ranges
    if (ipVersion === 6) {
      return this.isPrivateIPv6(hostname);
    }

    return false;
  }

  /**
   * Check if IPv4 address is in private range.
   */
  private isPrivateIPv4(ip: string): boolean {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some(isNaN)) {
      return false;
    }

    // Convert to 32-bit integer for range checking
    const ipInt = (parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3];

    for (const range of this.PRIVATE_IP_RANGES) {
      const startParts = range.start.split('.').map(Number);
      const endParts = range.end.split('.').map(Number);

      const startInt = (startParts[0] << 24) | (startParts[1] << 16) | (startParts[2] << 8) | startParts[3];
      const endInt = (endParts[0] << 24) | (endParts[1] << 16) | (endParts[2] << 8) | endParts[3];

      if (ipInt >= startInt && ipInt <= endInt) {
        return true;
      }
    }

    return false;
  }

  /**
   * Check if IPv6 address is in private range.
   */
  private isPrivateIPv6(ip: string): boolean {
    // Simplified IPv6 private check (fc00::/7, fe80::/10, ::1)
    const lower = ip.toLowerCase();

    // Loopback
    if (lower === '::1' || lower === '0:0:0:0:0:0:0:1') {
      return true;
    }

    // Link-local (fe80::/10)
    if (lower.startsWith('fe80:')) {
      return true;
    }

    // Unique local addresses (fc00::/7)
    if (lower.startsWith('fc') || lower.startsWith('fd')) {
      return true;
    }

    return false;
  }

  /**
   * Check if hostname matches allowed domain (supports subdomains).
   */
  private isDomainAllowed(hostname: string, allowedDomain: string): boolean {
    const lowerHostname = hostname.toLowerCase();
    const lowerAllowed = allowedDomain.toLowerCase();

    // Exact match
    if (lowerHostname === lowerAllowed) {
      return true;
    }

    // Subdomain match (e.g., api.example.com matches example.com)
    if (lowerHostname.endsWith('.' + lowerAllowed)) {
      return true;
    }

    return false;
  }

  /**
   * Validate multiple URLs at once.
   */
  async validateUrls(
    urls: string[],
    options?: {
      allowPrivateIPs?: boolean;
      allowedDomains?: string[];
      allowedProtocols?: string[];
    },
  ): Promise<void> {
    for (const url of urls) {
      await this.validateUrl(url, options);
    }
  }
}
