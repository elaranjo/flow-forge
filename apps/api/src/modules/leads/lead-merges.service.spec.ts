import { BadRequestException, NotFoundException } from '@nestjs/common';
import { LeadMergesService } from './lead-merges.service';

describe('LeadMergesService', () => {
  const source = {
    id: 'source-1', tenantId: 'tenant-1', name: 'Source', email: 'source@example.com', company: 'Acme', status: 'NEW', score: 10,
    ownerId: null, companyId: null, contactId: null, mergedIntoId: null,
  };
  const target = {
    id: 'target-1', tenantId: 'tenant-1', name: 'Target', email: null, company: 'Acme', status: 'NEW', score: 0,
    ownerId: null, companyId: null, contactId: null, mergedIntoId: null,
  };
  let prisma: any;
  let tx: any;
  let service: LeadMergesService;

  beforeEach(() => {
    tx = {
      user: { findFirst: jest.fn().mockResolvedValue({ id: 'user-1' }) },
      lead: {
        findFirst: jest.fn(({ where }: any) => Promise.resolve(where.id === source.id ? source : where.id === target.id ? target : null)),
        update: jest.fn().mockResolvedValue(target),
        findUniqueOrThrow: jest.fn().mockResolvedValue(target),
      },
      deal: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      task: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      note: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      attachment: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      email: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      conversation: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      emailThread: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      salesSequenceExecution: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      nextAction: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      leadTag: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn(), update: jest.fn(), delete: jest.fn() },
      customFieldValue: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn(), update: jest.fn(), delete: jest.fn() },
      activityLog: { create: jest.fn().mockResolvedValue({}) },
    };
    prisma = { $transaction: jest.fn((callback: (client: any) => Promise<unknown>) => callback(tx)) };
    service = new LeadMergesService(prisma);
  });

  it('checks tenant ownership, transfers supported relations and keeps an auditable tombstone', async () => {
    await service.merge({ tenantId: 'tenant-1', actorId: 'user-1', sourceLeadId: source.id, targetLeadId: target.id, fieldChoices: { name: 'TARGET', score: 'SOURCE' } });

    expect(tx.lead.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: source.id, tenantId: 'tenant-1' } }));
    expect(tx.deal.updateMany).toHaveBeenCalledWith({ where: { leadId: source.id }, data: { leadId: target.id } });
    expect(tx.note.updateMany).toHaveBeenCalledWith({ where: { leadId: source.id }, data: { leadId: target.id } });
    expect(tx.emailThread.updateMany).toHaveBeenCalledWith({ where: { leadId: source.id }, data: { leadId: target.id } });
    expect(tx.lead.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: source.id }, data: expect.objectContaining({ mergedIntoId: target.id, mergedById: 'user-1' }) }));
    expect(tx.activityLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'LEAD_MERGED', tenantId: 'tenant-1' }) }));
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'Serializable' });
  });

  it('rejects cross-tenant source or destination without changing relations', async () => {
    tx.lead.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(target);
    await expect(service.merge({ tenantId: 'tenant-1', actorId: 'user-1', sourceLeadId: source.id, targetLeadId: target.id })).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.deal.updateMany).not.toHaveBeenCalled();
  });

  it('rejects merging a lead into itself', async () => {
    await expect(service.merge({ tenantId: 'tenant-1', actorId: 'user-1', sourceLeadId: source.id, targetLeadId: source.id })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('lets the database transaction roll back all writes when relation transfer fails', async () => {
    tx.email.updateMany.mockRejectedValueOnce(new Error('database failure'));
    await expect(service.merge({ tenantId: 'tenant-1', actorId: 'user-1', sourceLeadId: source.id, targetLeadId: target.id, fieldChoices: { name: 'TARGET', score: 'SOURCE' } })).rejects.toThrow('database failure');
    expect(tx.lead.update).toHaveBeenCalledTimes(1);
    expect(tx.activityLog.create).not.toHaveBeenCalled();
  });
});
