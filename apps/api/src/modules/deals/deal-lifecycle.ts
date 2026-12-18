import { DealStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const CLOSED_STATUSES = new Set<DealStatus>([DealStatus.WON, DealStatus.LOST]);

function sameCalendarDate(left: Date | null | undefined, right: Date | null | undefined): boolean {
  return left == null || right == null
    ? left == null && right == null
    : left.toISOString().slice(0, 10) === right.toISOString().slice(0, 10);
}

export async function createDealWithHistory(
  prisma: PrismaService,
  data: Prisma.DealUncheckedCreateInput,
  actorUserId?: string,
  convertLead = false,
): Promise<{ id: string }> {
  return prisma.$transaction(async (tx) => {
    const tenantId = data.tenantId;
    const initialStageId = data.pipelineStageId;
    if (typeof tenantId === 'string' && typeof initialStageId === 'string') {
      const stage = await tx.pipelineStage.findFirst({ where: { id: initialStageId, pipeline: { tenantId } }, select: { id: true } });
      if (!stage) throw new Error('Pipeline stage not found for this tenant.');
    }
    const tenantDefaults = typeof tenantId === 'string' && data.currencyCode === undefined
      ? await tx.tenant.findUnique({ where: { id: tenantId }, select: { defaultCurrencyCode: true } })
      : null;
    const createData = {
      ...data,
      ...(data.currencyCode === undefined && tenantDefaults?.defaultCurrencyCode ? { currencyCode: tenantDefaults.defaultCurrencyCode } : {}),
      ...(CLOSED_STATUSES.has(data.status ?? DealStatus.QUALIFIED) && !data.closedAt ? { closedAt: new Date() } : {}),
    };
    const deal = await tx.deal.create({ data: createData, select: { id: true, tenantId: true, status: true, pipelineStageId: true, createdAt: true, closedAt: true, expectedCloseAt: true, value: true, currencyCode: true } });

    if (deal.pipelineStageId) {
      await tx.stageMovementHistory.create({
        data: {
          dealId: deal.id,
          fromStageId: null,
          toStageId: deal.pipelineStageId,
          movedByUserId: actorUserId,
          createdAt: deal.createdAt,
        },
      });
    }
    if (deal.expectedCloseAt) {
      await tx.dealExpectedCloseEvent.create({ data: { dealId: deal.id, tenantId: deal.tenantId, toExpectedCloseAt: deal.expectedCloseAt, actorUserId } });
    }

    if (CLOSED_STATUSES.has(deal.status)) {
      await tx.dealOutcomeEvent.create({
        data: {
          dealId: deal.id,
          tenantId: deal.tenantId,
          fromStatus: null,
          toStatus: deal.status,
          outcomeAmount: deal.value,
          currencyCode: deal.currencyCode,
          actorUserId,
          occurredAt: deal.closedAt ?? deal.createdAt,
        },
      });
    }

    if (convertLead && typeof data.leadId === 'string' && typeof tenantId === 'string') {
      const conversion = await tx.lead.updateMany({
        where: { id: data.leadId, tenantId, status: { not: 'CONVERTED' } },
        data: { status: 'CONVERTED', updatedAt: new Date() },
      });
      if (conversion.count !== 1) throw new Error('Lead is already converted to a deal');
      await tx.leadConversionEvent.create({
        data: { leadId: data.leadId, tenantId, dealId: deal.id, actorUserId },
      });
    }

    return { id: deal.id };
  });
}

export async function updateDealWithHistory(
  prisma: PrismaService,
  id: string,
  data: Prisma.DealUncheckedUpdateInput,
  actorUserId?: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const current = await tx.deal.findUniqueOrThrow({ where: { id } });
    const nextStatus = data.status as DealStatus | undefined;
    const statusChanged = nextStatus !== undefined && nextStatus !== current.status;
    const nextStageId = data.pipelineStageId as string | null | undefined;
    const stageChanged = nextStageId !== undefined && nextStageId !== current.pipelineStageId;
    const nextExpectedCloseAt = data.expectedCloseAt as Date | null | undefined;
    const expectedCloseChanged = nextExpectedCloseAt !== undefined
      && !sameCalendarDate(nextExpectedCloseAt, current.expectedCloseAt);
    if (nextStageId) {
      const stage = await tx.pipelineStage.findFirst({ where: { id: nextStageId, pipeline: { tenantId: current.tenantId } }, select: { id: true } });
      if (!stage) throw new Error('Pipeline stage not found for this tenant.');
    }

    const updateData: Prisma.DealUncheckedUpdateInput = { ...data };
    if (statusChanged && nextStatus) {
      if (CLOSED_STATUSES.has(nextStatus)) {
        updateData.closedAt = new Date();
      } else if (CLOSED_STATUSES.has(current.status)) {
        updateData.closedAt = null;
      }
    }

    if (expectedCloseChanged) {
      await tx.dealExpectedCloseEvent.create({
        data: {
          dealId: current.id,
          tenantId: current.tenantId,
          fromExpectedCloseAt: current.expectedCloseAt,
          toExpectedCloseAt: nextExpectedCloseAt,
          actorUserId,
        },
      });
    }

    const updated = await tx.deal.update({
      where: { id },
      data: updateData,
      select: { id: true, tenantId: true },
    });

    if (statusChanged && nextStatus) {
      await tx.dealOutcomeEvent.create({
        data: {
          dealId: current.id,
          tenantId: current.tenantId,
          fromStatus: current.status,
          toStatus: nextStatus,
          outcomeAmount: (data.value as Prisma.Decimal | number | string | undefined) ?? current.value,
          currencyCode: data.currencyCode === undefined ? current.currencyCode : data.currencyCode as string | null,
          actorUserId,
        },
      });
    }

    if (stageChanged && nextStageId) {
      await tx.stageMovementHistory.create({
        data: {
          dealId: updated.id,
          fromStageId: current.pipelineStageId,
          toStageId: nextStageId,
          movedByUserId: actorUserId,
        },
      });
    }
  });
}

export async function bulkUpdateDealsWithHistory(
  prisma: PrismaService,
  ids: string[],
  tenantId: string,
  data: Prisma.DealUncheckedUpdateInput,
  actorUserId?: string,
): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const currentDeals = await tx.deal.findMany({
      where: { id: { in: ids }, tenantId },
      select: { id: true, tenantId: true, status: true, pipelineStageId: true, expectedCloseAt: true, value: true, currencyCode: true },
    });
    const requestedStageId = data.pipelineStageId as string | null | undefined;
    if (requestedStageId) {
      const stage = await tx.pipelineStage.findFirst({
        where: { id: requestedStageId, pipeline: { tenantId } },
        select: { id: true },
      });
      if (!stage) throw new Error('Pipeline stage not found for this tenant.');
    }

    for (const current of currentDeals) {
      const nextStatus = data.status as DealStatus | undefined;
      const statusChanged = nextStatus !== undefined && nextStatus !== current.status;
      const nextStageId = data.pipelineStageId as string | null | undefined;
      const stageChanged = nextStageId !== undefined && nextStageId !== current.pipelineStageId;
      const nextExpectedCloseAt = data.expectedCloseAt as Date | null | undefined;
      const expectedCloseChanged = nextExpectedCloseAt !== undefined
        && !sameCalendarDate(nextExpectedCloseAt, current.expectedCloseAt);
      const updateData: Prisma.DealUncheckedUpdateInput = { ...data };

      if (statusChanged && nextStatus) {
        if (CLOSED_STATUSES.has(nextStatus)) updateData.closedAt = new Date();
        else if (CLOSED_STATUSES.has(current.status)) updateData.closedAt = null;
      }

      await tx.deal.update({ where: { id: current.id }, data: updateData });

      if (statusChanged && nextStatus) {
        await tx.dealOutcomeEvent.create({
          data: {
            dealId: current.id,
            tenantId,
            fromStatus: current.status,
            toStatus: nextStatus,
            outcomeAmount: (data.value as Prisma.Decimal | number | string | undefined) ?? current.value,
            currencyCode: data.currencyCode === undefined ? current.currencyCode : data.currencyCode as string | null,
            actorUserId,
          },
        });
      }

      if (stageChanged && nextStageId) {
        await tx.stageMovementHistory.create({
          data: {
            dealId: current.id,
            fromStageId: current.pipelineStageId,
            toStageId: nextStageId,
            movedByUserId: actorUserId,
          },
        });
      }

      if (expectedCloseChanged) {
        await tx.dealExpectedCloseEvent.create({
          data: {
            dealId: current.id,
            tenantId,
            fromExpectedCloseAt: current.expectedCloseAt,
            toExpectedCloseAt: nextExpectedCloseAt,
            actorUserId,
          },
        });
      }
    }

    return currentDeals.length;
  });
}
