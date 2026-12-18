import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TRPCError } from '@trpc/server';
import { PrismaService } from '../../prisma/prisma.service';

export type TimelineEntityType = 'CONTACT' | 'COMPANY';

export interface RecordTimelineEntryInput {
  tenantId: string;
  sourceType: string;
  sourceId: string;
  eventType: string;
  occurredAt: Date;
  actorUserId?: string | null;
  channel?: string | null;
  contactId?: string | null;
  companyId?: string | null;
  leadId?: string | null;
  dealId?: string | null;
  metadata?: Record<string, unknown> | null;
}

@Injectable()
export class CustomerTimelineService {
  constructor(private readonly prisma: PrismaService) {}

  async recordMessageEvent(params: { tenantId: string; messageId: string; conversationId: string; sender: string; senderId?: string | null; occurredAt: Date }): Promise<void> {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: params.conversationId, tenantId: params.tenantId },
      select: { contactId: true, leadId: true, dealId: true, metadata: true },
    });
    if (!conversation) return;
    const [contact, lead, deal] = await Promise.all([
      conversation.contactId ? this.prisma.contact.findFirst({ where: { id: conversation.contactId, tenantId: params.tenantId }, select: { id: true, companyId: true } }) : null,
      conversation.leadId ? this.prisma.lead.findFirst({ where: { id: conversation.leadId, tenantId: params.tenantId }, select: { id: true, companyId: true, contactId: true } }) : null,
      conversation.dealId ? this.prisma.deal.findFirst({ where: { id: conversation.dealId, tenantId: params.tenantId }, select: { id: true, companyId: true, contactId: true, leadId: true } }) : null,
    ]);
    const leadId = lead?.id ?? deal?.leadId ?? null;
    const linkedLead = lead ?? (leadId ? await this.prisma.lead.findFirst({ where: { id: leadId, tenantId: params.tenantId }, select: { id: true, companyId: true, contactId: true } }) : null);
    const contactId = contact?.id ?? deal?.contactId ?? linkedLead?.contactId ?? null;
    const linkedContact = contact ?? (contactId ? await this.prisma.contact.findFirst({ where: { id: contactId, tenantId: params.tenantId }, select: { id: true, companyId: true } }) : null);
    await this.record({ tenantId: params.tenantId, sourceType: 'MESSAGE', sourceId: params.messageId,
      eventType: `message_${params.sender.toLowerCase()}`, occurredAt: params.occurredAt, actorUserId: params.senderId,
      channel: (conversation.metadata as { channel?: string } | null)?.channel ?? null,
      contactId: linkedContact?.id ?? null, companyId: deal?.companyId ?? lead?.companyId ?? linkedContact?.companyId ?? null,
      leadId: linkedLead?.id ?? null, dealId: deal?.id ?? null,
      metadata: { sender: params.sender, conversationId: params.conversationId } });
  }

  async recordDealHistory(tenantId: string, dealId: string): Promise<void> {
    const deal = await this.prisma.deal.findFirst({ where: { id: dealId, tenantId }, select: { id: true, companyId: true, contactId: true, leadId: true } });
    if (!deal) return;
    const [stages, outcomes, expectedCloses, conversions] = await Promise.all([
      this.prisma.stageMovementHistory.findMany({ where: { dealId, deal: { tenantId } }, select: { id: true, movedByUserId: true, createdAt: true } }),
      this.prisma.dealOutcomeEvent.findMany({ where: { dealId, tenantId }, select: { id: true, actorUserId: true, toStatus: true, occurredAt: true } }),
      this.prisma.dealExpectedCloseEvent.findMany({ where: { dealId, tenantId }, select: { id: true, actorUserId: true, fromExpectedCloseAt: true, toExpectedCloseAt: true, occurredAt: true } }),
      this.prisma.leadConversionEvent.findMany({ where: { dealId, tenantId }, select: { id: true, leadId: true, actorUserId: true, convertedAt: true } }),
    ]);
    const attribution = { dealId: deal.id, companyId: deal.companyId, contactId: deal.contactId, leadId: deal.leadId };
    await Promise.all([
      ...stages.map((event) => this.record({ tenantId, sourceType: 'DEAL_STAGE', sourceId: event.id, eventType: 'deal_stage_changed', occurredAt: event.createdAt, actorUserId: event.movedByUserId, ...attribution })),
      ...outcomes.map((event) => this.record({ tenantId, sourceType: 'DEAL_OUTCOME', sourceId: String(event.id), eventType: `deal_${event.toStatus.toLowerCase()}`, occurredAt: event.occurredAt, actorUserId: event.actorUserId, ...attribution })),
      ...expectedCloses.map((event) => this.record({ tenantId, sourceType: 'DEAL_EXPECTED_CLOSE', sourceId: String(event.id), eventType: 'deal_expected_close_changed', occurredAt: event.occurredAt, actorUserId: event.actorUserId, ...attribution, metadata: { from: event.fromExpectedCloseAt?.toISOString() ?? null, to: event.toExpectedCloseAt?.toISOString() ?? null } })),
      ...conversions.map((event) => this.record({ tenantId, sourceType: 'LEAD_CONVERSION', sourceId: String(event.id), eventType: 'lead_converted', occurredAt: event.convertedAt, actorUserId: event.actorUserId, ...attribution, leadId: event.leadId })),
    ]);
  }

  async record(input: RecordTimelineEntryInput) {
    const sourceEventKey = `${input.sourceType}:${input.sourceId}`;
    const data = {
      tenantId: input.tenantId,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      sourceEventKey,
      eventType: input.eventType,
      occurredAt: input.occurredAt,
      actorUserId: input.actorUserId ?? null,
      channel: input.channel ?? null,
      contactId: input.contactId ?? null,
      companyId: input.companyId ?? null,
      leadId: input.leadId ?? null,
      dealId: input.dealId ?? null,
      metadata: input.metadata === undefined ? undefined : input.metadata as Prisma.InputJsonValue,
    };
    return this.prisma.customerTimelineEntry.upsert({
      where: { tenantId_sourceEventKey: { tenantId: input.tenantId, sourceEventKey } },
      create: data,
      update: {},
    });
  }

  async list(params: {
    tenantId: string;
    entityType: TimelineEntityType;
    entityId: string;
    cursor?: string;
    limit: number;
  }) {
    const { tenantId, entityType, entityId, cursor, limit } = params;
    const entity = entityType === 'CONTACT'
      ? await this.prisma.contact.findFirst({ where: { id: entityId, tenantId }, select: { id: true } })
      : await this.prisma.company.findFirst({ where: { id: entityId, tenantId }, select: { id: true } });
    if (!entity) throw new TRPCError({ code: 'NOT_FOUND', message: 'CRM entity not found' });

    await this.reconcileEntity(tenantId, entityType, entityId);

    let entityFilter: Prisma.CustomerTimelineEntryWhereInput;
    if (entityType === 'CONTACT') {
      entityFilter = { contactId: entityId };
    } else {
      const [leads, deals] = await Promise.all([
        this.prisma.lead.findMany({ where: { tenantId, companyId: entityId }, select: { id: true } }),
        this.prisma.deal.findMany({ where: { tenantId, companyId: entityId }, select: { id: true } }),
      ]);
      entityFilter = { OR: [
        { companyId: entityId },
        ...(leads.length ? [{ leadId: { in: leads.map((item) => item.id) } }] : []),
        ...(deals.length ? [{ dealId: { in: deals.map((item) => item.id) } }] : []),
      ] };
    }
    const cursorEntry = cursor
      ? await this.prisma.customerTimelineEntry.findFirst({ where: { id: cursor, tenantId, ...entityFilter }, select: { id: true, occurredAt: true } })
      : null;
    if (cursor && !cursorEntry) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Timeline cursor is invalid for this entity' });

    const entries = await this.prisma.customerTimelineEntry.findMany({
      where: {
        tenantId,
        ...entityFilter,
        ...(cursorEntry ? { OR: [
          { occurredAt: { lt: cursorEntry.occurredAt } },
          { occurredAt: cursorEntry.occurredAt, id: { lt: cursorEntry.id } },
        ] } : {}),
      },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const hasMore = entries.length > limit;
    const page = hasMore ? entries.slice(0, limit) : entries;
    const visiblePage = await this.filterMissingSources(tenantId, page);
    const actorIds = [...new Set(visiblePage.map((entry) => entry.actorUserId).filter((id): id is string => !!id))];
    const actors = actorIds.length
      ? await this.prisma.user.findMany({ where: { tenantId, id: { in: actorIds } }, select: { id: true, name: true, email: true } })
      : [];
    const actorById = new Map(actors.map((actor) => [actor.id, actor]));
    const relatedIds = [...new Set(visiblePage.flatMap((entry) => [entry.contactId, entry.leadId, entry.dealId]).filter((id): id is string => !!id))];
    const [contacts, leads, deals] = await Promise.all([
      this.prisma.contact.findMany({ where: { tenantId, id: { in: relatedIds } }, select: { id: true, name: true } }),
      this.prisma.lead.findMany({ where: { tenantId, id: { in: relatedIds } }, select: { id: true, name: true } }),
      this.prisma.deal.findMany({ where: { tenantId, id: { in: relatedIds } }, select: { id: true, title: true } }),
    ]);
    const entityNames = new Map<string, string>([
      ...contacts.map((item) => [item.id, item.name] as [string, string]),
      ...leads.map((item) => [item.id, item.name] as [string, string]),
      ...deals.map((item) => [item.id, item.title] as [string, string]),
    ]);
    return {
      items: visiblePage.map((entry) => ({
        id: entry.id,
        action: entry.eventType,
        eventType: entry.eventType,
        createdAt: entry.occurredAt,
        occurredAt: entry.occurredAt,
        actor: entry.actorUserId ? actorById.get(entry.actorUserId) ?? null : null,
        user: entry.actorUserId ? actorById.get(entry.actorUserId) ?? null : null,
        channel: entry.channel,
        source: { type: entry.sourceType, id: entry.sourceId },
        sourcePath: this.sourcePath(entry.sourceType, entry.sourceId, entry.metadata, entry.contactId, entry.companyId, entry.dealId, entry.leadId),
        relatedEntity: entry.contactId || entry.leadId || entry.dealId
          ? { id: entry.contactId ?? entry.leadId ?? entry.dealId!, name: entityNames.get(entry.contactId ?? entry.leadId ?? entry.dealId!) ?? null }
          : null,
        metadata: entry.metadata,
      })),
      nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
      hasMore,
    };
  }

  private async filterMissingSources<T extends { sourceType: string; sourceId: string; tenantId: string }>(tenantId: string, entries: T[]): Promise<T[]> {
    if (!entries.length) return entries;
    const idsFor = (type: string) => [...new Set(entries.filter((entry) => entry.sourceType === type).map((entry) => entry.sourceId))];
    const taskIds = [...new Set([...idsFor('TASK'), ...idsFor('TASK_UPDATE').map((id) => id.split(':')[0])])];
    const [activities, tasks, messages, emails, legacyEmails, meetings, stages, outcomes, closeEvents, conversions, leads, deals, companies, contacts] = await Promise.all([
      idsFor('ACTIVITY').length ? this.prisma.activityLog.findMany({ where: { tenantId, id: { in: idsFor('ACTIVITY') } }, select: { id: true } }) : [],
      taskIds.length ? this.prisma.task.findMany({ where: { tenantId, id: { in: taskIds } }, select: { id: true } }) : [],
      idsFor('MESSAGE').length ? this.prisma.message.findMany({ where: { tenantId, id: { in: idsFor('MESSAGE') } }, select: { id: true } }) : [],
      idsFor('EMAIL').length ? this.prisma.emailMessage.findMany({ where: { tenantId, id: { in: idsFor('EMAIL') } }, select: { id: true } }) : [],
      idsFor('LEGACY_EMAIL').length ? this.prisma.email.findMany({ where: { tenantId, id: { in: idsFor('LEGACY_EMAIL') } }, select: { id: true } }) : [],
      idsFor('MEETING').length ? this.prisma.calendarBooking.findMany({ where: { tenantId, id: { in: idsFor('MEETING') } }, select: { id: true } }) : [],
      idsFor('DEAL_STAGE').length ? this.prisma.stageMovementHistory.findMany({ where: { id: { in: idsFor('DEAL_STAGE') }, deal: { tenantId } }, select: { id: true } }) : [],
      idsFor('DEAL_OUTCOME').length ? this.prisma.dealOutcomeEvent.findMany({ where: { id: { in: idsFor('DEAL_OUTCOME').map((id) => BigInt(id)) }, tenantId }, select: { id: true } }) : [],
      idsFor('DEAL_EXPECTED_CLOSE').length ? this.prisma.dealExpectedCloseEvent.findMany({ where: { id: { in: idsFor('DEAL_EXPECTED_CLOSE').map((id) => BigInt(id)) }, tenantId }, select: { id: true } }) : [],
      idsFor('LEAD_CONVERSION').length ? this.prisma.leadConversionEvent.findMany({ where: { id: { in: idsFor('LEAD_CONVERSION').map((id) => BigInt(id)) }, tenantId }, select: { id: true } }) : [],
      idsFor('LEAD').length ? this.prisma.lead.findMany({ where: { tenantId, id: { in: idsFor('LEAD') } }, select: { id: true } }) : [],
      idsFor('DEAL').length ? this.prisma.deal.findMany({ where: { tenantId, id: { in: idsFor('DEAL') } }, select: { id: true } }) : [],
      idsFor('COMPANY').length ? this.prisma.company.findMany({ where: { tenantId, id: { in: idsFor('COMPANY') } }, select: { id: true } }) : [],
      idsFor('CONTACT').length ? this.prisma.contact.findMany({ where: { tenantId, id: { in: idsFor('CONTACT') } }, select: { id: true } }) : [],
    ]);
    const existingByType = new Map<string, Set<string>>([
      ['ACTIVITY', new Set(activities.map((item) => String(item.id)))],
      ['TASK', new Set(tasks.map((item) => String(item.id)))], ['TASK_UPDATE', new Set(tasks.map((item) => String(item.id)))],
      ['MESSAGE', new Set(messages.map((item) => String(item.id)))], ['EMAIL', new Set(emails.map((item) => String(item.id)))],
      ['LEGACY_EMAIL', new Set(legacyEmails.map((item) => String(item.id)))], ['MEETING', new Set(meetings.map((item) => String(item.id)))],
      ['DEAL_STAGE', new Set(stages.map((item) => String(item.id)))], ['DEAL_OUTCOME', new Set(outcomes.map((item) => String(item.id)))],
      ['DEAL_EXPECTED_CLOSE', new Set(closeEvents.map((item) => String(item.id)))], ['LEAD_CONVERSION', new Set(conversions.map((item) => String(item.id)))],
      ['LEAD', new Set(leads.map((item) => String(item.id)))], ['DEAL', new Set(deals.map((item) => String(item.id)))],
      ['COMPANY', new Set(companies.map((item) => String(item.id)))], ['CONTACT', new Set(contacts.map((item) => String(item.id)))],
    ]);
    return entries.filter((entry) => existingByType.get(entry.sourceType)?.has(entry.sourceType === 'TASK_UPDATE' ? entry.sourceId.split(':')[0] : entry.sourceId) ?? false);
  }

  private async reconcileEntity(tenantId: string, entityType: TimelineEntityType, entityId: string): Promise<void> {
    const [contactIds, companyLeads, companyDeals] = entityType === 'CONTACT'
      ? [[entityId], [], []] as [string[], string[], string[]]
      : await Promise.all([
          this.prisma.contact.findMany({ where: { tenantId, companyId: entityId }, select: { id: true } }).then((rows) => rows.map((row) => row.id)),
          this.prisma.lead.findMany({ where: { tenantId, companyId: entityId }, select: { id: true } }).then((rows) => rows.map((row) => row.id)),
          this.prisma.deal.findMany({ where: { tenantId, companyId: entityId }, select: { id: true } }).then((rows) => rows.map((row) => row.id)),
        ]);
    const leadIds = entityType === 'CONTACT'
      ? (await this.prisma.lead.findMany({ where: { tenantId, contactId: entityId }, select: { id: true } })).map((row) => row.id)
      : companyLeads;
    const dealIds = entityType === 'CONTACT'
      ? (await this.prisma.deal.findMany({ where: { tenantId, OR: [
          { contactId: entityId },
          ...(leadIds.length ? [{ leadId: { in: leadIds } }] : []),
        ] }, select: { id: true } })).map((row) => row.id)
      : [...new Set([...companyDeals, ...(companyLeads.length
          ? (await this.prisma.deal.findMany({ where: { tenantId, leadId: { in: companyLeads } }, select: { id: true } })).map((row) => row.id)
          : [])])];
    const logs = await this.prisma.activityLog.findMany({
      where: { tenantId, OR: [
        ...(entityType === 'COMPANY' ? [{ entityType: 'COMPANY' as const, entityId }] : [{ entityType: 'CONTACT' as const, entityId }]),
        ...(leadIds.length ? [{ entityType: 'LEAD' as const, entityId: { in: leadIds } }] : []),
        ...(dealIds.length ? [{ entityType: 'DEAL' as const, entityId: { in: dealIds } }] : []),
      ] },
      select: { id: true, entityType: true, entityId: true, action: true, metadata: true, userId: true, createdAt: true },
    });
    const [leads, deals] = await Promise.all([
      leadIds.length ? this.prisma.lead.findMany({ where: { tenantId, id: { in: leadIds } }, select: { id: true, contactId: true, companyId: true } }) : [],
      dealIds.length ? this.prisma.deal.findMany({ where: { tenantId, id: { in: dealIds } }, select: { id: true, contactId: true, companyId: true, leadId: true } }) : [],
    ]);
    const leadById = new Map<string, any>(leads.map((row) => [row.id, row] as [string, any]));
    const dealById = new Map<string, any>(deals.map((row) => [row.id, row] as [string, any]));
    for (const log of logs) {
      const lead = log.entityType === 'LEAD' ? leadById.get(log.entityId) : null;
      const deal = log.entityType === 'DEAL' ? dealById.get(log.entityId) : null;
      await this.record({
        tenantId,
        sourceType: 'ACTIVITY',
        sourceId: log.id,
        eventType: log.action,
        occurredAt: log.createdAt,
        actorUserId: log.userId,
        ...(log.entityType === 'CONTACT' ? { contactId: log.entityId } : {}),
        ...(log.entityType === 'COMPANY' ? { companyId: log.entityId } : {}),
        ...(lead ? { leadId: lead.id, contactId: lead.contactId, companyId: lead.companyId } : {}),
        ...(deal ? { dealId: deal.id, leadId: deal.leadId, contactId: deal.contactId, companyId: deal.companyId } : {}),
        metadata: log.metadata as Record<string, unknown> | null,
      });
    }

    const [tasks, conversations] = await Promise.all([
      this.prisma.task.findMany({ where: { tenantId, OR: [
        ...(leadIds.length ? [{ leadId: { in: leadIds } }] : []),
        ...(dealIds.length ? [{ dealId: { in: dealIds } }] : []),
      ] }, select: { id: true, title: true, status: true, createdAt: true, updatedAt: true, assigneeId: true, leadId: true, dealId: true } }),
      this.prisma.conversation.findMany({ where: { tenantId, OR: [
        ...(contactIds.length ? [{ contactId: { in: contactIds } }] : []),
        ...(leadIds.length ? [{ leadId: { in: leadIds } }] : []),
        ...(dealIds.length ? [{ dealId: { in: dealIds } }] : []),
      ] }, select: { id: true, contactId: true, leadId: true, dealId: true, metadata: true, createdAt: true, messages: { select: { id: true, sender: true, senderId: true, createdAt: true }, orderBy: { createdAt: 'asc' } } } }),
    ]);
    for (const task of tasks) {
      const lead = task.leadId ? leadById.get(task.leadId) : null;
      const deal = task.dealId ? dealById.get(task.dealId) : null;
      await this.record({ tenantId, sourceType: 'TASK', sourceId: task.id, eventType: 'task_created', occurredAt: task.createdAt, actorUserId: task.assigneeId,
        leadId: task.leadId, dealId: task.dealId, contactId: deal?.contactId ?? lead?.contactId,
        companyId: deal?.companyId ?? lead?.companyId, metadata: { title: task.title } });
      if (task.updatedAt > task.createdAt) {
        await this.record({ tenantId, sourceType: 'TASK_UPDATE', sourceId: `${task.id}:${task.updatedAt.toISOString()}`, eventType: 'task_updated', occurredAt: task.updatedAt, actorUserId: task.assigneeId,
          leadId: task.leadId, dealId: task.dealId, contactId: deal?.contactId ?? lead?.contactId,
          companyId: deal?.companyId ?? lead?.companyId, metadata: { title: task.title, status: task.status } });
      }
    }
    for (const conversation of conversations) {
      const lead = conversation.leadId ? leadById.get(conversation.leadId) : null;
      const deal = conversation.dealId ? dealById.get(conversation.dealId) : null;
      for (const message of conversation.messages) {
        await this.record({
          tenantId, sourceType: 'MESSAGE', sourceId: message.id, eventType: `message_${message.sender.toLowerCase()}`,
          occurredAt: message.createdAt, actorUserId: message.senderId,
          channel: (conversation.metadata as { channel?: string } | null)?.channel ?? null,
          contactId: conversation.contactId ?? deal?.contactId ?? lead?.contactId,
          companyId: deal?.companyId ?? lead?.companyId,
          leadId: lead?.id ?? deal?.leadId, dealId: deal?.id,
          metadata: { sender: message.sender, conversationId: conversation.id },
        });
      }
    }

    const [emailThreads, legacyEmails, bookings, stageEvents, outcomeEvents, expectedCloseEvents, conversions] = await Promise.all([
      this.prisma.emailThread.findMany({ where: { tenantId, OR: [
        ...(contactIds.length ? [{ contactId: { in: contactIds } }] : []),
        ...(leadIds.length ? [{ leadId: { in: leadIds } }] : []),
        ...(dealIds.length ? [{ dealId: { in: dealIds } }] : []),
      ] }, select: { id: true, mailboxId: true, mailbox: { select: { userId: true } }, contactId: true, leadId: true, dealId: true, messages: { select: { id: true, direction: true, sentAt: true, receivedAt: true, createdAt: true }, orderBy: { createdAt: 'asc' } } } }),
      this.prisma.email.findMany({ where: { tenantId, OR: [
        ...(leadIds.length ? [{ leadId: { in: leadIds } }] : []),
        ...(dealIds.length ? [{ dealId: { in: dealIds } }] : []),
      ] }, select: { id: true, sentAt: true, sentBy: true, leadId: true, dealId: true, status: true } }),
      this.prisma.calendarBooking.findMany({ where: { tenantId, conversationId: { in: conversations.map((item) => item.id) } }, select: { id: true, start: true, conversationId: true } }),
      dealIds.length ? this.prisma.stageMovementHistory.findMany({ where: { dealId: { in: dealIds }, deal: { tenantId } }, select: { id: true, dealId: true, movedByUserId: true, createdAt: true } }) : [],
      dealIds.length ? this.prisma.dealOutcomeEvent.findMany({ where: { tenantId, dealId: { in: dealIds } }, select: { id: true, dealId: true, actorUserId: true, toStatus: true, occurredAt: true } }) : [],
      dealIds.length ? this.prisma.dealExpectedCloseEvent.findMany({ where: { tenantId, dealId: { in: dealIds } }, select: { id: true, dealId: true, actorUserId: true, fromExpectedCloseAt: true, toExpectedCloseAt: true, occurredAt: true } }) : [],
      leadIds.length ? this.prisma.leadConversionEvent.findMany({ where: { tenantId, leadId: { in: leadIds } }, select: { id: true, leadId: true, dealId: true, actorUserId: true, convertedAt: true } }) : [],
    ]);
    for (const thread of emailThreads) {
      const lead = thread.leadId ? leadById.get(thread.leadId) : null;
      const deal = thread.dealId ? dealById.get(thread.dealId) : null;
      for (const message of thread.messages) {
        await this.record({ tenantId, sourceType: 'EMAIL', sourceId: message.id,
          eventType: `email_${message.direction.toLowerCase()}`, occurredAt: message.sentAt ?? message.receivedAt ?? message.createdAt, actorUserId: thread.mailbox.userId,
          contactId: thread.contactId ?? deal?.contactId ?? lead?.contactId, companyId: deal?.companyId ?? lead?.companyId,
          leadId: lead?.id ?? deal?.leadId, dealId: deal?.id, channel: 'EMAIL', metadata: { direction: message.direction, threadId: thread.id, mailboxId: thread.mailboxId } });
      }
    }
    for (const email of legacyEmails) {
      const lead = email.leadId ? leadById.get(email.leadId) : null;
      const deal = email.dealId ? dealById.get(email.dealId) : null;
      await this.record({ tenantId, sourceType: 'LEGACY_EMAIL', sourceId: email.id, eventType: 'email_sent', occurredAt: email.sentAt,
        actorUserId: email.sentBy, leadId: lead?.id ?? deal?.leadId, dealId: deal?.id,
        contactId: deal?.contactId ?? lead?.contactId, companyId: deal?.companyId ?? lead?.companyId, channel: 'EMAIL', metadata: { status: email.status, leadId: lead?.id, dealId: deal?.id } });
    }
    const conversationById = new Map<string, any>(conversations.map((item) => [item.id, item] as [string, any]));
    for (const booking of bookings) {
      const conversation = booking.conversationId ? conversationById.get(booking.conversationId) : null;
      if (!conversation) continue;
      const lead = conversation.leadId ? leadById.get(conversation.leadId) : null;
      const deal = conversation.dealId ? dealById.get(conversation.dealId) : null;
      await this.record({ tenantId, sourceType: 'MEETING', sourceId: booking.id, eventType: 'meeting_scheduled', occurredAt: booking.start,
        contactId: conversation.contactId ?? deal?.contactId ?? lead?.contactId, companyId: deal?.companyId ?? lead?.companyId,
        leadId: lead?.id ?? deal?.leadId, dealId: deal?.id, channel: 'CALENDAR' });
    }
    const dealFor = (id: string) => dealById.get(id);
    for (const event of stageEvents) {
      const deal = dealFor(event.dealId);
      if (deal) await this.record({ tenantId, sourceType: 'DEAL_STAGE', sourceId: event.id, eventType: 'deal_stage_changed', occurredAt: event.createdAt, actorUserId: event.movedByUserId, dealId: deal.id, leadId: deal.leadId, contactId: deal.contactId, companyId: deal.companyId });
    }
    for (const event of outcomeEvents) {
      const deal = dealFor(event.dealId);
      if (deal) await this.record({ tenantId, sourceType: 'DEAL_OUTCOME', sourceId: String(event.id), eventType: `deal_${event.toStatus.toLowerCase()}`, occurredAt: event.occurredAt, actorUserId: event.actorUserId, dealId: deal.id, leadId: deal.leadId, contactId: deal.contactId, companyId: deal.companyId });
    }
    for (const event of expectedCloseEvents) {
      const deal = dealFor(event.dealId);
      if (deal) await this.record({ tenantId, sourceType: 'DEAL_EXPECTED_CLOSE', sourceId: String(event.id), eventType: 'deal_expected_close_changed', occurredAt: event.occurredAt, actorUserId: event.actorUserId, dealId: deal.id, leadId: deal.leadId, contactId: deal.contactId, companyId: deal.companyId, metadata: { from: event.fromExpectedCloseAt?.toISOString() ?? null, to: event.toExpectedCloseAt?.toISOString() ?? null } });
    }
    for (const event of conversions) {
      const lead = leadById.get(event.leadId);
      const deal = dealById.get(event.dealId);
      if (lead) await this.record({ tenantId, sourceType: 'LEAD_CONVERSION', sourceId: String(event.id), eventType: 'lead_converted', occurredAt: event.convertedAt, actorUserId: event.actorUserId, leadId: lead.id, dealId: deal?.id, contactId: lead.contactId ?? deal?.contactId, companyId: lead.companyId ?? deal?.companyId });
    }
  }

  private sourcePath(sourceType: string, sourceId: string, metadata: unknown, contactId: string | null, companyId: string | null, dealId: string | null, leadId: string | null): string | null {
    const details = metadata && typeof metadata === 'object' ? metadata as Record<string, unknown> : {};
    if (sourceType === 'ACTIVITY') return dealId ? `/crm/deals/${dealId}` : leadId ? `/crm/leads/${leadId}` : contactId ? `/crm/contacts/${contactId}` : companyId ? `/crm/companies/${companyId}` : null;
    if (sourceType === 'MESSAGE' && typeof details.conversationId === 'string') return `/inbox?conversationId=${encodeURIComponent(details.conversationId)}`;
    if (sourceType === 'EMAIL' && typeof details.mailboxId === 'string' && typeof details.threadId === 'string') return `/settings/integrations/email?mailboxId=${encodeURIComponent(details.mailboxId)}#${encodeURIComponent(details.threadId)}`;
    if (sourceType === 'LEGACY_EMAIL') return typeof details.dealId === 'string' ? `/crm/deals/${details.dealId}` : typeof details.leadId === 'string' ? `/crm/leads/${details.leadId}` : null;
    if (sourceType === 'MEETING') return `/bookings#${encodeURIComponent(sourceId)}`;
    if (sourceType === 'TASK') return `/tasks/${sourceId}`;
    if (sourceType === 'TASK_UPDATE') return `/tasks/${sourceId.split(':')[0]}`;
    if (sourceType === 'LEAD' || sourceType === 'LEAD_CONVERSION') return `/crm/leads/${sourceType === 'LEAD_CONVERSION' && leadId ? leadId : sourceId}`;
    if (['DEAL', 'DEAL_STAGE', 'DEAL_OUTCOME', 'DEAL_EXPECTED_CLOSE'].includes(sourceType)) return `/crm/deals/${['DEAL_STAGE', 'DEAL_OUTCOME', 'DEAL_EXPECTED_CLOSE'].includes(sourceType) && dealId ? dealId : sourceId}`;
    if (sourceType === 'COMPANY') return `/crm/companies/${sourceId}`;
    if (sourceType === 'CONTACT') return `/crm/contacts/${sourceId}`;
    return null;
  }
}
