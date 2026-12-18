import { DealStatus, Prisma } from '@prisma/client';
import { createDealWithHistory, updateDealWithHistory } from './deal-lifecycle';

describe('deal lifecycle history', () => {
  const tx = {
    deal: {
      create: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
    },
    stageMovementHistory: { create: jest.fn() },
    dealOutcomeEvent: { create: jest.fn() },
    dealExpectedCloseEvent: { create: jest.fn() },
    lead: { updateMany: jest.fn() },
    leadConversionEvent: { create: jest.fn() },
    pipelineStage: { findFirst: jest.fn().mockResolvedValue({ id: 'stage-1' }) },
  };
  const prisma = { $transaction: jest.fn((fn: (client: typeof tx) => unknown) => fn(tx)) } as any;

  beforeEach(() => jest.clearAllMocks());

  it('records the initial stage and initial closed outcome in the same transaction', async () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    tx.deal.create.mockResolvedValue({
      id: 'deal-1', tenantId: 'tenant-1', status: DealStatus.WON,
      pipelineStageId: 'stage-1', createdAt, closedAt: createdAt,
      value: new Prisma.Decimal('125.50'), currencyCode: 'BRL',
    });

    await createDealWithHistory(prisma, {
      title: 'New deal', tenantId: 'tenant-1', status: DealStatus.WON,
      pipelineStageId: 'stage-1', value: '125.50', currencyCode: 'BRL',
    });

    expect(tx.stageMovementHistory.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ dealId: 'deal-1', fromStageId: null, toStageId: 'stage-1' }),
    }));
    expect(tx.dealOutcomeEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ dealId: 'deal-1', toStatus: DealStatus.WON, outcomeAmount: new Prisma.Decimal('125.50') }),
    }));
  });

  it('appends an outcome event on close and another event when reopened', async () => {
    tx.deal.findUniqueOrThrow
      .mockResolvedValueOnce({ id: 'deal-1', tenantId: 'tenant-1', status: DealStatus.QUALIFIED, pipelineStageId: 'stage-1', value: new Prisma.Decimal('90'), currencyCode: 'BRL' })
      .mockResolvedValueOnce({ id: 'deal-1', tenantId: 'tenant-1', status: DealStatus.WON, pipelineStageId: 'stage-1', value: new Prisma.Decimal('90'), currencyCode: 'BRL' });
    tx.deal.update.mockResolvedValue({ id: 'deal-1', tenantId: 'tenant-1' });

    await updateDealWithHistory(prisma, 'deal-1', { status: DealStatus.WON });
    await updateDealWithHistory(prisma, 'deal-1', { status: DealStatus.QUALIFIED });

    expect(tx.dealOutcomeEvent.create).toHaveBeenNthCalledWith(1, expect.objectContaining({
      data: expect.objectContaining({ fromStatus: DealStatus.QUALIFIED, toStatus: DealStatus.WON, currencyCode: 'BRL' }),
    }));
    expect(tx.dealOutcomeEvent.create).toHaveBeenNthCalledWith(2, expect.objectContaining({
      data: expect.objectContaining({ fromStatus: DealStatus.WON, toStatus: DealStatus.QUALIFIED }),
    }));
    expect(tx.deal.update.mock.calls[1][0].data.closedAt).toBeNull();
  });

  it('creates the deal and lead conversion event inside the same transaction', async () => {
    tx.deal.create.mockResolvedValue({
      id: 'deal-converted', tenantId: 'tenant-1', status: DealStatus.QUALIFIED,
      pipelineStageId: null, createdAt: new Date(), closedAt: null, expectedCloseAt: null,
      value: new Prisma.Decimal('125'), currencyCode: 'BRL',
    });
    tx.lead.updateMany.mockResolvedValue({ count: 1 });

    await createDealWithHistory(prisma, {
      title: 'Converted deal', tenantId: 'tenant-1', leadId: 'lead-1', value: '125', currencyCode: 'BRL',
    }, 'user-1', true);

    expect(tx.lead.updateMany).toHaveBeenCalledWith({
      where: { id: 'lead-1', tenantId: 'tenant-1', status: { not: 'CONVERTED' } },
      data: expect.objectContaining({ status: 'CONVERTED' }),
    });
    expect(tx.leadConversionEvent.create).toHaveBeenCalledWith({
      data: { leadId: 'lead-1', tenantId: 'tenant-1', dealId: 'deal-converted', actorUserId: 'user-1' },
    });
  });
});
