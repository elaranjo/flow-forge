import { tenantRouter } from './tenant.router';
import { t } from '../../trpc/trpc';
import { TenantPlan } from '@prisma/client';

describe('TenantRouter', () => {
  const createCaller = (ctx: any) => {
    return t.createCallerFactory(tenantRouter)(ctx);
  };

  const mockTenant = {
    id: 'tenant-1',
    name: 'Acme Corp',
    plan: TenantPlan.PRO,
    logoUrl: 'https://example.com/logo.png',
  };

  const mockUser = {
    id: 'user-1',
    role: 'ADMIN',
    tenantId: 'tenant-1',
  };

  describe('getTenant', () => {
    it('should return tenant information and user role', async () => {
      const caller = createCaller({
        tenant: mockTenant,
        user: mockUser,
      } as any);

      const res = await caller.getTenant();
      expect(res.tenant.id).toBe('tenant-1');
      expect(res.userRole).toBe('ADMIN');
    });
  });

  describe('updateBranding', () => {
    it('should update name and bot info on PRO plan', async () => {
      const mockPrisma = {
        tenant: {
          update: jest.fn().mockResolvedValue({
            ...mockTenant,
            name: 'Acme Global',
            botName: 'AcmeBot',
          }),
        },
      };

      const caller = createCaller({
        tenant: mockTenant,
        user: mockUser,
        prisma: mockPrisma,
      } as any);

      const res = await caller.updateBranding({
        name: 'Acme Global',
        botName: 'AcmeBot',
      });

      expect(res.name).toBe('Acme Global');
      expect(mockPrisma.tenant.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'tenant-1' },
          data: expect.objectContaining({ name: 'Acme Global', botName: 'AcmeBot' }),
        }),
      );
    });
  });

  describe('addDomain & removeDomain', () => {
    it('should add valid domain for tenant', async () => {
      const mockPrisma = {
        tenantDomain: {
          create: jest.fn().mockResolvedValue({
            id: 'dom-1',
            tenantId: 'tenant-1',
            domain: 'crm.acme.com',
          }),
        },
      };

      const caller = createCaller({
        tenant: mockTenant,
        user: mockUser,
        prisma: mockPrisma,
      } as any);

      const res = await caller.addDomain({ domain: 'crm.acme.com' });
      expect(res.domain).toBe('crm.acme.com');
      expect(mockPrisma.tenantDomain.create).toHaveBeenCalledWith({
        data: { tenantId: 'tenant-1', domain: 'crm.acme.com' },
      });
    });

    it('should reject invalid domain syntax', async () => {
      const caller = createCaller({
        tenant: mockTenant,
        user: mockUser,
        prisma: {},
      } as any);

      await expect(
        caller.addDomain({ domain: 'invalid domain name with spaces!' }),
      ).rejects.toThrow('Invalid domain format');
    });
  });
});
