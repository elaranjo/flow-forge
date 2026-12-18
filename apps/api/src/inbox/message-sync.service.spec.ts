import { MessageSyncService } from './message-sync.service';
import type { PrismaService } from '../prisma/prisma.service';
import { MessageSender } from '@prisma/client';
import { eventBus } from '../realtime/event-bus';

const buildPrismaMock = () => {
  const prisma = {
  message: {
    create: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    update: jest.fn(),
  },
  providerMessageDeliveryEvent: { upsert: jest.fn(), findMany: jest.fn() },
  chatAttachment: {
    create: jest.fn(),
  },
  conversation: {
    update: jest.fn(),
  },
  agentSession: {
    updateMany: jest.fn(),
    create: jest.fn(),
  },
  };
  return Object.assign(prisma, { $transaction: jest.fn((callback: (transaction: typeof prisma) => unknown) => callback(prisma)) }) as unknown as PrismaService;
};

describe('MessageSyncService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should record incoming messages, attachments, and emit events', async () => {
    const prisma = buildPrismaMock();
    const resolver = {
      resolveConversation: jest.fn(),
    };

    const service = new MessageSyncService(prisma, resolver as any);

    const conversation = { id: 'c-1' };
    const message = { id: 'm-1', sender: MessageSender.VISITOR, content: 'Oi', createdAt: new Date() };

    resolver.resolveConversation.mockResolvedValue(conversation);
    (prisma.message.create as jest.Mock).mockResolvedValue(message);
    (prisma.chatAttachment.create as jest.Mock).mockResolvedValue({});
    (prisma.conversation.update as jest.Mock).mockResolvedValue({ id: 'c-1', lastMessageAt: new Date() });

    const emitSpy = jest.spyOn(eventBus, 'emit');

    const result = await service.recordIncoming({
      tenantId: 't-1',
      channel: 'telegram',
      customerNumber: '+551199999999',
      content: 'Oi',
      metadata: { senderFirstName: 'Ana' },
      attachments: [
        { filename: 'file1.png', url: 'http://example.com/file1.png' },
        { filename: 'file2.png', url: 'http://example.com/file2.png' },
      ],
    });

    expect(resolver.resolveConversation).toHaveBeenCalledWith({
      tenantId: 't-1',
      channel: 'telegram',
      customerNumber: '+551199999999',
    });
    expect(prisma.message.create).toHaveBeenCalledWith({
      data: {
        conversationId: 'c-1',
        tenantId: 't-1',
        sender: MessageSender.VISITOR,
        content: 'Oi',
        metadata: { senderFirstName: 'Ana' },
        createdAt: expect.any(Date),
      },
    });
    expect(prisma.chatAttachment.create).toHaveBeenCalledTimes(2);
    expect(prisma.conversation.update).toHaveBeenCalledWith({
      where: { id: 'c-1' },
      data: { lastMessageAt: expect.any(Date) },
    });
    expect(emitSpy).toHaveBeenCalledWith('message.created', {
      tenantId: 't-1',
      conversationId: 'c-1',
      messageId: 'm-1',
      sender: MessageSender.VISITOR,
      content: 'Oi',
      createdAt: message.createdAt,
    });
    expect(result).toEqual({
      conversation: { id: 'c-1', lastMessageAt: expect.any(Date) },
      message,
    });
  });

  it('should record outgoing messages and emit events', async () => {
    const prisma = buildPrismaMock();
    const resolver = { resolveConversation: jest.fn() };
    const service = new MessageSyncService(prisma, resolver as any);

    const message = { id: 'm-2', sender: MessageSender.AGENT, content: 'Resposta', createdAt: new Date() };
    (prisma.message.create as jest.Mock).mockResolvedValue(message);
    (prisma.conversation.update as jest.Mock).mockResolvedValue({});

    const emitSpy = jest.spyOn(eventBus, 'emit');

    const result = await service.recordOutgoing({
      tenantId: 't-2',
      conversationId: 'c-2',
      sender: 'AGENT',
      content: 'Resposta',
      metadata: { agentId: 'a-1' },
    });

    expect(prisma.message.create).toHaveBeenCalledWith({
      data: {
        conversationId: 'c-2',
        tenantId: 't-2',
        sender: MessageSender.AGENT,
        content: 'Resposta',
        metadata: { agentId: 'a-1' },
        createdAt: expect.any(Date),
      },
    });
    expect(prisma.conversation.update).toHaveBeenCalledWith({
      where: { id: 'c-2' },
      data: { lastMessageAt: expect.any(Date) },
    });
    expect(emitSpy).toHaveBeenCalledWith('message.created', {
      tenantId: 't-2',
      conversationId: 'c-2',
      messageId: 'm-2',
      sender: MessageSender.AGENT,
      content: 'Resposta',
      createdAt: message.createdAt,
    });
    expect(result).toBe(message);
  });

  it('persists an outgoing attempt before provider work and reuses it for the same idempotency key', async () => {
    const prisma = buildPrismaMock();
    const service = new MessageSyncService(prisma, {} as any);
    const message = { id: 'm-idempotent', conversationId: 'c-1', content: 'Hello', createdAt: new Date(), metadata: { deliveryStatus: 'SENDING' } };
    (prisma.message.findUnique as jest.Mock).mockResolvedValueOnce(null).mockResolvedValueOnce(message);
    (prisma.message.create as jest.Mock).mockResolvedValue(message);
    (prisma.conversation.update as jest.Mock).mockResolvedValue({});

    await expect(service.createOutgoingAttempt({ tenantId: 't-1', conversationId: 'c-1', senderId: 'u-1', content: 'Hello', idempotencyKey: 'attempt-1', metadata: { channelProvider: 'META' } }))
      .resolves.toMatchObject({ message, created: true });
    await expect(service.createOutgoingAttempt({ tenantId: 't-1', conversationId: 'c-1', senderId: 'u-1', content: 'Hello', idempotencyKey: 'attempt-1', metadata: { channelProvider: 'META' } }))
      .resolves.toMatchObject({ message, created: false });
    expect(prisma.message.create).toHaveBeenCalledTimes(1);
  });

  it('stores an early provider callback and applies it after the outbound response supplies the external id', async () => {
    const prisma = buildPrismaMock();
    const service = new MessageSyncService(prisma, {} as any);
    const message = { id: 'm-callback', tenantId: 't-1', metadata: { channelProvider: 'TWILIO', deliveryStatus: 'SENDING' } };
    const event = { deliveryStatus: 'SENT', providerStatus: 'delivered', occurredAt: new Date('2026-10-22T12:00:00Z') };
    (prisma.providerMessageDeliveryEvent.upsert as jest.Mock).mockResolvedValue(event);
    (prisma.message.findFirst as jest.Mock).mockResolvedValueOnce(null).mockResolvedValueOnce(message);
    (prisma.message.update as jest.Mock).mockResolvedValueOnce({ ...message, metadata: { ...message.metadata, providerMessageId: 'SM123', deliveryStatus: 'SENT' } }).mockResolvedValueOnce({ ...message, metadata: { providerMessageId: 'SM123', deliveryStatus: 'SENT', providerStatus: 'delivered' } });
    (prisma.providerMessageDeliveryEvent.findMany as jest.Mock).mockResolvedValue([event]);

    await expect(service.reconcileProviderDeliveryEvent({ tenantId: 't-1', provider: 'TWILIO_WHATSAPP', providerMessageId: 'SM123', deliveryStatus: 'SENT', providerStatus: 'delivered', eventKey: 'event-1', occurredAt: event.occurredAt }))
      .resolves.toEqual({ matched: false });
    await service.updateOutgoingAttempt({ messageId: 'm-callback', tenantId: 't-1', provider: 'TWILIO_WHATSAPP', providerMessageId: 'SM123', deliveryStatus: 'SENT' });

    expect(prisma.providerMessageDeliveryEvent.upsert).toHaveBeenCalledTimes(1);
    expect(prisma.message.update).toHaveBeenLastCalledWith(expect.objectContaining({ data: { metadata: expect.objectContaining({ deliveryStatus: 'SENT', providerStatus: 'delivered' }) } }));
  });

  it('uses the stable provider event key to upsert duplicate delivery callbacks', async () => {
    const prisma = buildPrismaMock();
    const service = new MessageSyncService(prisma, {} as any);
    const message = { id: 'm-duplicate-callback', tenantId: 't-1', conversationId: 'c-1', metadata: { channelProvider: 'TWILIO', providerMessageId: 'SM123' } };
    (prisma.providerMessageDeliveryEvent.upsert as jest.Mock).mockResolvedValue({ deliveryStatus: 'SENT', occurredAt: new Date('2026-10-22T12:00:00Z') });
    (prisma.message.findFirst as jest.Mock).mockResolvedValue(message);
    (prisma.message.update as jest.Mock).mockResolvedValue(message);

    const callback = { tenantId: 't-1', provider: 'TWILIO_WHATSAPP' as const, providerMessageId: 'SM123', deliveryStatus: 'SENT' as const, providerStatus: 'delivered', eventKey: 'twilio:SM123:delivered', occurredAt: new Date('2026-10-22T12:00:00Z') };
    await service.reconcileProviderDeliveryEvent(callback);
    await service.reconcileProviderDeliveryEvent(callback);

    expect(prisma.providerMessageDeliveryEvent.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.providerMessageDeliveryEvent.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { eventKey: callback.eventKey } }));
  });

  it('should record agent takeover sessions', async () => {
    const prisma = buildPrismaMock();
    const resolver = { resolveConversation: jest.fn() };
    const service = new MessageSyncService(prisma, resolver as any);

    (prisma.agentSession.updateMany as jest.Mock).mockResolvedValue({});
    (prisma.agentSession.create as jest.Mock).mockResolvedValue({});

    await service.recordAgentTakeover({
      tenantId: 't-3',
      conversationId: 'c-3',
      agentId: 'a-2',
    });

    expect(prisma.agentSession.updateMany).toHaveBeenCalledWith({
      where: {
        tenantId: 't-3',
        conversationId: 'c-3',
        endedAt: null,
      },
      data: { endedAt: expect.any(Date) },
    });
    expect(prisma.agentSession.create).toHaveBeenCalledWith({
      data: {
        tenantId: 't-3',
        conversationId: 'c-3',
        agentId: 'a-2',
        startedAt: expect.any(Date),
      },
    });
  });

  it('should record agent release sessions', async () => {
    const prisma = buildPrismaMock();
    const resolver = { resolveConversation: jest.fn() };
    const service = new MessageSyncService(prisma, resolver as any);

    (prisma.agentSession.updateMany as jest.Mock).mockResolvedValue({});

    await service.recordAgentRelease({
      tenantId: 't-4',
      conversationId: 'c-4',
      agentId: 'a-3',
    });

    expect(prisma.agentSession.updateMany).toHaveBeenCalledWith({
      where: {
        tenantId: 't-4',
        conversationId: 'c-4',
        agentId: 'a-3',
        endedAt: null,
      },
      data: { endedAt: expect.any(Date) },
    });
  });
});
