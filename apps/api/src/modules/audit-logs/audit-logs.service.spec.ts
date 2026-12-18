import { Test, TestingModule } from '@nestjs/testing';
import { AuditLogsService, AuditLogEntry, AuditLogFilter } from './audit-logs.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogRetentionService } from './audit-log-retention.service';

describe('AuditLogsService', () => {
  let service: AuditLogsService;
  let prisma: any;
  let retentionService: jest.Mocked<AuditLogRetentionService>;

  beforeEach(async () => {
    const mockPrisma = {
      $executeRaw: jest.fn(),
      $queryRaw: jest.fn(),
    };

    const mockRetentionService = {
      calculateExpirationDate: jest.fn().mockResolvedValue(new Date('2027-01-01')),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuditLogsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditLogRetentionService, useValue: mockRetentionService },
      ],
    }).compile();

    service = module.get<AuditLogsService>(AuditLogsService);
    prisma = module.get(PrismaService);
    retentionService = module.get(AuditLogRetentionService);
  });

  describe('log', () => {
    it('should calculate retention expiration and insert log record', async () => {
      prisma.$executeRaw.mockResolvedValue(1);

      const entry: AuditLogEntry = {
        tenantId: 'tenant-1',
        userId: 'user-1',
        action: 'USER_LOGIN',
        entityType: 'USER',
        entityId: 'user-1',
        severity: 'INFO',
        metadata: { ip: '127.0.0.1' },
      };

      await service.log(entry);

      expect(retentionService.calculateExpirationDate).toHaveBeenCalledWith('tenant-1', false, false);
      expect(prisma.$executeRaw).toHaveBeenCalled();
    });

    it('should gracefully catch and log error if insertion fails', async () => {
      prisma.$executeRaw.mockRejectedValue(new Error('DB disconnect'));

      // Should not throw, should handle internally
      await expect(
        service.log({
          tenantId: 'tenant-1',
          action: 'FAIL_ACTION',
          entityType: 'TEST',
        }),
      ).resolves.not.toThrow();
    });
  });

  describe('query', () => {
    it('should query logs and total count with filters', async () => {
      const mockLogs = [
        {
          id: 'log-1',
          tenantId: 'tenant-1',
          action: 'CREATE_LEAD',
          entityType: 'LEAD',
          timestamp: new Date('2026-03-01'),
        },
      ];

      prisma.$queryRaw.mockImplementation((strings: any) => {
        const queryStr = Array.isArray(strings) ? strings.join('') : String(strings);
        if (queryStr.includes('COUNT(*)')) {
          return Promise.resolve([{ count: 1n }]);
        }
        if (queryStr.includes('SELECT * FROM')) {
          return Promise.resolve(mockLogs);
        }
        return Promise.resolve([]);
      });

      const filter: AuditLogFilter = {
        tenantId: 'tenant-1',
        action: 'CREATE_LEAD',
        limit: 10,
        offset: 0,
      };

      const result = await service.query(filter);

      expect(result.logs).toEqual(mockLogs);
      expect(result.total).toBe(1);
      expect(result.limit).toBe(10);
      expect(result.offset).toBe(0);
    });
  });

  describe('exportToCSV', () => {
    it('should format logs as valid CSV', async () => {
      const mockLogs = [
        {
          id: 'log-1',
          tenantId: 'tenant-1',
          userId: 'user-1',
          action: 'UPDATE_DEAL',
          entityType: 'DEAL',
          entityId: 'deal-100',
          ipAddress: '192.168.1.1',
          timestamp: new Date('2026-05-01T12:00:00Z'),
        },
      ];

      prisma.$queryRaw.mockImplementation((strings: any) => {
        const queryStr = Array.isArray(strings) ? strings.join('') : String(strings);
        if (queryStr.includes('COUNT(*)')) {
          return Promise.resolve([{ count: 1n }]);
        }
        if (queryStr.includes('SELECT * FROM')) {
          return Promise.resolve(mockLogs);
        }
        return Promise.resolve([]);
      });

      const csv = await service.exportToCSV({ tenantId: 'tenant-1' });

      expect(csv).toContain('Timestamp,User,Action,Entity Type,Entity ID,IP Address');
      expect(csv).toContain('"user-1","UPDATE_DEAL","DEAL","deal-100","192.168.1.1"');
    });
  });
});
