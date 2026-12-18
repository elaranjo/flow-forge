import { Test, TestingModule } from '@nestjs/testing';
import { WhatsAppService } from './whatsapp.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { TRPCError } from '@trpc/server';

describe('WhatsAppService', () => {
  let service: WhatsAppService;
  let prisma: any;
  let configService: any;

  beforeEach(async () => {
    const mockPrisma = {
      whatsAppConnection: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const mockConfigService = {
      get: jest.fn().mockReturnValue('https://api.flowforge.com'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WhatsAppService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<WhatsAppService>(WhatsAppService);
    prisma = module.get(PrismaService);
    configService = module.get(ConfigService);
  });

  describe('getConfig', () => {
    it('should return connection config for tenant', async () => {
      const mockConn = {
        id: 'wa-1',
        tenantId: 'tenant-1',
        phoneNumberId: 'phone-123',
        active: true,
      };
      prisma.whatsAppConnection.findUnique.mockResolvedValue(mockConn);

      const res = await service.getConfig('tenant-1');
      expect(res).toEqual(mockConn);
      expect(prisma.whatsAppConnection.findUnique).toHaveBeenCalledWith({
        where: { tenantId: 'tenant-1' },
      });
    });
  });

  describe('saveConfig', () => {
    it('should create new connection when none exists', async () => {
      prisma.whatsAppConnection.findUnique.mockResolvedValue(null);
      prisma.whatsAppConnection.create.mockResolvedValue({
        id: 'wa-1',
        tenantId: 'tenant-1',
        accessToken: 'token-123',
        phoneNumberId: 'phone-123',
        active: false,
      });

      const res = await service.saveConfig('tenant-1', 'token-123', 'phone-123');
      expect(res.phoneNumberId).toBe('phone-123');
      expect(prisma.whatsAppConnection.create).toHaveBeenCalled();
    });

    it('should update existing connection', async () => {
      prisma.whatsAppConnection.findUnique.mockResolvedValue({ id: 'wa-1', tenantId: 'tenant-1' });
      prisma.whatsAppConnection.update.mockResolvedValue({
        id: 'wa-1',
        tenantId: 'tenant-1',
        phoneNumberId: 'phone-updated',
      });

      const res = await service.saveConfig('tenant-1', 'token-updated', 'phone-updated');
      expect(res.phoneNumberId).toBe('phone-updated');
      expect(prisma.whatsAppConnection.update).toHaveBeenCalled();
    });
  });

  describe('activateWebhook', () => {
    it('should activate webhook and return webhookUrl', async () => {
      prisma.whatsAppConnection.findUnique.mockResolvedValue({
        id: 'wa-1',
        tenantId: 'tenant-1',
      });
      prisma.whatsAppConnection.update.mockResolvedValue({
        id: 'wa-1',
        active: true,
        webhookUrl: 'https://api.flowforge.com/webhooks/whatsapp/tenant-1',
      });

      const res = await service.activateWebhook('tenant-1');
      expect(res.success).toBe(true);
      expect(res.webhookUrl).toBe('https://api.flowforge.com/webhooks/whatsapp/tenant-1');
      expect(prisma.whatsAppConnection.update).toHaveBeenCalled();
    });

    it('should throw NOT_FOUND if config is missing', async () => {
      prisma.whatsAppConnection.findUnique.mockResolvedValue(null);

      await expect(service.activateWebhook('tenant-1')).rejects.toThrow(TRPCError);
    });
  });
});
