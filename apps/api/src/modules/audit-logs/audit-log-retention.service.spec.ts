import { AuditLogRetentionService } from './audit-log-retention.service';
import { PrismaService } from '../../prisma/prisma.service';
import * as businessMetrics from '../../metrics/business-metrics';

describe('AuditLogRetentionService', () => {
  const policy = {
    id: 'policy-1',
    tenantId: 'tenant-1',
    defaultRetentionDays: 90,
    gdprRetentionDays: 365,
    soc2RetentionDays: 2555,
    autoDeleteEnabled: false,
    policyVersion: null,
    approvalReference: null,
    approvedBy: null,
    approvedAt: null,
  };

  let prisma: {
    auditLog: { create: jest.Mock; count: jest.Mock; deleteMany: jest.Mock };
    auditLogRetentionPolicy: { create: jest.Mock; findMany: jest.Mock; findUnique: jest.Mock; upsert: jest.Mock; update: jest.Mock };
    $transaction: jest.Mock;
    $queryRaw: jest.Mock;
    privacyErasureSource: { findFirst: jest.Mock };
  };
  let service: AuditLogRetentionService;

  beforeEach(() => {
    prisma = {
      auditLog: {
        create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
        count: jest.fn().mockResolvedValue(0),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      auditLogRetentionPolicy: {
        create: jest.fn().mockResolvedValue(policy),
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue(policy),
        update: jest.fn().mockResolvedValue({ ...policy, autoDeleteEnabled: true }),
      },
      $queryRaw: jest.fn().mockResolvedValue([]),
      privacyErasureSource: { findFirst: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn((callback: (tx: typeof prisma) => unknown) => callback(prisma)),
    };
    service = new AuditLogRetentionService(prisma as unknown as PrismaService);
  });

  it('creates an inert draft and does not invent an expiry date without approved policy metadata', async () => {
    await expect(service.calculateExpirationDate('tenant-1', false, false)).resolves.toBeNull();
    expect(prisma.auditLogRetentionPolicy.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ tenantId: 'tenant-1', autoDeleteEnabled: false }),
    });
  });

  it('calculates expiry only for a policy with complete approval evidence', async () => {
    prisma.auditLogRetentionPolicy.findUnique.mockResolvedValue({
      ...policy,
      autoDeleteEnabled: true,
      policyVersion: 'retention-v1',
      approvalReference: 'approval-123',
      approvedBy: 'root-1',
      approvedAt: new Date('2026-10-22T12:00:00.000Z'),
    });

    const expiresAt = await service.calculateExpirationDate('tenant-1', true, false);

    expect(expiresAt).toBeInstanceOf(Date);
    expect(expiresAt?.getTime()).toBeGreaterThan(Date.now() + 364 * 24 * 60 * 60 * 1000);
  });

  it('audits policy edits and invalidates prior approval before changing retention values', async () => {
    await service.updatePolicy('tenant-1', 'root-1', { defaultRetentionDays: 120 });

    expect(prisma.auditLogRetentionPolicy.upsert).toHaveBeenCalledWith(expect.objectContaining({
      update: expect.objectContaining({
        defaultRetentionDays: 120,
        autoDeleteEnabled: false,
        policyVersion: null,
        approvalReference: null,
        approvedBy: null,
        approvedAt: null,
      }),
    }));
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        tenantId: 'tenant-1',
        userId: 'root-1',
        action: 'RETENTION_POLICY_DRAFT_UPDATED',
      }),
    }));
  });

  it('records approval evidence and audit in the same transaction', async () => {
    prisma.auditLogRetentionPolicy.findUnique.mockResolvedValue(policy);

    await service.approvePolicy('tenant-1', 'root-1', 'retention-v1', 'approval-123');

    expect(prisma.auditLogRetentionPolicy.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId: 'tenant-1' },
      data: expect.objectContaining({
        autoDeleteEnabled: true,
        policyVersion: 'retention-v1',
        approvalReference: 'approval-123',
        approvedBy: 'root-1',
        approvedAt: expect.any(Date),
      }),
    }));
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'RETENTION_POLICY_APPROVED', userId: 'root-1' }),
    }));
  });

  it('only selects fully approved policies for scheduled deletion', async () => {
    await service.cleanupExpiredLogs();

    expect(prisma.auditLogRetentionPolicy.findMany).toHaveBeenCalledWith({
      where: {
        autoDeleteEnabled: true,
        policyVersion: { not: null },
        approvalReference: { not: null },
        approvedBy: { not: null },
        approvedAt: { not: null },
      },
    });
    expect(prisma.auditLog.deleteMany).not.toHaveBeenCalled();
  });

  it('expires logs using approved class-specific periods instead of stale expiresAt values', async () => {
    prisma.auditLogRetentionPolicy.findMany.mockResolvedValue([{
      ...policy,
      autoDeleteEnabled: true,
      policyVersion: 'retention-v1',
      approvalReference: 'approval-123',
      approvedBy: 'root-1',
      approvedAt: new Date(),
    }]);
    prisma.auditLog.count.mockResolvedValueOnce(4).mockResolvedValueOnce(0);
    prisma.auditLog.deleteMany.mockResolvedValue({ count: 4 });

    const startedAt = Date.now();
    await service.cleanupExpiredLogs();

    const deleteCall = prisma.auditLog.deleteMany.mock.calls[0]?.[0];
    expect(deleteCall.where.tenantId).toBe('tenant-1');
    expect(deleteCall.where.OR).toHaveLength(4);
    expect(deleteCall.where.OR).toEqual(expect.arrayContaining([
      expect.objectContaining({ gdprRelevant: false, soc2Relevant: false, timestamp: { lte: expect.any(Date) } }),
      expect.objectContaining({ gdprRelevant: true, soc2Relevant: true, timestamp: { lte: expect.any(Date) } }),
    ]));
    const defaultCutoff = deleteCall.where.OR.find(
      (condition: { gdprRelevant: boolean; soc2Relevant: boolean }) => !condition.gdprRelevant && !condition.soc2Relevant,
    ).timestamp.lte.getTime();
    const complianceCutoff = deleteCall.where.OR.find(
      (condition: { gdprRelevant: boolean; soc2Relevant: boolean }) => condition.gdprRelevant && condition.soc2Relevant,
    ).timestamp.lte.getTime();
    expect(startedAt - defaultCutoff).toBeGreaterThan(89 * 24 * 60 * 60 * 1000);
    expect(startedAt - defaultCutoff).toBeLessThan(91 * 24 * 60 * 60 * 1000);
    expect(startedAt - complianceCutoff).toBeGreaterThan(2554 * 24 * 60 * 60 * 1000);
    expect(startedAt - complianceCutoff).toBeLessThan(2556 * 24 * 60 * 60 * 1000);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(prisma.privacyErasureSource.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        sourceKey: 'AuditLog', status: 'RETENTION_HOLD', request: { is: { tenantId: 'tenant-1' } },
      }),
    }));
    expect(prisma.auditLog.create).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: 'PRIVACY_AUDIT_LOG_RETENTION_PURGED',
        metadata: expect.objectContaining({ beforeCount: 4, deletedCount: 4, afterCount: 0 }),
      }),
    }));
  });

  it('preserves all audit logs for a tenant with an active retention hold', async () => {
    prisma.auditLogRetentionPolicy.findMany.mockResolvedValue([{
      ...policy,
      autoDeleteEnabled: true,
      policyVersion: 'retention-v1',
      approvalReference: 'approval-123',
      approvedBy: 'root-1',
      approvedAt: new Date(),
    }]);
    prisma.privacyErasureSource.findFirst.mockResolvedValue({ id: 'hold-1' });

    await service.cleanupExpiredLogs();

    expect(prisma.auditLog.count).not.toHaveBeenCalled();
    expect(prisma.auditLog.deleteMany).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('propagates count reconciliation failures and increments the failure metric', async () => {
    prisma.auditLogRetentionPolicy.findMany.mockResolvedValue([{
      ...policy,
      autoDeleteEnabled: true,
      policyVersion: 'retention-v1',
      approvalReference: 'approval-123',
      approvedBy: 'root-1',
      approvedAt: new Date(),
    }]);
    prisma.auditLog.count.mockResolvedValueOnce(3).mockResolvedValueOnce(0);
    prisma.auditLog.deleteMany.mockResolvedValue({ count: 2 });
    const metricSpy = jest.spyOn(businessMetrics, 'recordAuditLogRetentionFailure');

    await expect(service.cleanupExpiredLogs()).rejects.toThrow('Audit log retention count reconciliation failed');

    expect(metricSpy).toHaveBeenCalledTimes(1);
    metricSpy.mockRestore();
  });
});
