import { SalesSequencesService } from './sales-sequences.service';
import { EmailRecipientSuppressedError } from '../email-mailbox/email-mailbox.service';

describe('SalesSequencesService', () => {
  const outbox = () => ({
    enqueueStartInTransaction: jest.fn().mockResolvedValue({ id: 'command-1', status: 'QUEUED' }),
    enqueueSignalInTransaction: jest.fn().mockResolvedValue({ id: 'command-2', status: 'QUEUED' }),
    dispatchPending: jest.fn().mockResolvedValue(undefined),
  });
  it('does not activate a sequence when tenant rollout is disabled', async () => {
    const prisma = {
      tenant: { findUnique: jest.fn().mockResolvedValue({ salesWorkflowSettings: { salesSequencesEnabled: false } }) },
      salesSequence: { findFirst: jest.fn() },
    };
    const service = new SalesSequencesService(prisma as any, {} as any);

    await expect(service.updateStatus({ tenantId: 'tenant-1', sequenceId: 'sequence-1', status: 'ACTIVE' })).rejects.toThrow('disabled');
    expect(prisma.salesSequence.findFirst).not.toHaveBeenCalled();
  });

  it('creates sequences as inactive drafts with an explicit trigger definition', async () => {
    const salesSequence = { create: jest.fn().mockResolvedValue({ id: 'sequence-1', status: 'DRAFT' }) };
    const service = new SalesSequencesService({ salesSequence } as any, {} as any);

    await service.create({ tenantId: 'tenant-1', userId: 'seller-1', name: 'Inbound follow-up', definition: { trigger: { event: 'LEAD_CREATED' }, steps: [{ id: 'step-1', delayMinutes: 0, subject: 'Hello', body: 'Hi' }] } });

    expect(salesSequence.create).toHaveBeenCalledWith({ data: expect.objectContaining({ tenantId: 'tenant-1', createdById: 'seller-1', ownerId: 'seller-1', name: 'Inbound follow-up', definition: expect.objectContaining({ trigger: { event: 'LEAD_CREATED' } }) }) });
    expect(salesSequence.create.mock.calls[0][0].data.status).toBeUndefined();
  });

  it('stops before sending when the linked conversation is under human control', async () => {
    const execution = {
      id: 'run-1', tenantId: 'tenant-1', status: 'RUNNING', sequence: { status: 'ACTIVE', definition: { steps: [{ id: 'step-1', delayMinutes: 0, subject: 'Follow up', body: 'Hello' }] } },
      mailboxId: 'mailbox-1', ownerId: 'seller-1', leadId: 'lead-1', dealId: null,
      conversation: { status: 'PENDING', controlMode: 'HUMAN' },
    };
    const prisma = { salesSequenceExecution: { findUnique: jest.fn().mockResolvedValue(execution), updateMany: jest.fn() } };
    const mailboxService = { send: jest.fn() };
    const service = new SalesSequencesService(prisma as any, mailboxService as any);

    await service.executeStep('run-1', 'step-1');

    expect(mailboxService.send).not.toHaveBeenCalled();
    expect(prisma.salesSequenceExecution.updateMany).toHaveBeenCalledWith({ where: { id: 'run-1', status: 'RUNNING' }, data: { status: 'CANCELLED', stopReason: 'HUMAN_HANDOFF_OR_CLOSED', completedAt: expect.any(Date) } });
  });

  it('uses the same execution and Temporal workflow identity for repeated enrollment events', async () => {
    const execution = { id: 'run-1', status: 'QUEUED', temporalWorkflowId: 'sales-sequence-run-1' };
    const tx = { salesSequenceExecution: { upsert: jest.fn().mockResolvedValue(execution) } };
    const prisma = {
      providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({ accepted: true, acceptanceVersion: 'acceptance-v1' }) },
      tenantProviderActivation: { findUnique: jest.fn().mockResolvedValue({ syncEnabled: true, sendEnabled: true, sequencesEnabled: true, acceptanceVersion: 'acceptance-v1' }) },
      tenant: { findUnique: jest.fn().mockResolvedValue({ salesWorkflowSettings: { salesSequencesEnabled: true } }) },
      salesSequence: { findFirst: jest.fn().mockResolvedValue({ id: 'sequence-1', status: 'ACTIVE', definition: { steps: [{ id: 'step-1', delayMinutes: 0, subject: 'Follow up', body: 'Hello' }] } }) },
      emailMailbox: { findFirst: jest.fn().mockResolvedValue({ id: 'mailbox-1', provider: 'GOOGLE' }) },
      $transaction: jest.fn(async (callback) => callback(tx)),
    };
    const temporalOutbox = outbox();
    const service = new SalesSequencesService(prisma as any, {} as any, temporalOutbox as any);
    const params = { tenantId: 'tenant-1', userId: 'seller-1', sequenceId: 'sequence-1', mailboxId: 'mailbox-1', idempotencyKey: 'lead-created:lead-1' };

    const first = await service.enroll(params);
    const second = await service.enroll(params);

    expect(first).toEqual({ executionId: 'run-1', workflowId: 'sales-sequence-run-1', status: 'QUEUED' });
    expect(second).toEqual(first);
    expect(tx.salesSequenceExecution.upsert).toHaveBeenCalledTimes(2);
    expect(tx.salesSequenceExecution.upsert).toHaveBeenNthCalledWith(2, expect.objectContaining({
      where: { idempotencyKey: 'tenant-1:seller-1:sequence-1:lead-created:lead-1' },
      update: {},
    }));
    expect(temporalOutbox.enqueueStartInTransaction).toHaveBeenCalledTimes(2);
    expect(temporalOutbox.enqueueStartInTransaction.mock.calls[0][1].workflowId).toBe(temporalOutbox.enqueueStartInTransaction.mock.calls[1][1].workflowId);
  });

  it('signals pause and archive through Temporal and records archive cancellation', async () => {
    const sequence = { id: 'sequence-1', tenantId: 'tenant-1' };
    const update = jest.fn().mockResolvedValue(sequence);
    const findMany = jest.fn().mockResolvedValue([{ temporalWorkflowId: 'workflow-1' }]);
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const tx = {
      salesSequence: { update },
      salesSequenceExecution: { findMany, updateMany },
    };
    const prisma = {
      salesSequence: { findFirst: jest.fn().mockResolvedValue(sequence) },
      $transaction: jest.fn(async (callback) => callback(tx)),
    };
    const temporalOutbox = outbox();
    const service = new SalesSequencesService(prisma as any, {} as any, temporalOutbox as any);

    await service.updateStatus({ tenantId: 'tenant-1', sequenceId: 'sequence-1', status: 'PAUSED' });
    await service.updateStatus({ tenantId: 'tenant-1', sequenceId: 'sequence-1', status: 'ARCHIVED' });

    expect(temporalOutbox.enqueueSignalInTransaction).toHaveBeenNthCalledWith(1, tx, expect.objectContaining({ signalName: 'pauseSalesSequence' }));
    expect(temporalOutbox.enqueueSignalInTransaction).toHaveBeenNthCalledWith(2, tx, expect.objectContaining({ signalName: 'cancelSalesSequence' }));
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'CANCELLED', stopReason: 'SEQUENCE_ARCHIVED' }) }));
  });

  it('enrolls only sequences configured for the matching tenant CRM event', async () => {
    const prisma = {
      tenant: { findUnique: jest.fn().mockResolvedValue({ salesWorkflowSettings: { salesSequencesEnabled: true } }) },
      salesSequence: { findMany: jest.fn().mockResolvedValue([
        { id: 'lead-sequence', ownerId: 'seller-1', definition: { trigger: { event: 'LEAD_CREATED' }, steps: [{ id: 'step-1', delayMinutes: 0, subject: 'Hello', body: 'Hi' }] } },
        { id: 'deal-sequence', ownerId: 'seller-1', definition: { trigger: { event: 'DEAL_CREATED' }, steps: [{ id: 'step-1', delayMinutes: 0, subject: 'Deal', body: 'Hi' }] } },
      ]) },
      emailMailbox: { findFirst: jest.fn().mockResolvedValue({ id: 'mailbox-1' }) },
    };
    const service = new SalesSequencesService(prisma as any, {} as any);
    const enroll = jest.spyOn(service, 'enroll').mockResolvedValue({ executionId: 'run-1', workflowId: 'workflow-1', status: 'QUEUED' });

    await service.enrollForCreatedLead({ tenantId: 'tenant-1', leadId: 'lead-1', ownerId: 'seller-1' });

    expect(enroll).toHaveBeenCalledTimes(1);
    expect(enroll).toHaveBeenCalledWith({ tenantId: 'tenant-1', userId: 'seller-1', sequenceId: 'lead-sequence', mailboxId: 'mailbox-1', idempotencyKey: 'event:LEAD_CREATED:lead-1', leadId: 'lead-1' });
  });

  it('cancels active runs when a linked deal closes', async () => {
    const tx = { salesSequenceExecution: {
      findMany: jest.fn().mockResolvedValue([{ id: 'run-1', temporalWorkflowId: null }]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    } };
    const prisma = { $transaction: jest.fn(async (callback) => callback(tx)) };
    const service = new SalesSequencesService(prisma as any, {} as any, outbox() as any);

    await service.stopForClosedDeal({ tenantId: 'tenant-1', dealId: 'deal-1' });

    expect(tx.salesSequenceExecution.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { in: ['run-1'] }, status: { in: ['QUEUED', 'RUNNING', 'PAUSED'] } },
      data: expect.objectContaining({ status: 'CANCELLED', stopReason: 'DEAL_CLOSED' }),
    }));
  });

  it('sends a sequence step from the selected seller mailbox with a stable step idempotency key', async () => {
    const execution = {
      id: 'run-1', tenantId: 'tenant-1', status: 'RUNNING', ownerId: 'seller-1', mailboxId: 'mailbox-1', leadId: 'lead-1', dealId: null,
      sequence: { status: 'ACTIVE', definition: { steps: [{ id: 'step-1', delayMinutes: 0, subject: 'Follow up', body: 'Hello' }] } },
      mailbox: { id: 'mailbox-1' }, lead: { email: 'customer@example.test', contact: null }, deal: null, conversation: null, threadId: null,
    };
    const prisma = { salesSequenceExecution: { findUnique: jest.fn().mockResolvedValue(execution), update: jest.fn().mockResolvedValue({}) } };
    const mailboxes = { send: jest.fn().mockResolvedValue({ messageId: 'message-1' }) };
    const service = new SalesSequencesService(prisma as any, mailboxes as any);
    jest.spyOn(service as any, 'getSendWindow').mockReturnValue({ isOpen: true, nextOpening: new Date() });

    await expect(service.executeStep('run-1', 'step-1')).resolves.toEqual({ status: 'SENT' });

    expect(mailboxes.send).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-1', to: 'customer@example.test', idempotencyKey: 'sequence:run-1:step-1' }));
    expect(prisma.salesSequenceExecution.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'run-1' }, data: expect.objectContaining({ currentStepId: 'step-1' }) }));
  });

  it('creates a review action and stops an execution when provider delivery is uncertain', async () => {
    const execution = {
      id: 'run-2', tenantId: 'tenant-1', status: 'RUNNING', ownerId: 'seller-1', mailboxId: 'mailbox-1', leadId: 'lead-1', dealId: null,
      sequence: { status: 'ACTIVE', definition: { steps: [{ id: 'step-1', delayMinutes: 0, subject: 'Follow up', body: 'Hello' }] } },
      lead: { email: 'customer@example.test', contact: null }, deal: null, conversation: null, threadId: null,
    };
    const prisma = {
      salesSequenceExecution: { findUnique: jest.fn().mockResolvedValue(execution), update: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      nextAction: { upsert: jest.fn().mockResolvedValue({ id: 'action-1' }) },
    };
    const mailboxes = { send: jest.fn().mockRejectedValue(new Error('A previous delivery attempt is unresolved')) };
    const service = new SalesSequencesService(prisma as any, mailboxes as any);
    jest.spyOn(service as any, 'getSendWindow').mockReturnValue({ isOpen: true, nextOpening: new Date() });

    await expect(service.executeStep('run-2', 'step-1')).rejects.toThrow('unresolved');

    expect(prisma.salesSequenceExecution.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'FAILED', stopReason: 'STEP_SEND_FAILED' }) }));
    expect(prisma.nextAction.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId_sourceKey: { tenantId: 'tenant-1', sourceKey: 'sequence-send-failure:run-2:step-1' } },
      create: expect.objectContaining({ sourceType: 'SEQUENCE_REVIEW', leadId: 'lead-1', priority: 80 }),
    }));
  });

  it('defers a due step to the next business opening without sending it early', async () => {
    const execution = {
      id: 'run-3', tenantId: 'tenant-1', status: 'RUNNING', ownerId: 'seller-1', mailboxId: 'mailbox-1', leadId: 'lead-1', dealId: null,
      sequence: { status: 'ACTIVE', definition: { steps: [{ id: 'step-1', delayMinutes: 0, subject: 'Follow up', body: 'Hello' }] } },
      lead: { email: 'customer@example.test', contact: null }, deal: null, conversation: null, threadId: null,
      tenant: { reportingTimezone: 'America/Sao_Paulo', businessHours: null },
    };
    const prisma = { salesSequenceExecution: { findUnique: jest.fn().mockResolvedValue(execution), updateMany: jest.fn().mockResolvedValue({ count: 1 }) } };
    const mailboxes = { send: jest.fn() };
    const service = new SalesSequencesService(prisma as any, mailboxes as any);
    const nextOpening = new Date('2026-10-23T12:00:00.000Z');
    jest.spyOn(service as any, 'getSendWindow').mockReturnValue({ isOpen: false, nextOpening });

    await expect(service.executeStep('run-3', 'step-1')).resolves.toEqual({ status: 'DEFERRED', resumeAt: nextOpening.toISOString() });

    expect(mailboxes.send).not.toHaveBeenCalled();
    expect(prisma.salesSequenceExecution.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { nextRunAt: nextOpening } }));
  });

  it('rechecks inbound replies immediately before sending a due step', async () => {
    const execution = {
      id: 'run-4', tenantId: 'tenant-1', status: 'RUNNING', ownerId: 'seller-1', mailboxId: 'mailbox-1', leadId: 'lead-1', dealId: null,
      sequence: { status: 'ACTIVE', definition: { steps: [{ id: 'step-1', delayMinutes: 0, subject: 'Follow up', body: 'Hello' }] } },
      lead: { email: 'customer@example.test', contact: null }, deal: null, conversation: null, threadId: 'thread-1', createdAt: new Date('2026-10-20T00:00:00Z'),
    };
    const prisma = {
      salesSequenceExecution: { findUnique: jest.fn().mockResolvedValue(execution), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      emailMessage: { findFirst: jest.fn().mockResolvedValue({ id: 'reply-1' }) },
    };
    const mailboxes = { send: jest.fn() };
    const service = new SalesSequencesService(prisma as any, mailboxes as any);
    jest.spyOn(service as any, 'getSendWindow').mockReturnValue({ isOpen: true, nextOpening: new Date() });

    await expect(service.executeStep('run-4', 'step-1')).resolves.toEqual({ status: 'CANCELLED' });

    expect(mailboxes.send).not.toHaveBeenCalled();
    expect(prisma.salesSequenceExecution.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'CANCELLED', stopReason: 'REPLY_RECEIVED' }) }));
  });

  it('does not send when a pause signal is reflected before the final activity check', async () => {
    const base = {
      id: 'run-6', tenantId: 'tenant-1', ownerId: 'seller-1', mailboxId: 'mailbox-1', leadId: 'lead-1', dealId: null,
      sequence: { status: 'ACTIVE', definition: { steps: [{ id: 'step-1', delayMinutes: 0, subject: 'Follow up', body: 'Hello' }] } },
      lead: { email: 'customer@example.test', contact: null }, deal: null, conversation: null, threadId: null,
    };
    const paused = { ...base, status: 'PAUSED' };
    const prisma = { salesSequenceExecution: { findUnique: jest.fn().mockResolvedValueOnce({ ...base, status: 'RUNNING' }).mockResolvedValueOnce(paused), updateMany: jest.fn().mockResolvedValue({ count: 0 }) } };
    const mailboxes = { send: jest.fn() };
    const service = new SalesSequencesService(prisma as any, mailboxes as any);
    jest.spyOn(service as any, 'getSendWindow').mockReturnValue({ isOpen: true, nextOpening: new Date() });

    await expect(service.executeStep('run-6', 'step-1')).resolves.toMatchObject({ status: 'DEFERRED' });

    expect(mailboxes.send).not.toHaveBeenCalled();
  });

  it('rechecks business hours immediately before the provider send', async () => {
    const execution = {
      id: 'run-7', tenantId: 'tenant-1', status: 'RUNNING', ownerId: 'seller-1', mailboxId: 'mailbox-1', leadId: 'lead-1', dealId: null,
      sequence: { status: 'ACTIVE', definition: { steps: [{ id: 'step-1', delayMinutes: 0, subject: 'Follow up', body: 'Hello' }] } },
      lead: { email: 'customer@example.test', contact: null }, deal: null, conversation: null, threadId: null,
    };
    const prisma = { salesSequenceExecution: { findUnique: jest.fn().mockResolvedValue(execution), updateMany: jest.fn().mockResolvedValue({ count: 1 }) } };
    const mailboxes = { send: jest.fn() };
    const service = new SalesSequencesService(prisma as any, mailboxes as any);
    jest.spyOn(service as any, 'getSendWindow')
      .mockReturnValueOnce({ isOpen: true, nextOpening: new Date() })
      .mockReturnValueOnce({ isOpen: false, nextOpening: new Date('2026-10-23T12:00:00.000Z') });

    await expect(service.executeStep('run-7', 'step-1')).resolves.toMatchObject({ status: 'DEFERRED' });

    expect(mailboxes.send).not.toHaveBeenCalled();
  });

  it('cancels the sequence when the recipient opts out after workflow execution began', async () => {
    const execution = {
      id: 'run-5', tenantId: 'tenant-1', status: 'RUNNING', ownerId: 'seller-1', mailboxId: 'mailbox-1', leadId: 'lead-1', dealId: null,
      sequence: { status: 'ACTIVE', definition: { steps: [{ id: 'step-1', delayMinutes: 0, subject: 'Follow up', body: 'Hello' }] } },
      lead: { email: 'customer@example.test', contact: null }, deal: null, conversation: null, threadId: null,
    };
    const prisma = { salesSequenceExecution: { findUnique: jest.fn().mockResolvedValue(execution), updateMany: jest.fn().mockResolvedValue({ count: 1 }) } };
    const mailboxes = { send: jest.fn().mockRejectedValue(new EmailRecipientSuppressedError()) };
    const service = new SalesSequencesService(prisma as any, mailboxes as any);
    jest.spyOn(service as any, 'getSendWindow').mockReturnValue({ isOpen: true, nextOpening: new Date() });

    await expect(service.executeStep('run-5', 'step-1')).resolves.toEqual({ status: 'CANCELLED' });

    expect(prisma.salesSequenceExecution.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'CANCELLED', stopReason: 'OPT_OUT' }) }));
  });
});
