import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { UrlValidatorService } from './url-validator.service';

describe('UrlValidatorService', () => {
  let service: UrlValidatorService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [UrlValidatorService],
    }).compile();

    service = module.get<UrlValidatorService>(UrlValidatorService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Valid URLs
  // ───────────────────────────────────────────────────────────────────────────

  describe('Valid URLs', () => {
    it('should allow valid HTTPS URLs', async () => {
      await expect(service.validateUrl('https://example.com')).resolves.not.toThrow();
      await expect(service.validateUrl('https://api.github.com')).resolves.not.toThrow();
      await expect(service.validateUrl('https://www.google.com/search?q=test')).resolves.not.toThrow();
    });

    it('should allow valid HTTP URLs', async () => {
      await expect(service.validateUrl('http://example.com')).resolves.not.toThrow();
      await expect(service.validateUrl('http://httpbin.org/get')).resolves.not.toThrow();
    });

    it('should allow URLs with ports', async () => {
      await expect(service.validateUrl('https://example.com:8443')).resolves.not.toThrow();
      await expect(service.validateUrl('http://example.com:8080')).resolves.not.toThrow();
    });

    it('should allow URLs with paths and query strings', async () => {
      await expect(service.validateUrl('https://example.com/api/v1/users?page=1')).resolves.not.toThrow();
      await expect(service.validateUrl('https://example.com/path/to/resource#section')).resolves.not.toThrow();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // SSRF Protection - Localhost
  // ───────────────────────────────────────────────────────────────────────────

  describe('SSRF Protection - Localhost', () => {
    it('should block localhost', async () => {
      await expect(service.validateUrl('http://localhost')).rejects.toThrow(BadRequestException);
      await expect(service.validateUrl('http://localhost:8080')).rejects.toThrow(BadRequestException);
    });

    it('should block 127.0.0.1', async () => {
      await expect(service.validateUrl('http://127.0.0.1')).rejects.toThrow('is blocked for security reasons');
      await expect(service.validateUrl('http://127.0.0.1:3000')).rejects.toThrow(BadRequestException);
    });

    it('should block 0.0.0.0', async () => {
      await expect(service.validateUrl('http://0.0.0.0')).rejects.toThrow(BadRequestException);
    });

    it('should block IPv6 localhost', async () => {
      await expect(service.validateUrl('http://[::1]')).rejects.toThrow(BadRequestException);
      await expect(service.validateUrl('http://[0:0:0:0:0:0:0:1]')).rejects.toThrow(BadRequestException);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // SSRF Protection - Private IPs
  // ───────────────────────────────────────────────────────────────────────────

  describe('SSRF Protection - Private IPs', () => {
    it('should block 10.x.x.x range', async () => {
      await expect(service.validateUrl('http://10.0.0.1')).rejects.toThrow('Private IP addresses are not allowed');
      await expect(service.validateUrl('http://10.10.10.10')).rejects.toThrow(BadRequestException);
      await expect(service.validateUrl('http://10.255.255.255')).rejects.toThrow(BadRequestException);
    });

    it('should block 192.168.x.x range', async () => {
      await expect(service.validateUrl('http://192.168.1.1')).rejects.toThrow('Private IP addresses are not allowed');
      await expect(service.validateUrl('http://192.168.0.100')).rejects.toThrow(BadRequestException);
    });

    it('should block 172.16.x.x - 172.31.x.x range', async () => {
      await expect(service.validateUrl('http://172.16.0.1')).rejects.toThrow('Private IP addresses are not allowed');
      await expect(service.validateUrl('http://172.31.255.255')).rejects.toThrow(BadRequestException);
      await expect(service.validateUrl('http://172.20.10.1')).rejects.toThrow(BadRequestException);
    });

    it('should block link-local 169.254.x.x range', async () => {
      await expect(service.validateUrl('http://169.254.1.1')).rejects.toThrow('Private IP addresses are not allowed');
      await expect(service.validateUrl('http://169.254.169.254')).rejects.toThrow(BadRequestException);
    });

    it('should allow private IPs when explicitly allowed', async () => {
      await expect(
        service.validateUrl('http://192.168.1.1', { allowPrivateIPs: true })
      ).resolves.not.toThrow();

      await expect(
        service.validateUrl('http://10.0.0.1', { allowPrivateIPs: true })
      ).resolves.not.toThrow();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // SSRF Protection - Cloud Metadata
  // ───────────────────────────────────────────────────────────────────────────

  describe('SSRF Protection - Cloud Metadata', () => {
    it('should block AWS/GCP/Azure metadata endpoint', async () => {
      await expect(service.validateUrl('http://169.254.169.254')).rejects.toThrow(BadRequestException);
      await expect(service.validateUrl('http://169.254.169.254/latest/meta-data/')).rejects.toThrow(BadRequestException);
    });

    it('should block GCP metadata hostname', async () => {
      await expect(service.validateUrl('http://metadata.google.internal')).rejects.toThrow('is blocked for security reasons');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Protocol Validation
  // ───────────────────────────────────────────────────────────────────────────

  describe('Protocol Validation', () => {
    it('should block non-HTTP(S) protocols by default', async () => {
      await expect(service.validateUrl('ftp://example.com')).rejects.toThrow('Protocol "ftp:" not allowed');
      await expect(service.validateUrl('file:///etc/passwd')).rejects.toThrow('Protocol "file:" not allowed');
      await expect(service.validateUrl('javascript:alert(1)')).rejects.toThrow('Protocol "javascript:" not allowed');
      await expect(service.validateUrl('data:text/html,<script>alert(1)</script>')).rejects.toThrow('Protocol "data:" not allowed');
    });

    it('should allow custom protocols when specified', async () => {
      await expect(
        service.validateUrl('ftp://example.com', {
          allowedProtocols: ['ftp:']
        })
      ).resolves.not.toThrow();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Domain Whitelist
  // ───────────────────────────────────────────────────────────────────────────

  describe('Domain Whitelist', () => {
    it('should allow exact domain match', async () => {
      await expect(
        service.validateUrl('https://example.com', {
          allowedDomains: ['example.com']
        })
      ).resolves.not.toThrow();
    });

    it('should allow subdomain match', async () => {
      await expect(
        service.validateUrl('https://api.github.com', {
          allowedDomains: ['github.com']
        })
      ).resolves.not.toThrow();

      await expect(
        service.validateUrl('https://sub.domain.example.com', {
          allowedDomains: ['example.com']
        })
      ).resolves.not.toThrow();
    });

    it('should block non-whitelisted domains', async () => {
      await expect(
        service.validateUrl('https://evil.com', {
          allowedDomains: ['example.com', 'github.com']
        })
      ).rejects.toThrow('Domain "evil.com" is not in the whitelist');
    });

    it('should be case-insensitive for domain matching', async () => {
      await expect(
        service.validateUrl('https://API.GitHub.COM', {
          allowedDomains: ['github.com']
        })
      ).resolves.not.toThrow();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Invalid URLs
  // ───────────────────────────────────────────────────────────────────────────

  describe('Invalid URLs', () => {
    it('should reject malformed URLs', async () => {
      await expect(service.validateUrl('not-a-url')).rejects.toThrow('Invalid URL format');
      await expect(service.validateUrl('htp://example.com')).rejects.toThrow('Protocol "htp:" not allowed');
      await expect(service.validateUrl('//example.com')).rejects.toThrow('Invalid URL format');
    });

    it('should reject URLs without protocol', async () => {
      await expect(service.validateUrl('example.com')).rejects.toThrow('Invalid URL format');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Batch Validation
  // ───────────────────────────────────────────────────────────────────────────

  describe('Batch Validation', () => {
    it('should validate multiple URLs', async () => {
      const urls = [
        'https://example.com',
        'https://api.github.com',
        'https://www.google.com'
      ];

      await expect(service.validateUrls(urls)).resolves.not.toThrow();
    });

    it('should fail if any URL is invalid', async () => {
      const urls = [
        'https://example.com',
        'http://localhost', // Invalid
        'https://api.github.com'
      ];

      await expect(service.validateUrls(urls)).rejects.toThrow(BadRequestException);
    });

    it('should respect options for all URLs', async () => {
      const urls = [
        'https://api.github.com',
        'https://raw.githubusercontent.com'
      ];

      await expect(
        service.validateUrls(urls, {
          allowedDomains: ['github.com', 'githubusercontent.com']
        })
      ).resolves.not.toThrow();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Edge Cases
  // ───────────────────────────────────────────────────────────────────────────

  describe('Edge Cases', () => {
    it('should handle URLs with authentication', async () => {
      await expect(
        service.validateUrl('https://user:pass@example.com')
      ).resolves.not.toThrow();
    });

    it('should handle URLs with encoded characters', async () => {
      await expect(
        service.validateUrl('https://example.com/path%20with%20spaces')
      ).resolves.not.toThrow();
    });

    it('should handle international domain names', async () => {
      await expect(
        service.validateUrl('https://例え.jp')
      ).resolves.not.toThrow();
    });
  });
});
