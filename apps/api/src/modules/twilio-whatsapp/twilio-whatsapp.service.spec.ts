import { Test, TestingModule } from '@nestjs/testing';
import { TwilioWhatsAppService } from './twilio-whatsapp.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';

describe('TwilioWhatsAppService', () => {
  let service: TwilioWhatsAppService;
  let prisma: any;
  let configService: any;

  beforeEach(async () => {
    const mockPrisma = {
      twilioWhatsAppConnection: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const mockConfigService = {
      get: jest.fn().mockImplementation((key: string) => {
        if (key === 'TWILIO_ACCOUNT_SID') return 'AC_test_123';
        if (key === 'TWILIO_AUTH_TOKEN') return 'secret_token';
        return 'https://api.flowforge.com';
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TwilioWhatsAppService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<TwilioWhatsAppService>(TwilioWhatsAppService);
    prisma = module.get(PrismaService);
    configService = module.get(ConfigService);
  });

  describe('getConfig', () => {
    it('should return masked credentials and fallback to env when needed', async () => {
      prisma.twilioWhatsAppConnection.findUnique.mockResolvedValue({
        id: 'tw-1',
        tenantId: 'tenant-1',
        fromNumber: '+14155238886',
        accountSid: null,
        authToken: null,
      });

      const res = await service.getConfig('tenant-1');
      expect(res.fromNumber).toBe('+14155238886');
      expect(res.accountSid).toBe('AC_test_123');
      expect(res.authToken).toBe('********'); // never leaks real auth token
    });
  });

  describe('saveConfig', () => {
    it('should save Twilio credentials for tenant', async () => {
      prisma.twilioWhatsAppConnection.findUnique.mockResolvedValue(null);
      prisma.twilioWhatsAppConnection.create.mockResolvedValue({
        id: 'tw-1',
        tenantId: 'tenant-1',
        accountSid: 'AC_custom',
        fromNumber: '+1234567890',
      });

      const res = await service.saveConfig(
        'tenant-1',
        'AC_custom',
        'secret',
        '+1234567890',
      );

      expect(res.accountSid).toBe('AC_custom');
      expect(prisma.twilioWhatsAppConnection.create).toHaveBeenCalled();
    });
  });
});
