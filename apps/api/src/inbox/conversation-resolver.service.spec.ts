import { ConversationResolverService } from './conversation-resolver.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { Conversation } from '@prisma/client';

const buildPrismaMock = () => ({
  conversation: {
    findFirst: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
  },
}) as unknown as PrismaService;

describe('ConversationResolverService', () => {
  it('should update lastMessageAt when a conversation exists', async () => {
    const prisma = buildPrismaMock();
    const service = new ConversationResolverService(prisma);

    const existing = { id: 'c-1', metadata: { source: 'external' } } as unknown as Conversation;
    const updated = { id: 'c-1', status: 'OPEN' } as Conversation;

    (prisma.conversation.findFirst as jest.Mock).mockResolvedValue(existing);
    (prisma.conversation.update as jest.Mock).mockResolvedValue(updated);

    const result = await service.resolveConversation({
      tenantId: 't-1',
      channel: 'telegram',
      customerNumber: '+551199999999',
    });

    expect(prisma.conversation.findFirst).toHaveBeenCalledWith({
      where: {
        tenantId: 't-1',
        customerNumber: '+551199999999',
        metadata: { path: ['channel'], equals: 'telegram' },
        status: { not: 'CLOSED' },
      },
    });
    expect(prisma.conversation.update).toHaveBeenCalledWith({
      where: { id: 'c-1' },
      data: { lastMessageAt: expect.any(Date), metadata: { source: 'external', channel: 'telegram' } },
    });
    expect(prisma.conversation.create).not.toHaveBeenCalled();
    expect(result).toBe(updated);
  });

  it('should create a new conversation when none exists', async () => {
    const prisma = buildPrismaMock();
    const service = new ConversationResolverService(prisma);

    (prisma.conversation.findFirst as jest.Mock).mockResolvedValue(null);
    (prisma.conversation.create as jest.Mock).mockResolvedValue({ id: 'c-2' });

    const result = await service.resolveConversation({
      tenantId: 't-2',
      channel: 'whatsapp',
      customerNumber: '+551188888888',
      subject: 'Support',
    });

    expect(prisma.conversation.create).toHaveBeenCalledWith({
      data: {
        tenantId: 't-2',
        customerNumber: '+551188888888',
        status: 'OPEN',
        metadata: { channel: 'whatsapp', source: 'external' },
        subject: 'Support',
        lastMessageAt: expect.any(Date),
      },
    });
    expect(result).toEqual({ id: 'c-2' });
  });

  it('should touch a conversation lastMessageAt', async () => {
    const prisma = buildPrismaMock();
    const service = new ConversationResolverService(prisma);

    (prisma.conversation.update as jest.Mock).mockResolvedValue({});

    await service.touch('c-3');

    expect(prisma.conversation.update).toHaveBeenCalledWith({
      where: { id: 'c-3' },
      data: { lastMessageAt: expect.any(Date) },
    });
  });
});
