import type { IncomingMessage } from 'http';
import type { PrismaClient } from '@prisma/client';
import { createAuditLogsRouter } from './audit-logs.router';
import type { AuditLogRetentionService } from './audit-log-retention.service';
import type { AuditLogsService } from './audit-logs.service';
import type { AuditLogSIEMService } from './audit-log-siem.service';
import type { AuditLogComplianceService } from './audit-log-compliance.service';
import type { Context } from '../../trpc/trpc';

describe('audit log retention policy authorization', () => {
  const retentionServiceMock = {
    updatePolicy: jest.fn().mockResolvedValue({ id: 'policy-1' }),
    approvePolicy: jest.fn().mockResolvedValue({ id: 'policy-1' }),
  };
  const router = createAuditLogsRouter(
    {} as AuditLogsService,
    retentionServiceMock as unknown as AuditLogRetentionService,
    {} as AuditLogSIEMService,
    {} as AuditLogComplianceService,
  );

  function context(role: string): Context {
    return {
      user: { id: 'actor-1', role, emailVerificationRequired: false },
      tenant: { id: 'tenant-1', plan: 'PRO' },
      prisma: {} as PrismaClient,
      req: {} as IncomingMessage,
      domain: null,
    };
  }

  beforeEach(() => jest.clearAllMocks());

  it('does not let tenant administrators edit the destructive retention policy', async () => {
    const caller = router.createCaller(context('ADMIN'));

    await expect(caller.updateRetentionPolicy({
      tenantId: 'cltenant00000000000000001',
      defaultRetentionDays: 120,
    })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(retentionServiceMock.updatePolicy).not.toHaveBeenCalled();
  });

  it('requires ROOT and records the actor when a policy draft is edited', async () => {
    const caller = router.createCaller(context('ROOT'));

    await caller.updateRetentionPolicy({
      tenantId: 'cltenant00000000000000001',
      defaultRetentionDays: 120,
    });

    expect(retentionServiceMock.updatePolicy).toHaveBeenCalledWith(
      'cltenant00000000000000001',
      'actor-1',
      { defaultRetentionDays: 120 },
    );
  });

  it('requires ROOT and persists an explicit policy approval reference', async () => {
    const caller = router.createCaller(context('ROOT'));

    await caller.approveRetentionPolicy({
      tenantId: 'cltenant00000000000000001',
      policyVersion: 'retention-v1',
      approvalReference: 'approval-123',
    });

    expect(retentionServiceMock.approvePolicy).toHaveBeenCalledWith(
      'cltenant00000000000000001',
      'actor-1',
      'retention-v1',
      'approval-123',
    );
  });
});
