import { CustomerTimelineService } from './customer-timeline.service';

describe('CustomerTimelineService', () => {
  const createPrisma = () => ({
    customerTimelineEntry: { upsert: jest.fn(), findFirst: jest.fn(), findMany: jest.fn() },
    contact: { findFirst: jest.fn(), findMany: jest.fn() },
    company: { findFirst: jest.fn() },
    lead: { findMany: jest.fn() },
    deal: { findMany: jest.fn() },
    user: { findMany: jest.fn() },
    activityLog: { findMany: jest.fn() },
    task: { findMany: jest.fn() },
    conversation: { findMany: jest.fn() },
    emailThread: { findMany: jest.fn() },
    email: { findMany: jest.fn() },
    calendarBooking: { findMany: jest.fn() },
    stageMovementHistory: { findMany: jest.fn() },
    dealOutcomeEvent: { findMany: jest.fn() },
    dealExpectedCloseEvent: { findMany: jest.fn() },
    leadConversionEvent: { findMany: jest.fn() },
  });

  it('uses a tenant-scoped stable key and leaves the first attribution snapshot immutable on retry', async () => {
    const prisma = createPrisma();
    prisma.customerTimelineEntry.upsert.mockResolvedValue({ id: 'entry-1' });
    const service = new CustomerTimelineService(prisma as any);
    const input = {
      tenantId: 'tenant-a', sourceType: 'MESSAGE', sourceId: 'message-1', eventType: 'message_user',
      occurredAt: new Date('2026-10-01T10:00:00Z'), companyId: 'company-before', contactId: 'contact-1',
    };

    await service.record(input);
    await service.record({ ...input, companyId: 'company-after' });

    expect(prisma.customerTimelineEntry.upsert).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: { tenantId_sourceEventKey: { tenantId: 'tenant-a', sourceEventKey: 'MESSAGE:message-1' } },
      create: expect.objectContaining({ companyId: 'company-before' }),
      update: {},
    }));
    expect(prisma.customerTimelineEntry.upsert).toHaveBeenNthCalledWith(2, expect.objectContaining({ update: {} }));
  });

  it('rejects an entity ID that is not owned by the requested tenant', async () => {
    const prisma = createPrisma();
    prisma.contact.findFirst.mockResolvedValue(null);
    const service = new CustomerTimelineService(prisma as any);

    await expect(service.list({ tenantId: 'tenant-a', entityType: 'CONTACT', entityId: 'foreign-contact', limit: 20 }))
      .rejects.toThrow('CRM entity not found');
    expect(prisma.contact.findFirst).toHaveBeenCalledWith({ where: { id: 'foreign-contact', tenantId: 'tenant-a' }, select: { id: true } });
  });

  it('keeps a historical contact message unattributed to the contact current company during backfill', async () => {
    const prisma = createPrisma();
    Object.values(prisma).forEach((delegate) => Object.values(delegate).forEach((method) => (method as jest.Mock).mockResolvedValue([])));
    prisma.contact.findFirst.mockResolvedValue({ id: 'contact-1' });
    prisma.conversation.findMany.mockResolvedValue([{
      id: 'conversation-1', contactId: 'contact-1', leadId: null, dealId: null,
      metadata: { channel: 'WHATSAPP' }, createdAt: new Date('2025-01-01T00:00:00Z'),
      messages: [{ id: 'old-message', sender: 'VISITOR', senderId: null, createdAt: new Date('2025-01-02T00:00:00Z') }],
    }]);
    prisma.customerTimelineEntry.upsert.mockResolvedValue({ id: 'entry-old' });
    prisma.customerTimelineEntry.findMany.mockResolvedValue([]);
    const service = new CustomerTimelineService(prisma as any);

    await service.list({ tenantId: 'tenant-a', entityType: 'CONTACT', entityId: 'contact-1', limit: 20 });

    expect(prisma.customerTimelineEntry.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ sourceId: 'old-message', contactId: 'contact-1', companyId: null }),
    }));
  });
});
