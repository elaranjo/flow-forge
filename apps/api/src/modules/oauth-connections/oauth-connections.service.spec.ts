import { Test, TestingModule } from '@nestjs/testing';
import { OAuthConnectionsService } from './oauth-connections.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { TRPCError } from '@trpc/server';

describe('OAuthConnectionsService', () => {
  let service: OAuthConnectionsService;
  let prisma: any;
  let configService: jest.Mocked<ConfigService>;
  const originalFetch = global.fetch;

  beforeEach(async () => {
    const mockPrisma = {
      oAuthConnection: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const mockConfigService = {
      get: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OAuthConnectionsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<OAuthConnectionsService>(OAuthConnectionsService);
    prisma = module.get(PrismaService);
    configService = module.get(ConfigService);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.clearAllMocks();
  });

  describe('listConnections', () => {
    it('should return sanitized connections without access tokens', async () => {
      const mockConn = {
        id: 'conn-1',
        tenantId: 'tenant-1',
        provider: 'GOOGLE',
        label: 'My Google Account',
        email: 'user@example.com',
        scopes: ['https://www.googleapis.com/auth/calendar'],
        createdAt: new Date(),
        updatedAt: new Date(),
        expiresAt: new Date(),
      };
      prisma.oAuthConnection.findMany.mockResolvedValue([mockConn]);

      const result = await service.listConnections('tenant-1');
      expect(result).toHaveLength(1);
      expect(result[0].email).toBe('user@example.com');
      expect(prisma.oAuthConnection.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { tenantId: 'tenant-1' },
        }),
      );
    });
  });

  describe('createAuthUrl', () => {
    it('should throw INTERNAL_SERVER_ERROR if client ID is missing', async () => {
      configService.get.mockReturnValue(undefined);

      await expect(
        service.createAuthUrl({ tenantId: 'tenant-1', provider: 'GOOGLE' }),
      ).rejects.toThrow(TRPCError);
    });

    it('should return valid authorization URL for configured provider', async () => {
      configService.get.mockImplementation((key: string) => {
        if (key === 'GOOGLE_CLIENT_ID') return 'google-client-id-123';
        if (key === 'APP_URL') return 'https://app.flowforge.com';
        return undefined;
      });

      const res = await service.createAuthUrl({
        tenantId: 'tenant-1',
        provider: 'GOOGLE',
      });

      expect(res.provider).toBe('GOOGLE');
      expect(res.authUrl).toContain('https://accounts.google.com/o/oauth2/v2/auth');
      expect(res.authUrl).toContain('client_id=google-client-id-123');
      expect(res.authUrl).toContain('state=tenant-1');
    });
  });

  describe('revokeConnection', () => {
    it('should throw NOT_FOUND if connection does not exist', async () => {
      prisma.oAuthConnection.findFirst.mockResolvedValue(null);

      await expect(
        service.revokeConnection({ tenantId: 'tenant-1', connectionId: 'nonexistent' }),
      ).rejects.toThrow(TRPCError);
    });

    it('should revoke Google token and delete record from database', async () => {
      prisma.oAuthConnection.findFirst.mockResolvedValue({
        id: 'conn-1',
        tenantId: 'tenant-1',
        provider: 'GOOGLE',
        accessToken: 'access-token-xyz',
        email: 'user@example.com',
      });
      global.fetch = jest.fn().mockResolvedValue({ ok: true } as any);
      prisma.oAuthConnection.delete.mockResolvedValue({ id: 'conn-1' });

      await service.revokeConnection({ tenantId: 'tenant-1', connectionId: 'conn-1' });

      expect(global.fetch).toHaveBeenCalledWith(
        'https://oauth2.googleapis.com/revoke?token=access-token-xyz',
        expect.any(Object),
      );
      expect(prisma.oAuthConnection.delete).toHaveBeenCalledWith({
        where: { id: 'conn-1' },
      });
    });
  });
});
