import { ConflictException, ForbiddenException } from '@nestjs/common';
import { PrivacyRequestScope } from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrivacyErasureService } from './privacy-erasure.service';

function createMocks() {
  const transaction = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    privacyErasureRequest: {
      create: jest.fn().mockResolvedValue({ id: 'erase-1', protocol: 'FF-ERASE-A1B2C3', status: 'AWAITING_APPROVAL', sources: [] }),
      findFirst: jest.fn().mockResolvedValue({ id: 'erase-1', requesterUserId: 'requester-1', status: 'AWAITING_APPROVAL', retentionPolicyVersion: 'staging-test-policy-v1', retentionPolicyApprovalReference: 'staging-synthetic-policy-approval-2026-10-22' }),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUnique: jest.fn().mockResolvedValue({ id: 'erase-1', status: 'APPROVED', sources: [] }),
    },
    privacyErasureSource: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findFirst: jest.fn().mockResolvedValue({ sourceKey: 'User', status: 'RETENTION_HOLD' }),
    },
    tenantProviderActivation: { findMany: jest.fn().mockResolvedValue([]), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    providerActivationAudit: { create: jest.fn().mockResolvedValue({}) },
    salesSequence: { findMany: jest.fn().mockResolvedValue([]), updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    salesSequenceExecution: {
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    workflow: { findMany: jest.fn().mockResolvedValue([]), updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    workflowExecution: { findMany: jest.fn().mockResolvedValue([]) },
    temporalCommand: { upsert: jest.fn().mockResolvedValue({ id: 'cancel-command-1' }) },
    auditLog: { create: jest.fn().mockResolvedValue({}) },
  };
  const prisma = {
    user: { findFirst: jest.fn().mockResolvedValue({ id: 'requester-1', tenantId: 'tenant-1', role: 'ADMIN', emailVerified: new Date() }) },
    privacyErasureRequest: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUnique: jest.fn().mockResolvedValue({ id: 'erase-1', status: 'APPROVED', sources: [] }),
    },
    privacyErasureSource: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    $transaction: jest.fn((callback: (tx: typeof transaction) => unknown) => callback(transaction)),
  };
  return { prisma, transaction };
}

function configForPolicy(enabled = true) {
  return {
    get: (key: string) => {
      if (!enabled) return undefined;
      if (key === 'PRIVACY_RETENTION_POLICY_VERSION') return 'staging-test-policy-v1';
      if (key === 'PRIVACY_RETENTION_POLICY_APPROVAL_REFERENCE') return 'staging-synthetic-policy-approval-2026-10-22';
      return undefined;
    },
  };
}

describe('PrivacyErasureService', () => {
  it('creates an authenticated tenant-scoped impact preview and records an idempotency key', async () => {
    const { prisma, transaction } = createMocks();
    const service = new PrivacyErasureService(prisma as any, configForPolicy(false) as any);

    await service.createRequest({ id: 'requester-1', tenantId: 'tenant-1', role: 'ADMIN' }, PrivacyRequestScope.TENANT, 'request-2026-01');

    expect(transaction.privacyErasureRequest.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        tenantId: 'tenant-1', requesterUserId: 'requester-1', subjectUserId: null,
        idempotencyKey: 'request-2026-01', status: 'AWAITING_APPROVAL',
        impactPreview: expect.objectContaining({ destructiveExecutionStarted: false, requiresPolicyReview: true }),
      }),
    }));
    expect(transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'privacy.erasure.requested', tenantId: 'tenant-1', gdprRelevant: true }),
    }));
  });

  it('returns the same request on idempotent replay without recounting source records', async () => {
    const { prisma } = createMocks();
    const replay = { id: 'erase-1', protocol: 'FF-ERASE-A1B2C3', sources: [] };
    prisma.privacyErasureRequest.findFirst.mockResolvedValue(replay);
    const service = new PrivacyErasureService(prisma as any, { get: () => undefined } as any);

    const result = await service.createRequest({ id: 'requester-1', tenantId: 'tenant-1', role: 'ADMIN' }, PrivacyRequestScope.TENANT, 'same-key');

    expect(result).toBe(replay);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('lets a verified tenant admin see own and pending tenant protocols with explicit response fields', async () => {
    const { prisma } = createMocks();
    prisma.user.findFirst.mockResolvedValue({ id: 'admin-1', tenantId: 'tenant-1', role: 'ADMIN', emailVerified: new Date() });
    const service = new PrivacyErasureService(prisma as any, configForPolicy() as any);

    await service.listOwnRequests({ id: 'admin-1', tenantId: 'tenant-1', role: 'ADMIN' });

    expect(prisma.privacyErasureRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId: 'tenant-1', OR: [{ requesterUserId: 'admin-1' }, { status: 'AWAITING_APPROVAL' }] },
      select: expect.objectContaining({ protocol: true, requesterUserId: true, sources: expect.any(Object) }),
    }));
  });

  it('requires an independent verified admin and an explicitly configured policy before approval', async () => {
    const { prisma, transaction } = createMocks();
    transaction.privacyErasureRequest.findFirst.mockResolvedValue({ id: 'erase-1', requesterUserId: 'requester-1', status: 'AWAITING_APPROVAL', retentionPolicyVersion: 'staging-test-policy-v1' });
    const service = new PrivacyErasureService(prisma as any, configForPolicy() as any);

    await expect(service.approve({ id: 'requester-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3'))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction.privacyErasureRequest.updateMany).not.toHaveBeenCalled();
  });

  it('does not approve while any source still needs classification', async () => {
    const { prisma, transaction } = createMocks();
    transaction.privacyErasureRequest.findFirst.mockResolvedValue({ id: 'erase-1', requesterUserId: 'other-user', status: 'AWAITING_APPROVAL', retentionPolicyVersion: 'staging-test-policy-v1', retentionPolicyApprovalReference: 'staging-synthetic-policy-approval-2026-10-22' });
    transaction.privacyErasureSource.count.mockResolvedValue(2);
    const service = new PrivacyErasureService(prisma as any, configForPolicy() as any);

    await expect(service.approve({ id: 'reviewer-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3'))
      .rejects.toThrow('2 fontes sem classificação');
    expect(transaction.privacyErasureRequest.updateMany).not.toHaveBeenCalled();
  });

  it('suspends tenant providers and queues idempotent cancellations before approving erasure', async () => {
    const { prisma, transaction } = createMocks();
    transaction.privacyErasureRequest.findFirst.mockResolvedValue({
      id: 'erase-1', tenantId: 'tenant-1', requesterUserId: 'original-requester-1', subjectUserId: null,
      scope: 'TENANT', status: 'AWAITING_APPROVAL',
      retentionPolicyVersion: 'staging-test-policy-v1', retentionPolicyApprovalReference: 'staging-synthetic-policy-approval-2026-10-22',
    });
    prisma.privacyErasureRequest.findFirst.mockResolvedValue({
      id: 'erase-1', tenantId: 'tenant-1', requesterUserId: 'original-requester-1', subjectUserId: null,
      scope: 'TENANT', status: 'APPROVED', retentionPolicyVersion: 'staging-test-policy-v1',
      retentionPolicyApprovalReference: 'staging-synthetic-policy-approval-2026-10-22',
      sources: [{ id: 'source-1', sourceKey: 'EmailRecipientSuppression', status: 'PENDING', action: 'DELETE' }],
    });
    const suppressionDelete = jest.fn().mockResolvedValue({ count: 2 });
    Object.assign(transaction, { emailRecipientSuppression: { deleteMany: suppressionDelete } });
    transaction.tenantProviderActivation.findMany.mockResolvedValue([{
      id: 'activation-1', provider: 'GMAIL', syncEnabled: true, sendEnabled: true, sequencesEnabled: true,
    }]);
    transaction.salesSequence.findMany.mockResolvedValue([{ id: 'sequence-1' }]);
    transaction.salesSequenceExecution.findMany.mockResolvedValue([
      { id: 'run-1', temporalWorkflowId: 'sales-sequence-run-1', status: 'RUNNING' },
      { id: 'run-2', temporalWorkflowId: null, status: 'QUEUED' },
    ]);
    transaction.workflow.findMany.mockResolvedValue([{ id: 'workflow-1' }]);
    transaction.workflowExecution.findMany.mockResolvedValue([{ id: 'exec-1', workflowId: 'workflow-1', status: 'RUNNING' }]);
    const service = new PrivacyErasureService(prisma as any, configForPolicy() as any);

    await service.approve({ id: 'reviewer-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3');

    expect(transaction.tenantProviderActivation.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'activation-1', tenantId: 'tenant-1' },
      data: { syncEnabled: false, sendEnabled: false, sequencesEnabled: false },
    }));
    expect(transaction.providerActivationAudit.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ provider: 'GMAIL', afterState: expect.objectContaining({ reason: 'PRIVACY_ERASURE' }) }),
    }));
    expect(transaction.salesSequence.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'PAUSED' } }));
    expect(transaction.salesSequenceExecution.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'run-2', tenantId: 'tenant-1', status: 'QUEUED', temporalWorkflowId: null },
      data: expect.objectContaining({ status: 'CANCELLED', stopReason: 'PRIVACY_ERASURE' }),
    }));
    expect(transaction.workflow.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'INACTIVE' } }));
    expect(transaction.temporalCommand.upsert).toHaveBeenCalledTimes(2);
    expect(suppressionDelete).toHaveBeenCalledWith({ where: { tenantId: 'tenant-1' } });
  });

  it('deletes an approved source only inside its proven tenant scope and records completion', async () => {
    const { prisma, transaction } = createMocks();
    prisma.privacyErasureRequest.findFirst.mockResolvedValue({
      id: 'erase-1', tenantId: 'tenant-1', requesterUserId: 'requester-1', subjectUserId: null,
      scope: 'TENANT', status: 'APPROVED', retentionPolicyVersion: 'staging-test-policy-v1',
      retentionPolicyApprovalReference: 'staging-synthetic-policy-approval-2026-10-22',
      sources: [{ id: 'source-1', sourceKey: 'EmailRecipientSuppression', status: 'PENDING', action: 'DELETE' }],
    });
    transaction.privacyErasureSource.findMany.mockResolvedValue([{ status: 'COMPLETED' }]);
    Object.assign(transaction, { emailRecipientSuppression: { deleteMany: jest.fn().mockResolvedValue({ count: 3 }) } });
    const service = new PrivacyErasureService(prisma as any, configForPolicy() as any);

    await service.processApproved({ id: 'reviewer-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3');

    expect((transaction as any).emailRecipientSuppression.deleteMany).toHaveBeenCalledWith({ where: { tenantId: 'tenant-1' } });
    expect(transaction.privacyErasureSource.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'source-1', requestId: 'erase-1', status: 'PROCESSING' },
      data: expect.objectContaining({ status: 'COMPLETED', affectedCount: 3 }),
    }));
  });

  it.each(['Attachment', 'ChatAttachment'])('keeps %s pending when only database metadata deletion is available', async (sourceKey) => {
    const { prisma, transaction } = createMocks();
    prisma.privacyErasureRequest.findFirst.mockResolvedValue({
      id: 'erase-1', tenantId: 'tenant-1', requesterUserId: 'requester-1', subjectUserId: null,
      scope: 'TENANT', status: 'APPROVED', retentionPolicyVersion: 'staging-test-policy-v1',
      retentionPolicyApprovalReference: 'staging-synthetic-policy-approval-2026-10-22',
      sources: [{ id: 'source-media', sourceKey, status: 'PENDING', action: 'DELETE' }],
    });
    transaction.privacyErasureSource.findMany.mockResolvedValue([{ status: 'FAILED' }]);
    const deleteMany = jest.fn().mockResolvedValue({ count: 1 });
    Object.assign(transaction, {
      attachment: { deleteMany },
      chatAttachment: { deleteMany },
    });
    const service = new PrivacyErasureService(prisma as any, configForPolicy() as any);

    await service.processApproved({ id: 'reviewer-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3');

    expect(deleteMany).not.toHaveBeenCalled();
    expect(prisma.privacyErasureSource.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'source-media', status: { in: ['PENDING', 'FAILED'] } }),
      data: { status: 'FAILED', reasonCode: 'EXTERNAL_OBJECT_DELETION_UNVERIFIED', completedAt: null },
    }));
    expect(transaction.privacyErasureRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: { status: 'PARTIAL', completedAt: null },
    }));
  });

  it('anonymizes a mapped contact with an explicit field allowlist and preserves tenant scope', async () => {
    const { prisma, transaction } = createMocks();
    prisma.privacyErasureRequest.findFirst.mockResolvedValue({
      id: 'erase-1', tenantId: 'tenant-1', requesterUserId: 'requester-1', subjectUserId: null,
      scope: 'TENANT', status: 'APPROVED', retentionPolicyVersion: 'staging-test-policy-v1',
      retentionPolicyApprovalReference: 'staging-synthetic-policy-approval-2026-10-22',
      sources: [{ id: 'source-contact', sourceKey: 'Contact', status: 'PENDING', action: 'ANONYMIZE' }],
    });
    transaction.privacyErasureSource.findMany.mockResolvedValue([{ status: 'COMPLETED' }]);
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    Object.assign(transaction, { contact: { findMany: jest.fn().mockResolvedValue([{ id: 'contact-1' }]), updateMany } });
    const service = new PrivacyErasureService(prisma as any, configForPolicy() as any);

    await service.processApproved({ id: 'reviewer-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3');

    expect(updateMany).toHaveBeenCalledWith({
      where: { AND: [{ tenantId: 'tenant-1' }, { id: 'contact-1' }] },
      data: { name: 'Contato removido', email: null, phone: null, position: null },
    });
  });

  it('replaces external mail identifiers with a deterministic non-routable pseudonym', async () => {
    const { prisma, transaction } = createMocks();
    const request = {
      id: 'erase-1', tenantId: 'tenant-1', requesterUserId: 'requester-1', subjectUserId: null,
      scope: 'TENANT', status: 'APPROVED', retentionPolicyVersion: 'staging-test-policy-v1',
      retentionPolicyApprovalReference: 'staging-synthetic-policy-approval-2026-10-22',
      sources: [{ id: 'source-thread', sourceKey: 'EmailThread', status: 'PENDING', action: 'ANONYMIZE' }],
    };
    prisma.privacyErasureRequest.findFirst.mockResolvedValueOnce(request).mockResolvedValueOnce({
      ...request, status: 'PARTIAL', sources: [{ ...request.sources[0], status: 'COMPLETED' }],
    });
    transaction.privacyErasureSource.findMany.mockResolvedValue([{ status: 'COMPLETED' }]);
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    Object.assign(transaction, { emailThread: { findMany: jest.fn().mockResolvedValue([{ id: 'thread-1' }]), updateMany } });
    const service = new PrivacyErasureService(prisma as any, configForPolicy() as any);
    const digest = createHash('sha256').update('flowforge-erasure:tenant-1:EmailThread:thread-1').digest('hex').slice(0, 24);

    await service.processApproved({ id: 'reviewer-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3');
    await service.processApproved({ id: 'reviewer-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3');

    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ externalThreadId: `removed+${digest}@privacy.invalid`, subject: null }),
    }));
    expect(updateMany).toHaveBeenCalledTimes(1);
  });

  it('keeps User anonymization pending until linked credentials and sessions have a handler', async () => {
    const { prisma, transaction } = createMocks();
    prisma.privacyErasureRequest.findFirst.mockResolvedValue({
      id: 'erase-1', tenantId: 'tenant-1', requesterUserId: 'requester-1', subjectUserId: 'subject-1',
      scope: 'SELF', status: 'APPROVED', retentionPolicyVersion: 'staging-test-policy-v1',
      retentionPolicyApprovalReference: 'staging-synthetic-policy-approval-2026-10-22',
      sources: [{ id: 'source-user', sourceKey: 'User', status: 'PENDING', action: 'ANONYMIZE' }],
    });
    transaction.privacyErasureSource.findMany.mockResolvedValue([{ status: 'FAILED' }]);
    const userUpdate = jest.fn();
    Object.assign(transaction, { user: { updateMany: userUpdate } });
    const service = new PrivacyErasureService(prisma as any, configForPolicy() as any);

    await service.processApproved({ id: 'reviewer-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3');

    expect(userUpdate).not.toHaveBeenCalled();
    expect(prisma.privacyErasureSource.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: { status: 'FAILED', reasonCode: 'ANONYMIZATION_HANDLER_REQUIRED', completedAt: null },
    }));
  });

  it('does not delete a parent source while dependent tenant records remain', async () => {
    const { prisma, transaction } = createMocks();
    prisma.privacyErasureRequest.findFirst.mockResolvedValue({
      id: 'erase-1', tenantId: 'tenant-1', requesterUserId: 'requester-1', subjectUserId: null,
      scope: 'TENANT', status: 'APPROVED', retentionPolicyVersion: 'staging-test-policy-v1',
      retentionPolicyApprovalReference: 'staging-synthetic-policy-approval-2026-10-22',
      sources: [{ id: 'source-company', sourceKey: 'Company', status: 'PENDING', action: 'DELETE' }],
    });
    transaction.privacyErasureSource.findMany.mockResolvedValue([{ status: 'PARTIAL' }]);
    const deleteMany = jest.fn().mockResolvedValue({ count: 1 });
    const dependentCount = jest.fn().mockResolvedValue(1);
    Object.assign(transaction, { company: { deleteMany }, contact: { count: dependentCount } });
    const service = new PrivacyErasureService(prisma as any, configForPolicy() as any);

    await service.processApproved({ id: 'reviewer-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3');

    expect(dependentCount).toHaveBeenCalled();
    expect(deleteMany).not.toHaveBeenCalled();
    expect(transaction.privacyErasureSource.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'source-company', requestId: 'erase-1', status: 'PROCESSING' },
      data: { status: 'FAILED', reasonCode: 'DEPENDENT_RECORDS_REMAIN', completedAt: null },
    }));
  });

  it('does not repeat a source deletion after a completed protocol is retried', async () => {
    const { prisma, transaction } = createMocks();
    prisma.privacyErasureRequest.findFirst.mockResolvedValue({
      id: 'erase-1', tenantId: 'tenant-1', requesterUserId: 'requester-1', subjectUserId: null,
      scope: 'TENANT', status: 'PARTIAL', retentionPolicyVersion: 'staging-test-policy-v1',
      retentionPolicyApprovalReference: 'staging-synthetic-policy-approval-2026-10-22',
      sources: [{ id: 'source-1', sourceKey: 'EmailRecipientSuppression', status: 'COMPLETED', action: 'DELETE' }],
    });
    const deleteMany = jest.fn().mockResolvedValue({ count: 3 });
    Object.assign(transaction, { emailRecipientSuppression: { deleteMany } });
    const service = new PrivacyErasureService(prisma as any, configForPolicy() as any);

    await service.processApproved({ id: 'reviewer-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3');

    expect(deleteMany).not.toHaveBeenCalled();
  });

  it('keeps an erasure request partial after a source failure and reports completion only after retry succeeds', async () => {
    const { prisma, transaction } = createMocks();
    const source = { id: 'source-1', sourceKey: 'EmailRecipientSuppression', action: 'DELETE' };
    const request = {
      id: 'erase-1', tenantId: 'tenant-1', requesterUserId: 'requester-1', subjectUserId: null,
      scope: 'TENANT', status: 'APPROVED', retentionPolicyVersion: 'staging-test-policy-v1',
      retentionPolicyApprovalReference: 'staging-synthetic-policy-approval-2026-10-22',
      sources: [{ ...source, status: 'PENDING' }],
    };
    const partial = {
      ...request, status: 'PARTIAL',
      sources: [{ ...source, status: 'FAILED', reasonCode: 'SOURCE_PROCESSING_FAILED', affectedCount: null }],
    };
    const completed = {
      ...request, status: 'COMPLETED',
      sources: [{ ...source, status: 'COMPLETED', reasonCode: null, affectedCount: 2 }],
    };
    prisma.privacyErasureRequest.findFirst.mockResolvedValueOnce(request).mockResolvedValueOnce(partial);
    transaction.privacyErasureRequest.findUnique.mockResolvedValueOnce(partial).mockResolvedValueOnce(completed);
    transaction.privacyErasureSource.findMany.mockResolvedValueOnce([{ status: 'FAILED' }]).mockResolvedValueOnce([{ status: 'COMPLETED' }]);
    const deleteMany = jest.fn().mockRejectedValueOnce(new Error('temporary database failure')).mockResolvedValueOnce({ count: 2 });
    Object.assign(transaction, { emailRecipientSuppression: { deleteMany } });
    const service = new PrivacyErasureService(prisma as any, configForPolicy() as any);

    const firstResult = await service.processApproved({ id: 'reviewer-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3');

    expect(firstResult).toMatchObject({
      status: 'PARTIAL',
      sources: [{ sourceKey: 'EmailRecipientSuppression', status: 'FAILED', reasonCode: 'SOURCE_PROCESSING_FAILED' }],
    });
    expect(transaction.privacyErasureRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: { status: 'PARTIAL', completedAt: null },
    }));
    expect(transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: 'privacy.erasure.processing_finished',
        metadata: expect.objectContaining({ protocol: 'FF-ERASE-A1B2C3', status: 'PARTIAL', completedSources: 0, totalSources: 1 }),
      }),
    }));

    const retryResult = await service.processApproved({ id: 'reviewer-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3');

    expect(deleteMany).toHaveBeenCalledTimes(2);
    expect(retryResult).toMatchObject({
      status: 'COMPLETED',
      sources: [{ sourceKey: 'EmailRecipientSuppression', status: 'COMPLETED', affectedCount: 2, reasonCode: null }],
    });
    expect(transaction.privacyErasureRequest.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      data: { status: 'COMPLETED', completedAt: expect.any(Date) },
    }));
  });

  it('preserves privacy protocol records required to explain the erasure itself', async () => {
    const { prisma, transaction } = createMocks();
    prisma.privacyErasureRequest.findFirst.mockResolvedValue({
      id: 'erase-1', tenantId: 'tenant-1', requesterUserId: 'requester-1', subjectUserId: null,
      scope: 'TENANT', status: 'APPROVED', retentionPolicyVersion: 'staging-test-policy-v1',
      retentionPolicyApprovalReference: 'staging-synthetic-policy-approval-2026-10-22',
      sources: [{ id: 'source-protocol', sourceKey: 'PrivacyErasureRequest', status: 'PENDING', action: 'DELETE' }],
    });
    const deleteMany = jest.fn().mockResolvedValue({ count: 1 });
    Object.assign(transaction, { privacyErasureRequest: { ...transaction.privacyErasureRequest, deleteMany } });
    transaction.privacyErasureSource.findMany.mockResolvedValue([{ status: 'FAILED' }]);
    const service = new PrivacyErasureService(prisma as any, configForPolicy() as any);

    await service.processApproved({ id: 'reviewer-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3');

    expect(deleteMany).not.toHaveBeenCalled();
    expect(prisma.privacyErasureSource.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: { status: 'FAILED', reasonCode: 'PRIVACY_PROTOCOL_RETENTION_REQUIRED', completedAt: null },
    }));
  });

  it('classifies a source only under the active approved retention policy and audits the evidence', async () => {
    const { prisma, transaction } = createMocks();
    const service = new PrivacyErasureService(prisma as any, configForPolicy() as any);

    await service.classifySource({ id: 'reviewer-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3', 'Contact', {
      action: 'ANONYMIZE', reasonCode: 'TEST_SCOPE', evidenceReference: 'synthetic-policy-case-1',
    });

    expect(transaction.privacyErasureSource.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { requestId: 'erase-1', sourceKey: 'Contact', status: { in: ['REVIEW_REQUIRED', 'PENDING', 'NOT_APPLICABLE'] } },
      data: expect.objectContaining({ status: 'PENDING', action: 'ANONYMIZE', reasonCode: 'TEST_SCOPE' }),
    }));
    expect(transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'privacy.erasure.source_classified', gdprRelevant: true }),
    }));
  });

  it('does not approve when no retention policy version is configured', async () => {
    const { prisma } = createMocks();
    const service = new PrivacyErasureService(prisma as any, configForPolicy(false) as any);

    await expect(service.approve({ id: 'reviewer-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3'))
      .rejects.toBeInstanceOf(ConflictException);
    expect(prisma.privacyErasureRequest.findFirst).not.toHaveBeenCalled();
  });

  it('records retention exceptions with an owner, future deadline, and evidence reference', async () => {
    const { prisma, transaction } = createMocks();
    const service = new PrivacyErasureService(prisma as any, configForPolicy() as any);
    const dueAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    await service.addRetentionHold({ id: 'reviewer-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3', 'User', {
      reasonCode: 'STATUTORY_RETENTION', owner: 'privacy-owner@example.test', dueAt, evidenceReference: 'case-2026-17',
    });

    expect(transaction.privacyErasureSource.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { requestId: 'erase-1', sourceKey: 'User' },
      data: expect.objectContaining({ status: 'RETENTION_HOLD', exceptionOwner: 'privacy-owner@example.test', evidenceReference: 'case-2026-17' }),
    }));
    expect(transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'privacy.erasure.retention_hold_recorded', severity: 'WARNING' }),
    }));
    expect(transaction.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('releases a retention hold only under the active policy and requires reclassification', async () => {
    const { prisma, transaction } = createMocks();
    const service = new PrivacyErasureService(prisma as any, configForPolicy() as any);

    await service.releaseRetentionHold({ id: 'reviewer-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3', 'Message', {
      reasonCode: 'HOLD_EXPIRED_AND_REVIEWED', evidenceReference: 'case-2026-18',
    });

    expect(transaction.$queryRaw).toHaveBeenCalledTimes(1);
    expect(transaction.privacyErasureSource.updateMany).toHaveBeenCalledWith({
      where: { requestId: 'erase-1', sourceKey: 'Message', status: 'RETENTION_HOLD' },
      data: { status: 'REVIEW_REQUIRED', reasonCode: null, exceptionOwner: null, exceptionDueAt: null, evidenceReference: null },
    });
    expect(transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: 'privacy.erasure.retention_hold_released',
        metadata: expect.objectContaining({ sourceKey: 'Message', reasonCode: 'HOLD_EXPIRED_AND_REVIEWED', evidenceReference: 'case-2026-18' }),
      }),
    }));
  });

  it('keeps a retention hold active when its release has no approved policy', async () => {
    const { prisma, transaction } = createMocks();
    const service = new PrivacyErasureService(prisma as any, configForPolicy(false) as any);

    await expect(service.releaseRetentionHold({ id: 'reviewer-1', tenantId: 'tenant-1', role: 'ADMIN' }, 'FF-ERASE-A1B2C3', 'Message', {
      reasonCode: 'HOLD_EXPIRED_AND_REVIEWED', evidenceReference: 'case-2026-18',
    })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(transaction.privacyErasureSource.updateMany).not.toHaveBeenCalled();
  });

  it('rejects an unverified identity before reading or mutating lifecycle requests', async () => {
    const { prisma } = createMocks();
    prisma.user.findFirst.mockResolvedValue({ id: 'requester-1', tenantId: 'tenant-1', role: 'ADMIN', emailVerified: null });
    const service = new PrivacyErasureService(prisma as any, configForPolicy(false) as any);

    await expect(service.createRequest({ id: 'requester-1', tenantId: 'tenant-1', role: 'ADMIN' }, PrivacyRequestScope.TENANT, 'key'))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.privacyErasureRequest.findFirst).not.toHaveBeenCalled();
  });
});
