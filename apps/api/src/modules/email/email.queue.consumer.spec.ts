import { EmailQueueConsumer } from './email.queue.consumer';

describe('EmailQueueConsumer', () => {
  const message = {
    payload: { emailId: 'email-1', tenantId: 'tenant-1', userId: 'user-1', data: { to: 'person@example.com', subject: 'Hello', body: '<p>Hello</p>' } },
  } as any;

  it('keeps confirmed delivery sent when activity logging fails', async () => {
    const email = { update: jest.fn().mockResolvedValue({}), updateMany: jest.fn().mockResolvedValue({}) };
    const consumer = new EmailQueueConsumer(
      { $transaction: jest.fn(async (callback) => callback({ email })) } as any,
      { logCreated: jest.fn().mockRejectedValue(new Error('audit unavailable')) } as any,
      { send: jest.fn().mockResolvedValue({ success: true, messageId: 'provider-1' }) } as any,
      { publish: jest.fn() } as any,
    );

    await (consumer as any).handleMessage(message);

    expect(email.update).toHaveBeenCalledWith({ where: { id: 'email-1' }, data: { status: 'SENT', sentAt: expect.any(Date) } });
    expect(email.updateMany).not.toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'FAILED' } }));
  });

  it('marks the record failed when the provider rejects delivery', async () => {
    const email = { updateMany: jest.fn().mockResolvedValue({}) };
    const consumer = new EmailQueueConsumer(
      { $transaction: jest.fn(), email } as any,
      { logCreated: jest.fn() } as any,
      { send: jest.fn().mockResolvedValue({ success: false, error: 'rejected' }) } as any,
      { publish: jest.fn() } as any,
    );

    await (consumer as any).handleMessage(message);

    expect(email.updateMany).toHaveBeenCalledWith({ where: { id: 'email-1' }, data: { status: 'FAILED' } });
  });
});
