import { Test, TestingModule } from '@nestjs/testing';
import { MessageSyncService } from './message-sync.service';
import { PrismaService } from '../../prisma/prisma.service';
import { TelegramConnector } from '../telegram/telegram.connector';
import { WhatsAppConnector } from '../whatsapp/whatsapp.connector';
import { TwilioWhatsAppConnector } from '../twilio-whatsapp/twilio-whatsapp.connector';
import { InstagramConnector } from '../instagram/instagram.connector';
import { TRPCError } from '@trpc/server';

describe('MessageSyncService', () => {
  let service: MessageSyncService;
  let prisma: any;

  beforeEach(async () => {
    const mockPrisma = {
      tenant: {
        findUnique: jest.fn().mockResolvedValue({ id: 'tenant-1' }),
      },
      conversation: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      message: {
        create: jest.fn(),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      contact: { findMany: jest.fn().mockResolvedValue([]) },
      nextAction: { upsert: jest.fn() },
    };

    const mockTelegram = { sendMessage: jest.fn() };
    const mockWhatsApp = { sendMessage: jest.fn() };
    const mockTwilio = { sendMessage: jest.fn() };
    const mockInstagram = { sendMessage: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MessageSyncService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: TelegramConnector, useValue: mockTelegram },
        { provide: WhatsAppConnector, useValue: mockWhatsApp },
        { provide: TwilioWhatsAppConnector, useValue: mockTwilio },
        { provide: InstagramConnector, useValue: mockInstagram },
      ],
    }).compile();

    service = module.get<MessageSyncService>(MessageSyncService);
    prisma = module.get(PrismaService);
  });

  describe('Validation & Normalization', () => {
    it('keeps human handoff active for a new inbound message', async () => {
      const conversation = {
        id: 'conv-human', tenantId: 'tenant-1', customerNumber: '5511999999999',
        metadata: { channel: 'WHATSAPP' }, status: 'PENDING', controlMode: 'HUMAN',
        createdAt: new Date(), agentId: null,
      };
      prisma.conversation.findFirst.mockResolvedValue(conversation);
      prisma.conversation.findUnique.mockResolvedValue(conversation);
      prisma.message.create.mockResolvedValue({ id: 'msg-human', createdAt: new Date() });

      const result = await service.handleIncomingMessage({
        tenantId: 'tenant-1', channel: 'WHATSAPP', customerNumber: '+55 11 99999-9999', text: 'Preciso de ajuda',
      });

      expect(result).toEqual({ conversationId: 'conv-human', messageId: 'msg-human' });
      expect(prisma.conversation.update).not.toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'OPEN', controlMode: 'BOT', assigneeId: null } }));
    });

    it('should throw BAD_REQUEST when text is missing in incoming message', async () => {
      await expect(
        service.handleIncomingMessage({
          tenantId: 'tenant-1',
          channel: 'WHATSAPP',
          customerNumber: '+5511999999999',
          text: '',
        }),
      ).rejects.toThrow(TRPCError);
    });

    it('should throw BAD_REQUEST when customer number is missing', async () => {
      await expect(
        service.handleIncomingMessage({
          tenantId: 'tenant-1',
          channel: 'WHATSAPP',
          customerNumber: '',
          text: 'Hello!',
        }),
      ).rejects.toThrow(TRPCError);
    });

    it('should normalize WhatsApp customer number by stripping symbols', async () => {
      prisma.conversation.findFirst.mockResolvedValue(null);
      prisma.conversation.create.mockResolvedValue({
        id: 'conv-1',
        tenantId: 'tenant-1',
        customerNumber: '5511999999999',
        channel: 'WHATSAPP',
        status: 'OPEN',
      });
      prisma.conversation.findUnique.mockResolvedValue({
        id: 'conv-1',
        tenantId: 'tenant-1',
        channel: 'WHATSAPP',
        status: 'OPEN',
      });
      prisma.message.create.mockResolvedValue({
        id: 'msg-1',
        conversationId: 'conv-1',
      });

      const res = await service.handleIncomingMessage({
        tenantId: 'tenant-1',
        channel: 'WHATSAPP',
        customerNumber: '+55 (11) 99999-9999',
        text: 'Olá!',
      });

      expect(res.conversationId).toBe('conv-1');
      expect(res.messageId).toBe('msg-1');
      expect(prisma.conversation.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            customerNumber: '5511999999999',
          }),
        }),
      );
    });

    it('links a uniquely matched WhatsApp contact and its single tenant lead', async () => {
      prisma.conversation.findUnique.mockResolvedValue({ metadata: { channel: 'WHATSAPP' } });
      prisma.contact.findMany.mockResolvedValue([{ id: 'contact-1', phone: '+55 (11) 99999-9999', leads: [{ id: 'lead-1' }] }]);

      await (service as any).associateInboundWhatsAppContact({ tenantId: 'tenant-1', conversationId: 'conversation-1', customerNumber: '5511999999999' });

      expect(prisma.contact.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: 'tenant-1', phone: { not: null } } }));
      expect(prisma.conversation.update).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 'conversation-1' },
        data: expect.objectContaining({ contactId: 'contact-1', leadId: 'lead-1', metadata: expect.objectContaining({ crmAssociationStatus: 'MATCHED' }) }),
      }));
    });

    it('keeps duplicate WhatsApp contact matches unlinked and exposes the choices', async () => {
      prisma.conversation.findUnique.mockResolvedValue({ metadata: { channel: 'WHATSAPP' } });
      prisma.contact.findMany.mockResolvedValue([
        { id: 'contact-1', phone: '5511999999999', leads: [{ id: 'lead-1' }] },
        { id: 'contact-2', phone: '+55 11 99999-9999', leads: [{ id: 'lead-2' }] },
      ]);

      await (service as any).associateInboundWhatsAppContact({ tenantId: 'tenant-1', conversationId: 'conversation-1', customerNumber: '+55 (11) 99999-9999' });

      expect(prisma.conversation.update).toHaveBeenCalledWith(expect.objectContaining({
        data: { metadata: expect.objectContaining({ crmAssociationStatus: 'AMBIGUOUS', candidateContactIds: ['contact-1', 'contact-2'], candidateLeadIds: ['lead-1', 'lead-2'] }) },
      }));
      expect(prisma.conversation.update.mock.calls[0][0].data).not.toHaveProperty('contactId');
      expect(prisma.conversation.update.mock.calls[0][0].data).not.toHaveProperty('leadId');
    });

    it('does not choose between multiple leads attached to one WhatsApp contact', async () => {
      prisma.conversation.findUnique.mockResolvedValue({ metadata: { channel: 'WHATSAPP' } });
      prisma.contact.findMany.mockResolvedValue([{ id: 'contact-1', phone: '5511999999999', leads: [{ id: 'lead-1' }, { id: 'lead-2' }] }]);

      await (service as any).associateInboundWhatsAppContact({ tenantId: 'tenant-1', conversationId: 'conversation-1', customerNumber: '5511999999999' });

      expect(prisma.conversation.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          contactId: 'contact-1',
          metadata: expect.objectContaining({ crmAssociationStatus: 'CONTACT_MATCHED_LEAD_AMBIGUOUS', candidateLeadIds: ['lead-1', 'lead-2'] }),
        }),
      }));
      expect(prisma.conversation.update.mock.calls[0][0].data).not.toHaveProperty('leadId');
    });
  });
});
