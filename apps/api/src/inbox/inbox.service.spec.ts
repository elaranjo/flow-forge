import { InboxService } from './inbox.service';
import type { PrismaService } from '../prisma/prisma.service';
import { ConversationStatus } from '@prisma/client';
import { eventBus } from '../realtime/event-bus';

const buildPrismaMock = () => {
  const mock: Record<string, any> = {
    conversation: { count: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    user: { findFirst: jest.fn() },
    nextAction: { upsert: jest.fn(), updateMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn(), update: jest.fn() },
    task: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn(), update: jest.fn() },
    userGroup: { findFirst: jest.fn() },
    userGroupMember: { findMany: jest.fn().mockResolvedValue([]) },
    salesSequenceExecution: { findMany: jest.fn().mockResolvedValue([]), updateMany: jest.fn() },
    message: { count: jest.fn(), findMany: jest.fn() },
    agentSession: { updateMany: jest.fn() },
    temporalCommand: { upsert: jest.fn().mockResolvedValue({}) },
  };
  mock.$transaction = jest.fn(async (callback: (transaction: Record<string, any>) => unknown) => callback(mock));
  return mock as unknown as PrismaService;
};

describe('InboxService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should list conversations with preview and display name', async () => {
    const prisma = buildPrismaMock();
    const sync = { recordAgentTakeover: jest.fn(), recordAgentRelease: jest.fn() };
    const service = new InboxService(prisma, sync as any);

    (prisma.conversation.count as jest.Mock).mockResolvedValue(2);
    (prisma.conversation.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'c-1',
        status: ConversationStatus.OPEN,
        customerNumber: '+551199999999',
        lastMessageAt: new Date('2025-01-01T00:00:00.000Z'),
        createdAt: new Date('2024-12-01T00:00:00.000Z'),
        messages: [
          {
            content: 'Oi',
            metadata: {
              senderFirstName: 'Ana',
              senderLastName: 'Silva',
              senderUsername: 'ana',
              channel: 'telegram',
            },
          },
        ],
      },
      {
        id: 'c-2',
        status: ConversationStatus.PENDING,
        customerNumber: '+551188888888',
        lastMessageAt: null,
        createdAt: new Date('2024-12-02T00:00:00.000Z'),
        messages: [],
      },
    ]);

    const result = await service.listConversations({
      tenantId: 't-1',
      status: ConversationStatus.OPEN,
      search: 'Ana',
      page: 1,
      pageSize: 10,
    });

    expect(prisma.conversation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: 't-1',
          status: ConversationStatus.OPEN,
          OR: expect.any(Array),
        }),
      }),
    );
    expect(result).toEqual({
      total: 2,
      conversations: [
        {
          id: 'c-1',
          status: ConversationStatus.OPEN,
          customerNumber: '+551199999999',
          lastMessageAt: new Date('2025-01-01T00:00:00.000Z'),
          preview: 'Oi',
          displayName: 'Ana Silva',
          channel: 'telegram',
          agentName: null,
          assignee: null,
          assignedGroup: null,
        },
        {
          id: 'c-2',
          status: ConversationStatus.PENDING,
          customerNumber: '+551188888888',
          lastMessageAt: null,
          preview: null,
          displayName: '+551188888888',
          channel: null,
          agentName: null,
          assignee: null,
          assignedGroup: null,
        },
      ],
    });
  });

  it('consolidates CRM tasks with replies and handoffs using tenant scope and explainable priorities', async () => {
    const prisma = buildPrismaMock() as any;
    const sync = { recordAgentTakeover: jest.fn(), recordAgentRelease: jest.fn() };
    const service = new InboxService(prisma, sync as any);
    prisma.userGroupMember.findMany.mockResolvedValue([]);
    prisma.nextAction.findMany.mockResolvedValue([{ id: 'reply-1', sourceType: 'EMAIL_REPLY', title: 'Reply to customer', priority: 95, priorityReason: { reason: 'email_reply_received' }, dueAt: new Date(Date.now() - 86_400_000), createdAt: new Date(), assigneeId: 'seller-1', assignee: null, assignedGroup: null }]);
    prisma.task.findMany.mockResolvedValue([{ id: 'task-1', tenantId: 'tenant-1', title: 'Call lead', status: 'TODO', priority: 'URGENT', dueDate: new Date(Date.now() + 86_400_000), snoozedUntil: null, createdAt: new Date(Date.now() - 5 * 86_400_000), assigneeId: 'seller-1', assignee: null, lead: { id: 'lead-1', name: 'Ana' }, deal: null }]);

    const result = await service.listNextActions({ tenantId: 'tenant-1', userId: 'seller-1', limit: 20 });

    expect(prisma.task.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ tenantId: 'tenant-1', status: { in: ['TODO', 'IN_PROGRESS', 'BLOCKED'] } }) }));
    expect(result.map((item: any) => item.id)).toEqual(['reply-1', 'task:task-1']);
    expect(result[0].priorityReason).toMatchObject({ reason: 'email_reply_received', due: 'overdue' });
    expect(result[1].priorityReason).toMatchObject({ reason: 'task_priority', urgency: 'URGENT', agingDays: 5 });
  });

  it('completes a queue task in its source record and assigns a handoff to a validated team', async () => {
    const prisma = buildPrismaMock() as any;
    const service = new InboxService(prisma, { recordAgentTakeover: jest.fn(), recordAgentRelease: jest.fn() } as any);
    prisma.task.findFirst.mockResolvedValue({ id: 'task-1', assigneeId: 'seller-1' });
    prisma.task.update.mockResolvedValue({ id: 'task-1', status: 'DONE' });

    await service.updateNextAction({ tenantId: 'tenant-1', userId: 'seller-1', actionId: 'task:task-1', operation: 'complete' });

    expect(prisma.task.update).toHaveBeenCalledWith({ where: { id: 'task-1' }, data: { status: 'DONE', snoozedUntil: null } });

    prisma.nextAction.findFirst.mockResolvedValue({ id: 'action-1', assigneeId: null, conversationId: 'conversation-1', sourceKey: 'conversation-handoff:conversation-1' });
    prisma.userGroup.findFirst.mockResolvedValue({ id: 'group-1' });
    prisma.nextAction.update.mockResolvedValue({ id: 'action-1', assignedGroupId: 'group-1' });

    await service.updateNextAction({ tenantId: 'tenant-1', userId: 'seller-1', actionId: 'action-1', operation: 'assign', groupId: 'group-1' });

    expect(prisma.userGroup.findFirst).toHaveBeenCalledWith({ where: { id: 'group-1', tenantId: 'tenant-1' }, select: { id: true } });
    expect(prisma.nextAction.update).toHaveBeenCalledWith({ where: { id: 'action-1' }, data: { assigneeId: null, assignedGroupId: 'group-1' } });
  });

  it('should throw when conversation does not exist on getConversationMessages', async () => {
    const prisma = buildPrismaMock();
    const sync = { recordAgentTakeover: jest.fn(), recordAgentRelease: jest.fn() };
    const service = new InboxService(prisma, sync as any);

    (prisma.conversation.findFirst as jest.Mock).mockResolvedValue(null);

    await expect(
      service.getConversationMessages({
        tenantId: 't-1',
        conversationId: 'c-404',
      }),
    ).rejects.toThrow('Conversation not found');
  });

  it('should return the latest page of messages ordered ascending', async () => {
    const prisma = buildPrismaMock();
    const sync = { recordAgentTakeover: jest.fn(), recordAgentRelease: jest.fn() };
    const service = new InboxService(prisma, sync as any);

    (prisma.conversation.findFirst as jest.Mock).mockResolvedValue({ id: 'c-1' });
    (prisma.message.count as jest.Mock).mockResolvedValue(5);
    (prisma.message.findMany as jest.Mock).mockResolvedValue([{ id: 'm-4' }, { id: 'm-5' }]);

    const result = await service.getConversationMessages({
      tenantId: 't-1',
      conversationId: 'c-1',
      pageSize: 2,
    });

    expect(prisma.message.findMany).toHaveBeenCalledWith({
      where: { conversationId: 'c-1', tenantId: 't-1' },
      orderBy: { createdAt: 'asc' },
      take: 2,
      skip: 3,
    });
    expect(result).toEqual({ messages: [{ id: 'm-4' }, { id: 'm-5' }], total: 5 });
  });

  it('should take over a conversation and emit status event', async () => {
    const prisma = buildPrismaMock();
    const sync = { recordAgentTakeover: jest.fn(), recordAgentRelease: jest.fn() };
    const service = new InboxService(prisma, sync as any);

    (prisma.conversation.update as jest.Mock).mockResolvedValue({});
    (prisma.conversation.findFirst as jest.Mock).mockResolvedValue({ id: 'c-2' });
    (prisma.user.findFirst as jest.Mock).mockResolvedValue({ id: 'a-1' });
    const emitSpy = jest.spyOn(eventBus, 'emit');

    await service.takeOverConversation({
      tenantId: 't-2',
      conversationId: 'c-2',
      agentId: 'a-1',
    });

    expect(sync.recordAgentTakeover).toHaveBeenCalledWith({
      tenantId: 't-2',
      conversationId: 'c-2',
      agentId: 'a-1',
    });
    expect(prisma.conversation.update).toHaveBeenCalledWith({
      where: { id: 'c-2' },
      data: { controlMode: 'HUMAN', assigneeId: 'a-1', status: ConversationStatus.PENDING },
    });
    expect(emitSpy).toHaveBeenCalledWith('conversation.status', expect.objectContaining({
      tenantId: 't-2',
      conversationId: 'c-2',
      status: ConversationStatus.PENDING,
      assignedTo: { id: 'a-1' },
      metadata: { handover: true },
    }));
  });

  it('rejects a handoff target outside the tenant without changing conversation control state', async () => {
    const prisma = buildPrismaMock();
    const sync = { recordAgentTakeover: jest.fn(), recordAgentRelease: jest.fn() };
    const service = new InboxService(prisma, sync as any);
    (prisma.conversation.findFirst as jest.Mock).mockResolvedValue({ id: 'c-2' });
    (prisma.user.findFirst as jest.Mock).mockResolvedValue(null);

    await expect(service.takeOverConversation({ tenantId: 'tenant-1', conversationId: 'c-2', agentId: 'user-from-other-tenant' }))
      .rejects.toThrow('Assignee not found in tenant');
    expect(prisma.user.findFirst).toHaveBeenCalledWith({ where: { id: 'user-from-other-tenant', tenantId: 'tenant-1' }, select: { id: true } });
    expect(prisma.conversation.update).not.toHaveBeenCalled();
    expect(sync.recordAgentTakeover).not.toHaveBeenCalled();
  });

  it('uses one idempotent next action key when handoff is repeated', async () => {
    const prisma = buildPrismaMock();
    const sync = { recordAgentTakeover: jest.fn(), recordAgentRelease: jest.fn() };
    const service = new InboxService(prisma, sync as any);
    (prisma.conversation.findFirst as jest.Mock).mockResolvedValue({ id: 'c-2' });
    (prisma.user.findFirst as jest.Mock).mockResolvedValue({ id: 'seller-1' });
    (prisma.conversation.update as jest.Mock).mockResolvedValue({});
    (prisma.nextAction.upsert as jest.Mock).mockResolvedValue({ id: 'action-1' });
    (prisma.salesSequenceExecution.findMany as jest.Mock).mockResolvedValue([{ id: 'run-1', temporalWorkflowId: 'sales-sequence-run-1' }]);

    await service.takeOverConversation({ tenantId: 'tenant-1', conversationId: 'c-2', agentId: 'seller-1' });
    await service.takeOverConversation({ tenantId: 'tenant-1', conversationId: 'c-2', agentId: 'seller-1' });

    expect(prisma.nextAction.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.nextAction.upsert).toHaveBeenNthCalledWith(2, expect.objectContaining({
      where: { tenantId_sourceKey: { tenantId: 'tenant-1', sourceKey: 'conversation-handoff:c-2' } },
    }));
    expect(prisma.temporalCommand.upsert).toHaveBeenCalledTimes(2);
    const commandUpsert = prisma.temporalCommand.upsert as jest.Mock;
    expect(commandUpsert.mock.calls[0][0].where.idempotencyKey).toBe('tenant-1:run-1:human-handoff:cancel');
    expect(commandUpsert.mock.calls[1][0].where.idempotencyKey).toBe('tenant-1:run-1:human-handoff:cancel');
  });

  it('limits group-assigned next actions to the current seller tenant memberships', async () => {
    const prisma = buildPrismaMock();
    (prisma.userGroupMember.findMany as jest.Mock).mockResolvedValue([{ groupId: 'group-1' }]);
    const service = new InboxService(prisma, { recordAgentTakeover: jest.fn(), recordAgentRelease: jest.fn() } as any);

    await service.listNextActions({ tenantId: 'tenant-1', userId: 'seller-1' });

    expect(prisma.userGroupMember.findMany).toHaveBeenCalledWith({
      where: { userId: 'seller-1', group: { tenantId: 'tenant-1' } },
      select: { groupId: true },
    });
    expect(prisma.nextAction.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        AND: expect.arrayContaining([
          { OR: expect.arrayContaining([{ assignedGroupId: { in: ['group-1'] } }]) },
        ]),
      }),
    }));
  });

  it('should release a conversation and emit status event', async () => {
    const prisma = buildPrismaMock();
    const sync = { recordAgentTakeover: jest.fn(), recordAgentRelease: jest.fn() };
    const service = new InboxService(prisma, sync as any);

    (prisma.conversation.update as jest.Mock).mockResolvedValue({});
    (prisma.conversation.findFirst as jest.Mock).mockResolvedValue({ id: 'c-3' });
    const emitSpy = jest.spyOn(eventBus, 'emit');

    await service.releaseConversation({
      tenantId: 't-3',
      conversationId: 'c-3',
      agentId: 'a-2',
    });

    expect(sync.recordAgentRelease).toHaveBeenCalledWith({
      tenantId: 't-3',
      conversationId: 'c-3',
      agentId: 'a-2',
    });
    expect(prisma.conversation.update).toHaveBeenCalledWith({
      where: { id: 'c-3' },
      data: { status: ConversationStatus.OPEN, controlMode: 'BOT', assigneeId: null },
    });
    expect(emitSpy).toHaveBeenCalledWith('conversation.status', expect.objectContaining({
      tenantId: 't-3',
      conversationId: 'c-3',
      status: ConversationStatus.OPEN,
      metadata: { handover: false },
    }));
  });

  it('should close a conversation, emit status event, and end sessions', async () => {
    const prisma = buildPrismaMock();
    const sync = { recordAgentTakeover: jest.fn(), recordAgentRelease: jest.fn() };
    const service = new InboxService(prisma, sync as any);

    (prisma.conversation.update as jest.Mock).mockResolvedValue({});
    (prisma.conversation.findFirst as jest.Mock).mockResolvedValue({ id: 'c-4' });
    (prisma.agentSession.updateMany as jest.Mock).mockResolvedValue({});
    const emitSpy = jest.spyOn(eventBus, 'emit');

    await service.closeConversation({
      tenantId: 't-4',
      conversationId: 'c-4',
    });

    expect(prisma.conversation.update).toHaveBeenCalledWith({
      where: { id: 'c-4' },
      data: { status: ConversationStatus.CLOSED },
    });
    expect(emitSpy).toHaveBeenCalledWith('conversation.status', expect.objectContaining({
      tenantId: 't-4',
      conversationId: 'c-4',
      status: ConversationStatus.CLOSED,
      metadata: { handover: false },
    }));
    expect(prisma.agentSession.updateMany).toHaveBeenCalledWith({
      where: {
        tenantId: 't-4',
        conversationId: 'c-4',
        endedAt: null,
      },
      data: { endedAt: expect.any(Date) },
    });
  });
});
