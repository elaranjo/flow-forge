import { BadRequestException } from '@nestjs/common';
import { LeadAssignmentService } from './lead-assignment.service';

describe('LeadAssignmentService', () => {
  it('rejects configured users outside the tenant or with an ineligible role', async () => {
    const prisma = { user: { findMany: jest.fn().mockResolvedValue([]) } };
    const service = new LeadAssignmentService(prisma as any);
    await expect(service.savePolicy('tenant-1', { enabled: false, eligibleUserIds: ['foreign-user'] })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('preserves a valid provided owner instead of advancing the round robin', async () => {
    const tx = { user: { findFirst: jest.fn().mockResolvedValue({ id: 'owner-1' }) }, leadAssignmentPolicy: { findUnique: jest.fn(), update: jest.fn() } };
    const service = new LeadAssignmentService({} as any);
    await expect(service.resolveOwner(tx as any, 'tenant-1', 'owner-1')).resolves.toEqual({ ownerId: 'owner-1', automaticallyAssigned: false });
    expect(tx.leadAssignmentPolicy.findUnique).not.toHaveBeenCalled();
  });

  it('assigns by cursor and advances the cursor atomically within its transaction client', async () => {
    const queryOrder: string[] = [];
    const tx = {
      leadAssignmentPolicy: {
        findUnique: jest.fn(async () => { queryOrder.push('read'); return { id: 'policy-1', enabled: true, cursor: 1, members: [
          { userId: 'owner-1', user: { role: 'MEMBER', tenantId: 'tenant-1' } },
          { userId: 'owner-2', user: { role: 'MANAGER', tenantId: 'tenant-1' } },
        ] }; }),
      },
      $queryRaw: jest.fn()
        .mockImplementationOnce(async () => { queryOrder.push('lock'); return [{ id: 'policy-1' }]; })
        .mockImplementationOnce(async () => { queryOrder.push('advance'); return [{ cursor: 0 }]; }),
    };
    const service = new LeadAssignmentService({} as any);
    await expect(service.resolveOwner(tx as any, 'tenant-1')).resolves.toEqual({ ownerId: 'owner-2', automaticallyAssigned: true });
    expect(queryOrder).toEqual(['lock', 'read', 'advance']);
  });

  it('cycles through each eligible user in policy order without skipping positions', async () => {
    const policy = { id: 'policy-1', enabled: true, cursor: 0, members: [
      { userId: 'owner-1', user: { role: 'MEMBER', tenantId: 'tenant-1' } },
      { userId: 'owner-2', user: { role: 'MANAGER', tenantId: 'tenant-1' } },
    ] };
    let rawQueryCount = 0;
    const tx = {
      leadAssignmentPolicy: { findUnique: jest.fn(async () => ({ ...policy, cursor: policy.cursor })) },
      $queryRaw: jest.fn(async () => {
        rawQueryCount += 1;
        if (rawQueryCount % 2 === 1) return [{ id: 'policy-1' }];
        policy.cursor = (policy.cursor + 1) % policy.members.length;
        return [{ cursor: policy.cursor }];
      }),
    };
    const service = new LeadAssignmentService({} as any);
    const owners = [];
    for (let index = 0; index < 5; index += 1) owners.push((await service.resolveOwner(tx as any, 'tenant-1')).ownerId);
    expect(owners).toEqual(['owner-1', 'owner-2', 'owner-1', 'owner-2', 'owner-1']);
  });

  it('leaves new leads unassigned when the enabled policy has no eligible users', async () => {
    const tx = { leadAssignmentPolicy: { findUnique: jest.fn() }, $queryRaw: jest.fn().mockResolvedValue([]) };
    const service = new LeadAssignmentService({} as any);
    await expect(service.resolveOwner(tx as any, 'tenant-1')).resolves.toEqual({ ownerId: null, automaticallyAssigned: false });
  });

  it('retries serializable transaction conflicts up to the bounded retry count', async () => {
    const prisma = { $transaction: jest.fn().mockRejectedValueOnce({ code: 'P2034' }).mockResolvedValue('committed') };
    const service = new LeadAssignmentService(prisma as any);
    await expect(service.runAtomically(async () => 'result')).resolves.toBe('committed');
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  });

  it('keeps retrying transient serializable conflicts under a concurrent assignment burst', async () => {
    const prisma = { $transaction: jest.fn()
      .mockRejectedValueOnce({ code: 'P2034' })
      .mockRejectedValueOnce({ code: 'P2034' })
      .mockRejectedValueOnce({ code: 'P2034' })
      .mockRejectedValueOnce({ code: 'P2034' })
      .mockResolvedValue('committed') };
    const service = new LeadAssignmentService(prisma as any);
    await expect(service.runAtomically(async () => 'result')).resolves.toBe('committed');
    expect(prisma.$transaction).toHaveBeenCalledTimes(5);
  });

  it('retries PostgreSQL serialization conflicts returned by atomic cursor updates', async () => {
    const prisma = { $transaction: jest.fn()
      .mockRejectedValueOnce({ code: 'P2010', meta: { code: '40001' } })
      .mockResolvedValue('committed') };
    const service = new LeadAssignmentService(prisma as any);
    await expect(service.runAtomically(async () => 'result')).resolves.toBe('committed');
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  });
});
