import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import * as businessMetrics from '../../metrics/business-metrics';
import { LogRetentionService } from './log-retention.service';

describe('LogRetentionService', () => {
  const transaction = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    privacyErasureSource: { findFirst: jest.fn().mockResolvedValue(null) },
    workflowExecutionLog: {
      count: jest.fn(),
      deleteMany: jest.fn(),
    },
    auditLog: { create: jest.fn().mockResolvedValue({}) },
  };
  const prisma = {
    tenant: { findMany: jest.fn() },
    $transaction: jest.fn((callback: (tx: typeof transaction) => unknown) => callback(transaction)),
  };
  const values = new Map<string, string | number>();
  const configService = { get: jest.fn((key: string) => values.get(key)) };
  let service: LogRetentionService;

  beforeEach(() => {
    jest.clearAllMocks();
    values.clear();
    prisma.tenant.findMany.mockResolvedValue([{ id: 'tenant-1' }]);
    transaction.workflowExecutionLog.count.mockReset()
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(0);
    transaction.workflowExecutionLog.deleteMany.mockReset().mockResolvedValue({ count: 2 });
    transaction.privacyErasureSource.findFirst.mockReset().mockResolvedValue(null);
    transaction.auditLog.create.mockReset().mockResolvedValue({});
    service = new LogRetentionService(
      prisma as unknown as PrismaService,
      configService as unknown as ConfigService,
    );
  });

  function enableApprovedPolicy(): void {
    values.set('LOG_RETENTION_DAYS', 90);
    values.set('WORKFLOW_LOG_RETENTION_POLICY_VERSION', 'workflow-log-v1');
    values.set('WORKFLOW_LOG_RETENTION_APPROVAL_REFERENCE', 'approval-123');
  }

  it('skips destructive cleanup when policy approval evidence is missing', async () => {
    await expect(service.cleanupOldLogs(new Date('2026-10-22T00:00:00.000Z'))).resolves.toBe(0);

    expect(prisma.tenant.findMany).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('purges only tenant-scoped expired logs and audits reconciled counts under the approved policy', async () => {
    enableApprovedPolicy();

    await expect(service.cleanupOldLogs(new Date('2026-10-22T00:00:00.000Z'))).resolves.toBe(2);

    expect(transaction.$queryRaw).toHaveBeenCalledTimes(1);
    expect(transaction.privacyErasureSource.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        sourceKey: 'WorkflowExecutionLog',
        status: 'RETENTION_HOLD',
        request: { is: { tenantId: 'tenant-1' } },
      }),
    }));
    expect(transaction.workflowExecutionLog.deleteMany).toHaveBeenCalledWith({
      where: {
        timestamp: { lt: new Date('2026-07-24T00:00:00.000Z') },
        execution: { is: { workflow: { is: { tenantId: 'tenant-1' } } } },
      },
    });
    expect(transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        tenantId: 'tenant-1',
        action: 'PRIVACY_WORKFLOW_LOG_RETENTION_PURGED',
        metadata: expect.objectContaining({
          policyVersion: 'workflow-log-v1',
          approvalReference: 'approval-123',
          beforeCount: 2,
          deletedCount: 2,
          afterCount: 0,
        }),
      }),
    }));
  });

  it('preserves every workflow log for a tenant with an active retention hold', async () => {
    enableApprovedPolicy();
    transaction.privacyErasureSource.findFirst.mockResolvedValue({ id: 'hold-1' });

    await expect(service.cleanupOldLogs(new Date('2026-10-22T00:00:00.000Z'))).resolves.toBe(0);

    expect(transaction.workflowExecutionLog.count).not.toHaveBeenCalled();
    expect(transaction.workflowExecutionLog.deleteMany).not.toHaveBeenCalled();
    expect(transaction.auditLog.create).not.toHaveBeenCalled();
  });

  it('reconciles concurrent duplicate runs without overlapping deletion', async () => {
    enableApprovedPolicy();
    let releaseTransaction: (() => void) | undefined;
    const originalTransaction = prisma.$transaction.getMockImplementation();
    prisma.$transaction.mockImplementationOnce(async (callback: (tx: typeof transaction) => unknown) => {
      await new Promise<void>((resolve) => { releaseTransaction = resolve; });
      return callback(transaction);
    });
    const first = service.cleanupOldLogs(new Date('2026-10-22T00:00:00.000Z'));
    const second = await service.cleanupOldLogs(new Date('2026-10-22T00:00:00.000Z'));
    expect(second).toBe(0);
    releaseTransaction?.();
    await expect(first).resolves.toBe(2);
    prisma.$transaction.mockImplementation(originalTransaction!);
  });

  it('rolls back and propagates count mismatches while incrementing the failure metric', async () => {
    enableApprovedPolicy();
    transaction.workflowExecutionLog.count.mockReset().mockResolvedValueOnce(3).mockResolvedValueOnce(0);
    transaction.workflowExecutionLog.deleteMany.mockResolvedValue({ count: 2 });
    const metricSpy = jest.spyOn(businessMetrics, 'recordWorkflowLogRetentionFailure');

    await expect(service.cleanupOldLogs(new Date('2026-10-22T00:00:00.000Z')))
      .rejects.toThrow('Workflow log retention count reconciliation failed');

    expect(transaction.auditLog.create).not.toHaveBeenCalled();
    expect(metricSpy).toHaveBeenCalledTimes(1);
    metricSpy.mockRestore();
  });
});
