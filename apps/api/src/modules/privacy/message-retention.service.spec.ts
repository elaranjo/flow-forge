import { MessageRetentionService } from './message-retention.service';
import * as businessMetrics from '../../metrics/business-metrics';

function createHarness(options?: { policy?: boolean; held?: boolean; beforeCount?: number; deletedCount?: number; afterCount?: number }) {
  const transaction = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    privacyErasureSource: {
      findFirst: jest.fn().mockResolvedValue(options?.held ? { id: 'hold-1' } : null),
    },
    message: {
      count: jest.fn()
        .mockResolvedValueOnce(options?.beforeCount ?? 0)
        .mockResolvedValueOnce(options?.afterCount ?? 0),
      deleteMany: jest.fn().mockResolvedValue({ count: options?.deletedCount ?? 0 }),
    },
    auditLog: { create: jest.fn().mockResolvedValue({}) },
  };
  const prisma = {
    tenant: { findMany: jest.fn().mockResolvedValue([{ id: 'tenant-1' }]) },
    $transaction: jest.fn((callback: (tx: typeof transaction) => unknown) => callback(transaction)),
  };
  const config = {
    get: jest.fn((key: string) => {
      if (!options?.policy) return undefined;
      if (key === 'MESSAGE_RETENTION_DAYS') return '30';
      if (key === 'MESSAGE_RETENTION_POLICY_VERSION') return 'staging-synthetic-v1';
      if (key === 'MESSAGE_RETENTION_POLICY_APPROVAL_REFERENCE') return 'synthetic-policy-approval-1';
      return undefined;
    }),
  };
  return { service: new MessageRetentionService(prisma as never, config as never), prisma, transaction };
}

describe('MessageRetentionService', () => {
  it('does not query or delete without an approved, versioned retention policy', async () => {
    const { service, prisma } = createHarness();

    await expect(service.cleanupExpiredMessages(new Date('2026-10-22T00:00:00.000Z'))).resolves.toBe(0);

    expect(prisma.tenant.findMany).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('purges only expired messages in closed, attachment-free conversations and audits reconciled counts', async () => {
    const { service, transaction } = createHarness({ policy: true, beforeCount: 2, deletedCount: 2, afterCount: 0 });

    await expect(service.cleanupExpiredMessages(new Date('2026-10-22T00:00:00.000Z'))).resolves.toBe(2);

    expect(transaction.$queryRaw).toHaveBeenCalledTimes(1);
    expect(transaction.privacyErasureSource.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ sourceKey: 'Message', status: 'RETENTION_HOLD', request: { is: { tenantId: 'tenant-1' } } }),
    }));
    expect(transaction.message.deleteMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        tenantId: 'tenant-1',
        createdAt: { lt: new Date('2026-09-22T00:00:00.000Z') },
        attachments: { none: {} },
        conversation: { is: { tenantId: 'tenant-1', status: 'CLOSED', attachments: { none: {} } } },
      }),
    });
    expect(transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: 'PRIVACY_MESSAGE_RETENTION_PURGED',
        entityType: 'Message',
        metadata: expect.objectContaining({ beforeCount: 2, deletedCount: 2, afterCount: 0, policyVersion: 'staging-synthetic-v1' }),
      }),
    }));
  });

  it('preserves all messages for a tenant with a retention hold', async () => {
    const { service, transaction } = createHarness({ policy: true, held: true });

    await expect(service.cleanupExpiredMessages(new Date('2026-10-22T00:00:00.000Z'))).resolves.toBe(0);

    expect(transaction.message.count).not.toHaveBeenCalled();
    expect(transaction.message.deleteMany).not.toHaveBeenCalled();
    expect(transaction.auditLog.create).not.toHaveBeenCalled();
  });

  it('fails the transaction when before and after counts do not reconcile', async () => {
    const { service, transaction } = createHarness({ policy: true, beforeCount: 3, deletedCount: 2, afterCount: 0 });
    const retentionFailureSpy = jest.spyOn(businessMetrics, 'recordMessageRetentionFailure');

    await expect(service.cleanupExpiredMessages(new Date('2026-10-22T00:00:00.000Z'))).rejects.toThrow('Message retention count reconciliation failed');

    expect(transaction.auditLog.create).not.toHaveBeenCalled();
    expect(retentionFailureSpy).toHaveBeenCalledTimes(1);
    retentionFailureSpy.mockRestore();
  });
});
