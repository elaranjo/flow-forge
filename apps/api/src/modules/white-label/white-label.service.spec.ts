import { Test, TestingModule } from '@nestjs/testing';
import { WhiteLabelService } from './white-label.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('WhiteLabelService', () => {
  let service: WhiteLabelService;
  let prisma: any;

  beforeEach(async () => {
    const mockPrisma = {
      tenant: {
        update: jest.fn(),
        findUnique: jest.fn(),
      },
      $executeRaw: jest.fn(),
      $queryRaw: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WhiteLabelService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<WhiteLabelService>(WhiteLabelService);
    prisma = module.get(PrismaService);
  });

  describe('updateBranding & getBranding', () => {
    it('should update branding fields and return complete branding profile', async () => {
      prisma.$executeRaw.mockResolvedValue(1);
      prisma.tenant.update.mockResolvedValue({});
      prisma.tenant.findUnique.mockResolvedValue({
        logoUrl: 'https://cdn.example.com/logo.png',
        theme: { primary: '#1E40AF' },
      });
      prisma.$queryRaw.mockResolvedValue([
        {
          faviconUrl: 'https://cdn.example.com/fav.ico',
          primaryColor: '#1E40AF',
          secondaryColor: '#3B82F6',
          customCss: 'body { font-sans; }',
        },
      ]);

      const result = await service.updateBranding('tenant-1', {
        logoUrl: 'https://cdn.example.com/logo.png',
        primaryColor: '#1E40AF',
        faviconUrl: 'https://cdn.example.com/fav.ico',
      });

      expect(result.logoUrl).toBe('https://cdn.example.com/logo.png');
      expect(result.primaryColor).toBe('#1E40AF');
      expect(prisma.tenant.update).toHaveBeenCalledWith({
        where: { id: 'tenant-1' },
        data: { logoUrl: 'https://cdn.example.com/logo.png' },
      });
    });
  });

  describe('addCustomDomain & verifyCustomDomain', () => {
    it('should generate verification token and DNS instructions', async () => {
      prisma.$executeRaw.mockResolvedValue(1);

      const res = await service.addCustomDomain('tenant-1', 'crm.myagency.com');

      expect(res.domain).toBe('crm.myagency.com');
      expect(res.verified).toBe(false);
      expect(res.verificationToken).toBeDefined();
      expect(res.verificationInstructions[0]).toContain('TXT record');
    });

    it('should verify domain when record exists', async () => {
      prisma.$queryRaw.mockResolvedValue([{ id: 'd-1', domain: 'crm.myagency.com' }]);
      prisma.$executeRaw.mockResolvedValue(1);

      const res = await service.verifyCustomDomain('tenant-1', 'crm.myagency.com');
      expect(res.verified).toBe(true);
      expect(prisma.$executeRaw).toHaveBeenCalled();
    });

    it('should throw error when verifying non-existent domain', async () => {
      prisma.$queryRaw.mockResolvedValue([]);

      await expect(
        service.verifyCustomDomain('tenant-1', 'unknown.com'),
      ).rejects.toThrow('Domain not found');
    });
  });

  describe('updateSSOSettings', () => {
    it('should update tenant SSO config', async () => {
      prisma.$executeRaw.mockResolvedValue(1);

      const res = await service.updateSSOSettings('tenant-1', {
        enabled: true,
        provider: 'OKTA',
        config: { ssoUrl: 'https://okta.com/app' },
      });

      expect(res.enabled).toBe(true);
      expect(res.provider).toBe('OKTA');
      expect(prisma.$executeRaw).toHaveBeenCalled();
    });
  });
});
