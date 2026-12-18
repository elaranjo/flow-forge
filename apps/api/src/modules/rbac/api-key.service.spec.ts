import { Test, TestingModule } from '@nestjs/testing';
import { ApiKeyService } from './api-key.service';
import { PrismaService } from '../../prisma/prisma.service';
import * as crypto from 'crypto';

describe('ApiKeyService', () => {
  let service: ApiKeyService;
  let prisma: any;

  beforeEach(async () => {
    const mockPrisma = {
      apiKey: {
        create: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ApiKeyService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<ApiKeyService>(ApiKeyService);
    prisma = module.get(PrismaService);
  });

  describe('createApiKey', () => {
    it('should generate ff_live key, hash it, and store in database', async () => {
      prisma.apiKey.create.mockImplementation(({ data }: any) => {
        return Promise.resolve({
          id: 'key-1',
          ...data,
          user: { id: data.userId, name: 'Admin', email: 'admin@flowforge.com' },
        });
      });

      const result = await service.createApiKey({
        name: 'Zapier Integration',
        tenantId: 'tenant-1',
        userId: 'user-1',
        scopes: ['READ', 'WRITE'],
      });

      expect(result.plainKey).toMatch(/^ff_live_/);
      expect(result.apiKey.keyHash).toBeUndefined(); // ensure hash is redacted from response
      expect(result.apiKey.keyPrefix).toMatch(/^ff_live_/);
      expect(prisma.apiKey.create).toHaveBeenCalled();
    });
  });

  describe('validateApiKey', () => {
    it('should validate active non-expired API key', async () => {
      const plainKey = 'ff_live_testvalidkey1234567890';
      const hash = crypto.createHash('sha256').update(plainKey).digest('hex');

      prisma.apiKey.findUnique.mockResolvedValue({
        id: 'key-1',
        name: 'Test Key',
        tenantId: 'tenant-1',
        userId: 'user-1',
        keyHash: hash,
        scopes: ['READ'],
        ipWhitelist: [],
        isActive: true,
        expiresAt: new Date(Date.now() + 100000),
      });
      prisma.apiKey.update.mockResolvedValue({});

      const res = await service.validateApiKey(plainKey);
      expect(res.isValid).toBe(true);
      expect(res.apiKey?.id).toBe('key-1');
      expect(prisma.apiKey.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'key-1' },
          data: expect.objectContaining({ lastUsedAt: expect.any(Date) }),
        }),
      );
    });

    it('should reject inactive API key', async () => {
      prisma.apiKey.findUnique.mockResolvedValue({
        id: 'key-1',
        isActive: false,
        scopes: ['READ'],
        ipWhitelist: [],
      });

      const res = await service.validateApiKey('ff_live_inactivekey');
      expect(res.isValid).toBe(false);
      expect(res.error).toBe('API key is inactive');
    });

    it('should reject expired API key', async () => {
      prisma.apiKey.findUnique.mockResolvedValue({
        id: 'key-1',
        isActive: true,
        expiresAt: new Date(Date.now() - 100000), // in the past
        scopes: ['READ'],
        ipWhitelist: [],
      });

      const res = await service.validateApiKey('ff_live_expiredkey');
      expect(res.isValid).toBe(false);
      expect(res.error).toBe('API key has expired');
    });
  });
});
