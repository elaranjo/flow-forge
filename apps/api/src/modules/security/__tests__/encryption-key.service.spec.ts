import { Test, TestingModule } from '@nestjs/testing';
import { EncryptionKeyService } from '../encryption-key.service';
import { EncryptionService } from '../encryption.service';
import { PrismaService } from '../../../prisma/prisma.service';
import * as crypto from 'crypto';

describe('EncryptionKeyService', () => {
  let service: EncryptionKeyService;
  let encryptionService: EncryptionService;
  let prismaService: PrismaService;

  const mockPrismaService: {
    encryptionKey: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      count: jest.Mock;
    };
    sSOProvider: {
      findMany: jest.Mock;
      update: jest.Mock;
    };
    $transaction: jest.Mock;
    $queryRaw?: jest.Mock;
    $executeRaw?: jest.Mock;
  } = {
    encryptionKey: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    sSOProvider: {
      findMany: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn((callback) => callback(mockPrismaService)),
  };

  beforeAll(() => {
    const testKey = crypto.randomBytes(32).toString('hex');
    process.env.ENCRYPTION_KEY = testKey;
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EncryptionKeyService,
        EncryptionService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<EncryptionKeyService>(EncryptionKeyService);
    encryptionService = module.get<EncryptionService>(EncryptionService);
    prismaService = module.get<PrismaService>(PrismaService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getActiveKey', () => {
    it('should return active encryption key', async () => {
      const mockKey = { version: 1, keyHash: 'hash123' };
      mockPrismaService.$queryRaw = jest.fn().mockResolvedValue([mockKey]);

      const result = await service.getActiveKey();

      expect(result).toEqual(mockKey);
    });

    it('should return null if no active key exists', async () => {
      mockPrismaService.$queryRaw = jest.fn().mockResolvedValue([]);

      const result = await service.getActiveKey();

      expect(result).toBeNull();
    });
  });

  describe('createKey', () => {
    it('should create new encryption key', async () => {
      mockPrismaService.$executeRaw = jest.fn().mockResolvedValue(1);

      await service.createKey(1);

      expect(mockPrismaService.$executeRaw).toHaveBeenCalled();
    });
  });

  describe('rotateKey', () => {
    it('should rotate encryption key successfully', async () => {
      const tenantId = 'tenant-123';
      mockPrismaService.$queryRaw = jest.fn().mockResolvedValue([{ version: 1, keyHash: 'hash1' }]);
      mockPrismaService.$executeRaw = jest.fn().mockResolvedValue(1);
      mockPrismaService.sSOProvider.findMany.mockResolvedValue([]);

      const result = await service.rotateKey(tenantId);

      expect(result).toEqual({
        success: true,
        message: expect.any(String),
      });
    });

    it('should handle errors during rotation', async () => {
      const tenantId = 'tenant-123';
      mockPrismaService.$queryRaw = jest.fn().mockRejectedValue(new Error('Database error'));

      const result = await service.rotateKey(tenantId);

      expect(result.success).toBe(false);
      expect(result.message).toContain('Key rotation failed');
    });
  });
});
