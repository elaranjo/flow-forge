import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { Conversation, Message } from '@prisma/client';
import { ConversationStatus } from '@prisma/client';
import { MessageSyncService } from './message-sync.service';
import { eventBus } from '../realtime/event-bus';
import { salesNextActionsUnassignedTotal } from '../metrics/business-metrics';

export interface ListConversationsResult {
  conversations: Array<{
    id: string;
    status: ConversationStatus;
    customerNumber: string | null;
    lastMessageAt: Date | null;
    preview: string | null;
    displayName: string;
    channel: string | null;
    agentName: string | null;
    assignee: { id: string; name: string | null } | null;
    assignedGroup: { id: string; name: string } | null;
  }>;
  total: number;
}

export interface GetConversationMessagesResult {
  messages: Message[];
  total: number;
}

@Injectable()
export class InboxService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sync: MessageSyncService,
  ) {}

  private emitConversationStatusEvent(params: {
    tenantId: string;
    conversationId: string;
    status: ConversationStatus;
    assignedTo?: { id: string; name?: string | null };
    metadata?: Record<string, any>;
  }): void {
    eventBus.emit('conversation.status', {
      eventType: 'conversation.status',
      tenantId: params.tenantId,
      conversationId: params.conversationId,
      status: params.status,
      assignedTo: params.assignedTo,
      metadata: params.metadata,
      timestamp: new Date(),
    });
  }

  /**
   * List conversations for the inbox view with minimal preview data.
   */
  async listConversations(params: {
    tenantId: string;
    status?: ConversationStatus;
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<ListConversationsResult> {
    const {
      tenantId,
      status,
      search,
      page = 1,
      pageSize = 20,
    } = params;

    const where: any = {
      tenantId,
    };

    if (status) {
      where.status = status;
    }

    if (search && search.trim().length > 0) {
      where.OR = [
        {
          customerNumber: {
            contains: search,
            mode: 'insensitive',
          },
        },
        {
          messages: {
            some: {
              content: {
                contains: search,
                mode: 'insensitive',
              },
            },
          },
        },
      ];
    }

    const [total, rows] = await Promise.all([
      this.prisma.conversation.count({ where }),
      this.prisma.conversation.findMany({
        where,
        orderBy: [
          { lastMessageAt: 'desc' },
          { createdAt: 'desc' },
        ],
        take: pageSize,
        skip: (page - 1) * pageSize,
        include: {
          assignee: { select: { id: true, name: true } },
          assignedGroup: { select: { id: true, name: true } },
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { content: true, metadata: true },
          },
          agent: {
            select: { id: true, name: true },
          },
        },
      }),
    ]);

    const conversations = rows.map((c) => {
      const lastMessage = (c.messages[0] ?? null) as { content: string | null; metadata?: any } | null;

      let customerName: string | null = null;
      let customerUsername: string | null = null;
      let channel: string | null = null;

      if (lastMessage?.metadata) {
        const meta = lastMessage.metadata as any;

        const firstName = meta.senderFirstName as string | undefined;
        const lastName = meta.senderLastName as string | undefined;
        const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();

        customerName = fullName.length > 0 ? fullName : null;
        customerUsername = (meta.senderUsername as string | undefined) ?? null;
        channel = (meta.channel as string | undefined) ?? null;
      }

      const displayName =
        customerName ||
        customerUsername ||
        c.customerNumber ||
        c.id;

      return {
        id: c.id,
        status: c.status,
        customerNumber: c.customerNumber ?? null,
        lastMessageAt: c.lastMessageAt ?? null,
        preview: lastMessage?.content ?? null,
        displayName,
        channel,
        agentName: (c as any).agent?.name ?? null,
        assignee: (c as any).assignee ?? null,
        assignedGroup: (c as any).assignedGroup ?? null,
      };
    });

    return { conversations, total };
  }

  /**
   * Get paginated messages for a conversation, validating tenant ownership.
   */
  async getConversationMessages(params: {
    tenantId: string;
    conversationId: string;
    page?: number;
    pageSize?: number;
  }): Promise<GetConversationMessagesResult> {
    const { tenantId, conversationId, pageSize = 20 } = params;

    const conversation = await this.prisma.conversation.findFirst({
      where: {
        id: conversationId,
        tenantId,
      },
      select: { id: true },
    });

    if (!conversation) {
      throw new Error('Conversation not found');
    }

    const where = {
      conversationId,
      tenantId,
    };
    // Always return the latest page of messages in ascending order.
    // This ensures the chat view shows the most recent messages even
    // when the conversation has more messages than the pageSize.

    const total = await this.prisma.message.count({ where });

    const effectivePageSize = pageSize ?? 20;
    const skip = Math.max(total - effectivePageSize, 0);

    const messages = await this.prisma.message.findMany({
      where,
      orderBy: { createdAt: 'asc' },
      take: effectivePageSize,
      skip,
    });

    return { messages, total };
  }

  /**
   * Mark an agent as taking over a conversation and switch status to PENDING.
   */
  async takeOverConversation(params: {
    tenantId: string;
    conversationId: string;
    agentId: string;
  }): Promise<void> {
    const { tenantId, conversationId, agentId } = params;

    const existing = await this.prisma.conversation.findFirst({ where: { id: conversationId, tenantId }, select: { id: true } });
    if (!existing) throw new Error('Conversation not found');
    const user = await this.prisma.user.findFirst({ where: { id: agentId, tenantId }, select: { id: true } });
    if (!user) throw new Error('Assignee not found in tenant');

    await this.sync.recordAgentTakeover({ tenantId, conversationId, agentId });
    await this.prisma.$transaction(async (transaction) => {
      await transaction.conversation.update({
        where: { id: conversationId },
        data: { controlMode: 'HUMAN', assigneeId: agentId, status: ConversationStatus.PENDING },
      });
      const sequenceRuns = await transaction.salesSequenceExecution.findMany({
        where: { tenantId, conversationId, status: { in: ['QUEUED', 'RUNNING', 'PAUSED'] } },
        select: { id: true, temporalWorkflowId: true },
      });
      if (!sequenceRuns.length) return;
      await transaction.salesSequenceExecution.updateMany({
        where: { id: { in: sequenceRuns.map((run) => run.id) }, status: { in: ['QUEUED', 'RUNNING', 'PAUSED'] } },
        data: { status: 'CANCELLED', stopReason: 'HUMAN_HANDOFF', completedAt: new Date() },
      });
      for (const run of sequenceRuns) {
        if (!run.temporalWorkflowId) continue;
        const idempotencyKey = `${tenantId}:${run.id}:human-handoff:cancel`;
        await transaction.temporalCommand.upsert({
          where: { idempotencyKey },
          create: { tenantId, workflowId: run.temporalWorkflowId, commandType: 'SIGNAL', signalName: 'cancelSalesSequence', payload: { args: [] }, idempotencyKey },
          update: {},
        });
      }
    });
    await (this.prisma as any).nextAction.upsert({
      where: { tenantId_sourceKey: { tenantId, sourceKey: `conversation-handoff:${conversationId}` } },
      create: { tenantId, sourceKey: `conversation-handoff:${conversationId}`, sourceType: 'CONVERSATION_HANDOFF', sourceId: conversationId, conversationId, assigneeId: agentId, title: 'Responder à conversa encaminhada', description: 'O agente virtual solicitou atendimento humano.', priority: 100, priorityReason: { reason: 'human_handoff' }, dueAt: new Date() },
      update: { status: 'OPEN', assigneeId: agentId, dueAt: new Date(), completedAt: null },
    });

    this.emitConversationStatusEvent({
      tenantId,
      conversationId,
      status: ConversationStatus.PENDING,
      assignedTo: agentId ? { id: agentId } : undefined,
      metadata: { handover: true },
    });
  }

  /**
   * Mark that an agent released a conversation and set status back to OPEN.
   */
  async releaseConversation(params: {
    tenantId: string;
    conversationId: string;
    agentId: string;
  }): Promise<void> {
    const { tenantId, conversationId, agentId } = params;

    const existing = await this.prisma.conversation.findFirst({ where: { id: conversationId, tenantId }, select: { id: true } });
    if (!existing) throw new Error('Conversation not found');
    await this.sync.recordAgentRelease({ tenantId, conversationId, agentId });

    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: {
        status: ConversationStatus.OPEN,
        controlMode: 'BOT',
        assigneeId: null,
      },
    });
    await (this.prisma as any).nextAction.updateMany({
      where: { tenantId, sourceKey: `conversation-handoff:${conversationId}`, status: 'OPEN' },
      data: { status: 'DONE', completedAt: new Date() },
    });

    this.emitConversationStatusEvent({
      tenantId,
      conversationId,
      status: ConversationStatus.OPEN,
      metadata: { handover: false },
    });
  }

  /**
   * Close a conversation and optionally end any active agent sessions.
   */
  async closeConversation(params: {
    tenantId: string;
    conversationId: string;
  }): Promise<void> {
    const { tenantId, conversationId } = params;

    const existing = await this.prisma.conversation.findFirst({ where: { id: conversationId, tenantId }, select: { id: true } });
    if (!existing) throw new Error('Conversation not found');
    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: {
        status: ConversationStatus.CLOSED,
      },
    });
    await (this.prisma as any).nextAction.updateMany({
      where: { tenantId, sourceKey: `conversation-handoff:${conversationId}`, status: 'OPEN' },
      data: { status: 'DONE', completedAt: new Date() },
    });

    this.emitConversationStatusEvent({
      tenantId,
      conversationId,
      status: ConversationStatus.CLOSED,
      metadata: { handover: false },
    });

    // End any active agent sessions for this conversation
    await this.prisma.agentSession.updateMany({
      where: {
        tenantId,
        conversationId,
        endedAt: null,
      },
      data: {
        endedAt: new Date(),
      },
    });
  }

  /**
   * Transfer conversation from Omnichannel to AI after 24h of inactivity.
   */
  async handoverToAI(params: {
    tenantId: string;
    conversationId: string;
  }): Promise<void> {
    const { tenantId, conversationId } = params;

    const conversation = await this.prisma.conversation.findFirst({
      where: {
        id: conversationId,
        tenantId,
      },
      select: {
        lastMessageAt: true,
        status: true,
      },
    });

    if (!conversation) {
      throw new Error('Conversation not found');
    }

    const now = new Date();
    const lastMessageAt = conversation.lastMessageAt || new Date(0);
    const hoursSinceLastMessage = (now.getTime() - lastMessageAt.getTime()) / (1000 * 60 * 60);

    if (hoursSinceLastMessage < 24) {
      return;
    }

    await this.prisma.agentSession.updateMany({
      where: {
        tenantId,
        conversationId,
        endedAt: null,
      },
      data: {
        endedAt: now,
      },
    });

    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: {
        status: ConversationStatus.OPEN,
        controlMode: 'BOT',
        assigneeId: null,
      },
    });

    this.emitConversationStatusEvent({
      tenantId,
      conversationId,
      status: ConversationStatus.OPEN,
      metadata: { 
        handover: true,
        handoverType: 'omnichannel-to-ai',
        reason: 'Inactivity for more than 24 hours',
      },
    });
  }

  async listNextActions(params: { tenantId: string; userId: string; limit?: number; canManage?: boolean }) {
    const memberships = params.canManage
      ? []
      : await (this.prisma as any).userGroupMember.findMany({ where: { userId: params.userId, group: { tenantId: params.tenantId } }, select: { groupId: true } });
    const groupIds = memberships.map((membership: { groupId: string }) => membership.groupId);
    const [actions, tasks] = await Promise.all([
      (this.prisma as any).nextAction.findMany({
      where: { tenantId: params.tenantId, status: { in: ['OPEN', 'SNOOZED'] }, AND: [...(params.canManage ? [] : [{ OR: [{ assigneeId: params.userId }, { assigneeId: null, assignedGroupId: null }, ...(groupIds.length ? [{ assignedGroupId: { in: groupIds } }] : [])] }]), { OR: [{ snoozedUntil: null }, { snoozedUntil: { lte: new Date() } }] }] },
      include: { assignee: { select: { id: true, name: true, email: true } }, conversation: { select: { id: true, customerNumber: true, status: true, controlMode: true, assignedGroup: { select: { id: true, name: true } } } }, assignedGroup: { select: { id: true, name: true } }, lead: { select: { id: true, name: true } }, deal: { select: { id: true, title: true } }, thread: { select: { id: true, subject: true } } },
      orderBy: [{ priority: 'desc' }, { dueAt: 'asc' }, { createdAt: 'asc' }],
      take: Math.min((params.limit ?? 50) * 2, 200),
      }),
      (this.prisma as any).task.findMany({
        where: { tenantId: params.tenantId, status: { in: ['TODO', 'IN_PROGRESS', 'BLOCKED'] }, AND: [...(params.canManage ? [] : [{ OR: [{ assigneeId: params.userId }, { assigneeId: null }] }]), { OR: [{ snoozedUntil: null }, { snoozedUntil: { lte: new Date() } }] }] },
        include: { assignee: { select: { id: true, name: true, email: true } }, lead: { select: { id: true, name: true } }, deal: { select: { id: true, title: true } } },
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
        take: Math.min(params.limit ?? 50, 100),
      }),
    ]);
    const taskActions = tasks.map((task: any) => {
      const priority = ({ URGENT: 90, HIGH: 70, MEDIUM: 50, LOW: 30 } as Record<string, number>)[task.priority ?? 'MEDIUM'] ?? 50;
      return { id: `task:${task.id}`, sourceType: 'TASK', sourceId: task.id, tenantId: task.tenantId, title: task.title, description: task.description, status: task.status, priority, priorityReason: { reason: 'task_priority', urgency: task.priority ?? 'MEDIUM', overdue: Boolean(task.dueDate && task.dueDate < new Date()) }, dueAt: task.dueDate, createdAt: task.createdAt, assigneeId: task.assigneeId, assignee: task.assignee, assignedGroup: null, lead: task.lead, deal: task.deal, conversation: null, thread: null };
    });
    const combined = [...actions, ...taskActions].map((action: any) => {
      const dueAt = action.dueAt ? new Date(action.dueAt).getTime() : Number.POSITIVE_INFINITY;
      const ageDays = Math.max(0, (Date.now() - new Date(action.createdAt).getTime()) / 86_400_000);
      const overdue = Number.isFinite(dueAt) && dueAt < Date.now();
      const agingBoost = Math.min(30, Math.floor(ageDays / 2));
      const bucket = action.sourceType === 'CONVERSATION_HANDOFF' ? 4 : action.sourceType === 'EMAIL_REPLY' ? 3 : action.sourceType === 'SEQUENCE_REVIEW' ? 2 : action.sourceType === 'TASK' ? 1 : 0;
      const sortScore = bucket * 1_000_000 + (overdue ? 1_000 : 0) + Number(action.priority ?? 0) + agingBoost;
      return { ...action, sortScore, priorityReason: { ...(typeof action.priorityReason === 'object' && action.priorityReason ? action.priorityReason : {}), due: overdue ? 'overdue' : Number.isFinite(dueAt) ? 'upcoming' : 'no_due_date', agingDays: Math.floor(ageDays), priorityBase: action.priority ?? 0, priorityBoost: (overdue ? 1_000 : 0) + agingBoost } };
    });
    combined.sort((a: any, b: any) => b.sortScore - a.sortScore || ((a.dueAt ? new Date(a.dueAt).getTime() : Number.POSITIVE_INFINITY) - (b.dueAt ? new Date(b.dueAt).getTime() : Number.POSITIVE_INFINITY)) || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || String(a.id).localeCompare(String(b.id)));
    const result = combined.slice(0, Math.min(params.limit ?? 50, 100)).map(({ sortScore: _sortScore, ...action }: any) => action);
    const unassignedCount = result.filter((action: any) => !action.assigneeId && !action.assignedGroupId).length;
    if (unassignedCount) salesNextActionsUnassignedTotal.add(unassignedCount, { scope: params.canManage ? 'manager' : 'seller' });
    return result;
  }

  async updateNextAction(params: { tenantId: string; userId: string; actionId: string; operation: 'complete' | 'snooze' | 'assign'; dueAt?: Date; assigneeId?: string; groupId?: string; canManage?: boolean }) {
    if (params.operation === 'snooze' && !params.dueAt) throw new Error('A due date is required to snooze an action');
    if (params.operation === 'assign' && !params.assigneeId && !params.groupId) throw new Error('Choose a user or a team to assign this action');
    if (params.actionId.startsWith('task:')) {
      const taskId = params.actionId.slice('task:'.length);
      const task = await (this.prisma as any).task.findFirst({ where: { id: taskId, tenantId: params.tenantId }, select: { id: true, assigneeId: true } });
      if (!task) throw new Error('Task not found');
      if (task.assigneeId && task.assigneeId !== params.userId && !params.canManage) throw new Error('Task is assigned to another user');
      if (params.operation === 'assign') {
        if (params.groupId) throw new Error('CRM tasks can only be assigned to a user');
        if (!params.assigneeId) throw new Error('Choose an assignee');
        const user = await this.prisma.user.findFirst({ where: { id: params.assigneeId, tenantId: params.tenantId }, select: { id: true } });
        if (!user) throw new Error('Assignee not found in tenant');
      }
      const data = params.operation === 'complete' ? { status: 'DONE', snoozedUntil: null } : params.operation === 'snooze' ? { snoozedUntil: params.dueAt } : { assigneeId: params.assigneeId };
      return (this.prisma as any).task.update({ where: { id: task.id }, data });
    }
    const action = await (this.prisma as any).nextAction.findFirst({ where: { id: params.actionId, tenantId: params.tenantId }, select: { id: true, assigneeId: true, conversationId: true, sourceKey: true } });
    if (!action) throw new Error('Next action not found');
    if (action.assigneeId && action.assigneeId !== params.userId && !params.canManage) throw new Error('Next action is assigned to another user');
    if (params.operation === 'assign' && params.assigneeId && params.groupId) throw new Error('Choose a user or a team, not both');
    if (params.operation === 'assign' && params.assigneeId) {
      const user = await this.prisma.user.findFirst({ where: { id: params.assigneeId, tenantId: params.tenantId }, select: { id: true } });
      if (!user) throw new Error('Assignee not found in tenant');
    }
    if (params.operation === 'assign' && params.groupId) {
      const group = await (this.prisma as any).userGroup.findFirst({ where: { id: params.groupId, tenantId: params.tenantId }, select: { id: true } });
      if (!group) throw new Error('Assignment group not found in tenant');
    }
    const data = params.operation === 'complete'
      ? { status: 'DONE', completedAt: new Date() }
      : params.operation === 'snooze'
        ? { status: 'SNOOZED', snoozedUntil: params.dueAt }
        : { assigneeId: params.assigneeId ?? null, assignedGroupId: params.groupId ?? null };
    return (this.prisma as any).nextAction.update({ where: { id: action.id }, data });
  }
}

export const createInboxService = (
  prisma: PrismaService,
  sync: MessageSyncService,
): InboxService => new InboxService(prisma, sync);
