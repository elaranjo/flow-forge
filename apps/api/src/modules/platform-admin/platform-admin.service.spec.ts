import { Test, TestingModule } from '@nestjs/testing';
import { PlatformAdminService } from './platform-admin.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('PlatformAdminService', () => {
  let service: PlatformAdminService;
  let prisma: any;

  beforeEach(async () => {
    const mockPrisma: Record<string, any> = {
      modelMapping: {
        findMany: jest.fn(),
        upsert: jest.fn(),
        updateMany: jest.fn(),
        delete: jest.fn(),
      },
      providerCredential: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        delete: jest.fn(),
      },
      providerEnvironmentReadiness: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
      providerReadinessAudit: { create: jest.fn() },
    };
    mockPrisma.$transaction = jest.fn(async (callback: (transaction: typeof mockPrisma) => unknown) => callback(mockPrisma));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlatformAdminService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<PlatformAdminService>(PlatformAdminService);
    prisma = module.get(PrismaService);
  });

  describe('upsertModelMapping', () => {
    it('should unset other defaults when setting isDefault true', async () => {
      prisma.modelMapping.updateMany.mockResolvedValue({ count: 1 });
      prisma.modelMapping.upsert.mockResolvedValue({
        id: 'mm-1',
        modelType: 'CHAT',
        modelSize: 'SMALL',
        provider: 'OPENAI',
        model: 'gpt-4o-mini',
        isDefault: true,
      });

      const res = await service.upsertModelMapping({
        modelType: 'CHAT' as any,
        modelSize: 'SMALL' as any,
        provider: 'OPENAI' as any,
        model: 'gpt-4o-mini',
        label: 'GPT-4o Mini',
        isDefault: true,
      });

      expect(prisma.modelMapping.updateMany).toHaveBeenCalledWith({
        where: { modelType: 'CHAT', modelSize: 'SMALL', isDefault: true },
        data: { isDefault: false },
      });
      expect(res.isDefault).toBe(true);
    });
  });

  describe('listCredentials', () => {
    it('should redact sensitive API keys showing only last 4 characters', async () => {
      prisma.providerCredential.findMany.mockResolvedValue([
        {
          id: 'cred-1',
          provider: 'OPENAI',
          apiKey: ['sample', 'key', '1234567890abcdef1234'].join('-'),
          label: 'Production Key',
        },
        {
          id: 'cred-2',
          provider: 'ANTHROPIC',
          apiKey: 'test',
          label: 'Short Key',
        },
      ]);

      const result = await service.listCredentials();

      expect(result[0].apiKey).toBe('••••1234');
      expect(result[1].apiKey).toBe('••••');
    });
  });

  describe('deleteModelMapping', () => {
    it('should delete mapping by id', async () => {
      prisma.modelMapping.delete.mockResolvedValue({ id: 'mm-1' });

      await service.deleteModelMapping('mm-1');
      expect(prisma.modelMapping.delete).toHaveBeenCalledWith({ where: { id: 'mm-1' } });
    });
  });

  describe('setProviderReadiness', () => {
    it('requires evidence, version, scopes, and verified configuration and connection before acceptance', async () => {
      await expect(service.setProviderReadiness({
        actorUserId: 'root-1', provider: 'GMAIL', environment: 'STAGING', accepted: true,
        acceptanceVersion: 'v1', evidenceReference: 'docs/evidence.md', authorizedScopes: ['gmail.send'],
        configurationVerified: true,
      })).rejects.toThrow('verified configuration and connection');
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('persists accepted evidence and an immutable actor audit', async () => {
      prisma.providerEnvironmentReadiness.findUnique.mockResolvedValue(null);
      prisma.providerEnvironmentReadiness.upsert.mockImplementation(async ({ create }: { create: Record<string, unknown> }) => ({ id: 'readiness-1', ...create }));
      prisma.providerReadinessAudit.create.mockResolvedValue({ id: 'audit-1' });

      const result = await service.setProviderReadiness({
        actorUserId: 'root-1', provider: 'GMAIL', environment: 'STAGING', accepted: true,
        acceptanceVersion: 'v1', evidenceReference: 'docs/gmail-staging-acceptance.md',
        authorizedScopes: ['https://www.googleapis.com/auth/gmail.send'],
        configurationVerified: true, connectionVerified: true,
      });

      expect(result.accepted).toBe(true);
      expect(result.acceptedByUserId).toBe('root-1');
      expect(prisma.providerReadinessAudit.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ actorUserId: 'root-1', provider: 'GMAIL', environment: 'STAGING', afterState: expect.objectContaining({ acceptanceVersion: 'v1' }) }),
      }));
    });
  });
});
