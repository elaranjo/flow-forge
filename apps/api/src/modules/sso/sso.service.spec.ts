import { Test, TestingModule } from '@nestjs/testing';
import { SSOService } from './sso.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  SSOProviderNotFoundException,
  SSOAuthenticationException,
} from './exceptions/sso.exceptions';

describe('SSOService', () => {
  let service: SSOService;
  let prisma: any;

  beforeEach(async () => {
    const mockPrisma = {
      sSOProvider: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      sSOSession: {
        create: jest.fn(),
        findUnique: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SSOService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<SSOService>(SSOService);
    prisma = module.get(PrismaService);
  });

  describe('handleSAMLLogin', () => {
    it('should throw SSOProviderNotFoundException if provider does not exist', async () => {
      prisma.sSOProvider.findUnique.mockResolvedValue(null);

      await expect(
        service.handleSAMLLogin({ email: 'user@company.com' }, 'prov-1'),
      ).rejects.toThrow(SSOProviderNotFoundException);
    });

    it('should throw SSOAuthenticationException if email is missing in SAML profile', async () => {
      prisma.sSOProvider.findUnique.mockResolvedValue({
        id: 'prov-1',
        enabled: true,
      });

      await expect(
        service.handleSAMLLogin({}, 'prov-1'),
      ).rejects.toThrow(SSOAuthenticationException);
    });

    it('should perform JIT provisioning when user does not exist and jitEnabled is true', async () => {
      prisma.sSOProvider.findUnique.mockResolvedValue({
        id: 'prov-1',
        name: 'Okta Enterprise',
        enabled: true,
        jitEnabled: true,
        tenantId: 'tenant-1',
        roleMapping: { 'Okta-Admins': 'ADMIN' },
      });

      prisma.user.findUnique.mockResolvedValue(null); // not found
      prisma.user.create.mockResolvedValue({
        id: 'user-new',
        email: 'newuser@corp.com',
        name: 'New User',
        role: 'ADMIN',
        tenantId: 'tenant-1',
      });

      prisma.sSOSession.create.mockResolvedValue({
        id: 'sess-1',
        sessionId: 'saml-session-123',
        userId: 'user-new',
      });

      const res = await service.handleSAMLLogin(
        {
          email: 'newuser@corp.com',
          displayName: 'New User',
          groups: ['Okta-Admins'],
          sessionIndex: 'saml-session-123',
        },
        'prov-1',
      );

      expect(res.user.id).toBe('user-new');
      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          email: 'newuser@corp.com',
          name: 'New User',
          role: 'ADMIN',
          tenantId: 'tenant-1',
        },
      });
      expect(prisma.sSOSession.create).toHaveBeenCalled();
    });

    it('should authenticate existing user and create SSO session', async () => {
      prisma.sSOProvider.findUnique.mockResolvedValue({
        id: 'prov-1',
        name: 'Okta Enterprise',
        enabled: true,
        jitEnabled: false,
        tenantId: 'tenant-1',
      });

      const existingUser = {
        id: 'user-existing',
        email: 'existing@corp.com',
        role: 'MEMBER',
      };
      prisma.user.findUnique.mockResolvedValue(existingUser);
      prisma.sSOSession.create.mockResolvedValue({ id: 'sess-1', userId: 'user-existing' });

      const res = await service.handleSAMLLogin(
        { email: 'existing@corp.com', sessionIndex: 'sess-abc' },
        'prov-1',
      );

      expect(res.user.id).toBe('user-existing');
      expect(prisma.user.create).not.toHaveBeenCalled();
    });
  });

  describe('validateSSOSession', () => {
    it('should return null when session is expired', async () => {
      prisma.sSOSession.findUnique.mockResolvedValue({
        sessionId: 'expired-sess',
        expiresAt: new Date(Date.now() - 60000), // in past
        user: { id: 'u-1' },
      });

      const user = await service.validateSSOSession('expired-sess');
      expect(user).toBeNull();
    });

    it('should return user when session is valid', async () => {
      prisma.sSOSession.findUnique.mockResolvedValue({
        sessionId: 'active-sess',
        expiresAt: new Date(Date.now() + 60000), // in future
        user: { id: 'u-1', email: 'valid@example.com' },
      });

      const user = await service.validateSSOSession('active-sess');
      expect(user?.email).toBe('valid@example.com');
    });
  });
});
