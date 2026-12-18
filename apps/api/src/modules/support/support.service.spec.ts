import { CustomerSupportCaseCategory } from '@prisma/client';
import { SupportService } from './support.service';
import * as businessMetrics from '../../metrics/business-metrics';

describe('SupportService', () => {
  const prisma = {
    authActionRateLimit: { upsert: jest.fn() },
    customerSupportCase: { create: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    customerSupportMessage: { create: jest.fn() },
    supportNotification: { create: jest.fn(), updateMany: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
    user: { findFirst: jest.fn() },
    $transaction: jest.fn(),
  };
  const resendProvider = { send: jest.fn() };
  let service: SupportService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.authActionRateLimit.upsert.mockResolvedValue({ attempts: 1 });
    prisma.customerSupportCase.create.mockImplementation(async ({ data }) => ({
      id: 'case-1',
      protocol: data.protocol,
      status: data.status,
      createdAt: new Date('2026-10-22T00:00:00.000Z'),
      messages: [{ notifications: [{ id: 'notification-1' }] }],
    }));
    prisma.customerSupportCase.findUnique.mockResolvedValue({ id: 'case-1', status: 'OPEN', assigneeUserId: null, requesterEmail: 'contact@example.invalid' });
    prisma.customerSupportCase.findMany.mockResolvedValue([]);
    prisma.supportNotification.updateMany.mockResolvedValue({ count: 1 });
    prisma.supportNotification.findMany.mockResolvedValue([]);
    prisma.supportNotification.findUnique.mockResolvedValue({
      id: 'notification-1', kind: 'CASE_CREATED', recipientEmail: '', idempotencyKey: 'key', attempts: 1,
      supportCase: { protocol: 'FF-202610-ABCDEF0123', requesterName: 'Test Contact', requesterEmail: 'contact@example.invalid', subject: 'Cannot sign in', category: 'ACCESS' },
      message: { authorName: 'Test Contact', body: 'I cannot access my account after registering.' },
    });
    prisma.supportNotification.update.mockResolvedValue({});
    prisma.supportNotification.create.mockResolvedValue({ id: 'notification-1' });
    prisma.user.findFirst.mockResolvedValue({ id: 'root-2' });
    prisma.customerSupportMessage.create.mockResolvedValue({ notifications: [{ id: 'notification-1' }] });
    prisma.$transaction.mockImplementation(async (callback) => callback({
      customerSupportCase: {
        create: prisma.customerSupportCase.create,
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn().mockResolvedValue({}),
      },
      customerSupportMessage: { create: prisma.customerSupportMessage.create },
      supportNotification: { create: prisma.supportNotification.create, updateMany: prisma.supportNotification.updateMany },
    }));
    resendProvider.send.mockResolvedValue({ success: true, messageId: 'email-1' });
    service = new SupportService(prisma as never, resendProvider as never);
  });

  it('records an anonymous request and returns a protocol without exposing internal fields', async () => {
    const result = await service.createPublic({
      name: 'Test Contact',
      email: 'contact@example.invalid',
      subject: 'Cannot sign in',
      category: CustomerSupportCaseCategory.ACCESS,
      message: 'I cannot access my account after registering.',
    }, 'client-subnet-10');

    expect(result).toMatchObject({ accepted: true, status: 'OPEN' });
    expect('protocol' in result && result.protocol).toMatch(/^FF-\d{6}-[A-F0-9]{10}$/);
    expect(prisma.customerSupportCase.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        tenantId: null,
        requesterUserId: null,
        requesterEmail: 'contact@example.invalid',
        notificationStatus: 'PENDING',
      }),
    }));
    expect(prisma.customerSupportMessage.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ caseId: 'case-1', internalOnly: false }),
    }));
    expect(prisma.supportNotification.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ caseId: 'case-1', kind: 'CASE_CREATED', recipientEmail: '' }),
    }));
  });

  it('uses the authenticated tenant identity instead of submitted contact details', async () => {
    await service.createAuthenticated({
      name: 'Forged Name',
      email: 'attacker@example.invalid',
      subject: 'Billing question',
      category: CustomerSupportCaseCategory.BILLING,
      message: 'Please help me understand a billing status.',
    }, { id: 'user-1', tenantId: 'tenant-1', email: 'member@example.invalid', name: 'Member' });

    expect(prisma.authActionRateLimit.upsert).not.toHaveBeenCalled();
    expect(prisma.customerSupportCase.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        tenantId: 'tenant-1',
        requesterUserId: 'user-1',
        requesterEmail: 'member@example.invalid',
        requesterName: 'Member',
      }),
    }));
  });

  it('rejects public submissions after either the email or IP limit is exceeded', async () => {
    prisma.authActionRateLimit.upsert
      .mockResolvedValueOnce({ attempts: 1 })
      .mockResolvedValueOnce({ attempts: 9 });

    const outcome = service.createPublic({
      name: 'Test Contact',
      email: 'contact@example.invalid',
      subject: 'Cannot sign in',
      category: CustomerSupportCaseCategory.ACCESS,
      message: 'I cannot access my account after registering.',
    }, 'client-subnet-10');
    await expect(outcome).rejects.toMatchObject({ status: 429 });
    expect(prisma.customerSupportCase.create).not.toHaveBeenCalled();
  });

  it('drops honeypot submissions without storing them', async () => {
    const result = await service.createPublic({
      name: 'Bot',
      email: 'bot@example.invalid',
      subject: 'Automated submission',
      category: CustomerSupportCaseCategory.OTHER,
      message: 'This is an automated submission.',
      website: 'https://spam.invalid',
    }, 'client-subnet-10');

    expect(result).toEqual({ accepted: true, message: 'Se a solicitação foi válida, ela foi registrada.' });
    expect(prisma.authActionRateLimit.upsert).not.toHaveBeenCalled();
    expect(prisma.customerSupportCase.create).not.toHaveBeenCalled();
  });

  it("lists only the authenticated requester's tenant cases and public messages", async () => {
    prisma.customerSupportCase.findMany.mockResolvedValue([]);
    await service.listMine({ id: 'user-1', tenantId: 'tenant-1', email: 'member@example.invalid', name: 'Member' });

    expect(prisma.customerSupportCase.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId: 'tenant-1', requesterUserId: 'user-1' },
      select: expect.objectContaining({
        messages: { where: { internalOnly: false }, orderBy: { createdAt: 'asc' }, select: expect.any(Object) },
      }),
    }));
  });

  it('updates queue state and records an internal audit message transactionally', async () => {
    await service.updateQueueCase('FF-202610-ABCDEF0123', {
      id: 'root-1', tenantId: 'platform', email: 'root@example.invalid', name: 'Support Operator',
    }, { status: 'IN_PROGRESS', assigneeUserId: 'root-2' });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.customerSupportMessage.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        authorUserId: 'root-1',
        internalOnly: true,
        body: 'Atualização interna: status=OPEN->IN_PROGRESS; assignee=assigned',
      }),
    }));
  });

  it('reopens only a resolved case belonging to the authenticated requester', async () => {
    prisma.customerSupportCase.findFirst.mockResolvedValue({ id: 'case-1', status: 'RESOLVED' });
    const result = await service.reopenMine('FF-202610-ABCDEF0123', {
      id: 'user-1', tenantId: 'tenant-1', email: 'member@example.invalid', name: 'Member',
    }, 'The problem is still happening after the proposed fix.');

    expect(result).toEqual({ protocol: 'FF-202610-ABCDEF0123', status: 'OPEN' });
    expect(prisma.customerSupportCase.findFirst).toHaveBeenCalledWith({
      where: { protocol: 'FF-202610-ABCDEF0123', tenantId: 'tenant-1', requesterUserId: 'user-1' },
      select: { id: true, status: true },
    });
    expect(prisma.customerSupportMessage.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ caseId: 'case-1', authorUserId: 'user-1', internalOnly: false }),
    }));
  });

  it('does not reveal a support case to a requester from another tenant', async () => {
    prisma.customerSupportCase.findFirst.mockResolvedValue(null);

    await expect(service.reopenMine('FF-202610-ABCDEF0123', {
      id: 'user-other', tenantId: 'tenant-other', email: 'other@example.invalid', name: 'Other Member',
    }, 'I still need help with this issue.')).rejects.toMatchObject({ status: 404 });
    expect(prisma.customerSupportCase.findFirst).toHaveBeenCalledWith({
      where: { protocol: 'FF-202610-ABCDEF0123', tenantId: 'tenant-other', requesterUserId: 'user-other' },
      select: { id: true, status: true },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('adds an operator reply to public history and moves the case to waiting for the customer', async () => {
    prisma.customerSupportCase.findUnique.mockResolvedValue({ id: 'case-1', status: 'IN_PROGRESS', assigneeUserId: null, requesterEmail: 'contact@example.invalid' });
    prisma.$transaction.mockImplementation(async (callback) => callback({
      customerSupportCase: { updateMany: jest.fn().mockResolvedValue({ count: 1 }), update: jest.fn().mockResolvedValue({}) },
      customerSupportMessage: { create: prisma.customerSupportMessage.create },
      supportNotification: { create: prisma.supportNotification.create },
    }));
    const result = await service.addOperatorReply('FF-202610-ABCDEF0123', {
      id: 'root-1', tenantId: 'platform', email: 'root@example.invalid', name: 'Support Operator',
    }, 'We have updated the account. Please try signing in again.');

    expect(result).toEqual({ protocol: 'FF-202610-ABCDEF0123', status: 'WAITING_CUSTOMER', notificationStatus: 'PENDING' });
    expect(prisma.customerSupportMessage.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ caseId: 'case-1', authorUserId: 'root-1', internalOnly: false }),
    }));
  });

  it('returns the support protocol when immediate email delivery fails and schedules retry', async () => {
    const previousInbox = process.env.SUPPORT_INBOX_EMAIL;
    const previousApiKey = process.env.RESEND_API_KEY;
    const previousPolicyApproved = process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_APPROVED;
    const previousPolicyVersion = process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_VERSION;
    const previousPolicyDelays = process.env.SUPPORT_NOTIFICATION_RETRY_DELAYS_MINUTES;
    process.env.SUPPORT_INBOX_EMAIL = 'support@flowforge.test';
    process.env.RESEND_API_KEY = 're_test';
    process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_APPROVED = 'true';
    process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_VERSION = 'test-policy-v1';
    process.env.SUPPORT_NOTIFICATION_RETRY_DELAYS_MINUTES = '1,5';
    prisma.supportNotification.findUnique.mockResolvedValue({
      id: 'notification-1', kind: 'CASE_CREATED', recipientEmail: 'support@flowforge.test', idempotencyKey: 'FF-202610-ABCDEF0123:created', attempts: 1,
      supportCase: { protocol: 'FF-202610-ABCDEF0123', requesterName: 'Test Contact', requesterEmail: 'contact@example.invalid', subject: 'Cannot sign in', category: 'ACCESS' },
      message: { authorName: 'Test Contact', body: '<script>unsafe</script>' },
    });
    resendProvider.send.mockResolvedValue({ success: false, error: 'temporary provider error' });

    try {
      const result = await service.createPublic({
        name: 'Test Contact', email: 'contact@example.invalid', subject: 'Cannot sign in',
        category: CustomerSupportCaseCategory.ACCESS, message: 'I cannot access my account after registering.',
      }, 'client-subnet-10');

      if (!('protocol' in result)) throw new Error('Expected the support request protocol to be returned.');
      expect(result.protocol).toMatch(/^FF-\d{6}-[A-F0-9]{10}$/);
      expect(resendProvider.send).toHaveBeenCalledWith(expect.objectContaining({
        to: 'support@flowforge.test', idempotencyKey: expect.stringMatching(/:created$/),
        html: expect.not.stringContaining('<script>'),
      }));
      expect(prisma.supportNotification.update).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 'notification-1' },
        data: expect.objectContaining({ status: 'RETRY', lastErrorCode: 'EMAIL_DELIVERY_FAILED', leaseUntil: null, retryPolicyVersion: 'test-policy-v1' }),
      }));
    } finally {
      if (previousInbox === undefined) delete process.env.SUPPORT_INBOX_EMAIL;
      else process.env.SUPPORT_INBOX_EMAIL = previousInbox;
      if (previousApiKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = previousApiKey;
      if (previousPolicyApproved === undefined) delete process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_APPROVED;
      else process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_APPROVED = previousPolicyApproved;
      if (previousPolicyVersion === undefined) delete process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_VERSION;
      else process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_VERSION = previousPolicyVersion;
      if (previousPolicyDelays === undefined) delete process.env.SUPPORT_NOTIFICATION_RETRY_DELAYS_MINUTES;
      else process.env.SUPPORT_NOTIFICATION_RETRY_DELAYS_MINUTES = previousPolicyDelays;
    }
  });

  it('blocks automatic retry when an approved support retry policy is missing', async () => {
    const terminalFailureMetric = jest.spyOn(businessMetrics, 'recordSupportNotificationTerminalFailure');
    const previousInbox = process.env.SUPPORT_INBOX_EMAIL;
    const previousApiKey = process.env.RESEND_API_KEY;
    const previousPolicyApproved = process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_APPROVED;
    const previousPolicyVersion = process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_VERSION;
    const previousPolicyDelays = process.env.SUPPORT_NOTIFICATION_RETRY_DELAYS_MINUTES;
    process.env.SUPPORT_INBOX_EMAIL = 'support@flowforge.test';
    process.env.RESEND_API_KEY = 're_test';
    process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_APPROVED = 'false';
    delete process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_VERSION;
    delete process.env.SUPPORT_NOTIFICATION_RETRY_DELAYS_MINUTES;
    prisma.supportNotification.findUnique.mockResolvedValue({
      id: 'notification-1', kind: 'CASE_CREATED', recipientEmail: 'support@flowforge.test', idempotencyKey: 'case-created-key', attempts: 1,
      supportCase: { protocol: 'FF-202610-ABCDEF0123', requesterName: 'Test Contact', requesterEmail: 'contact@example.invalid', subject: 'Cannot sign in', category: 'ACCESS' },
      message: { authorName: 'Test Contact', body: 'I cannot access my account after registering.' },
    });
    resendProvider.send.mockResolvedValue({ success: false, error: 'temporary provider error' });

    try {
      await service.createPublic({
        name: 'Test Contact', email: 'contact@example.invalid', subject: 'Cannot sign in',
        category: CustomerSupportCaseCategory.ACCESS, message: 'I cannot access my account after registering.',
      }, 'client-subnet-10');

      expect(prisma.supportNotification.update).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 'notification-1' },
        data: expect.objectContaining({ status: 'BLOCKED', lastErrorCode: 'SUPPORT_RETRY_POLICY_NOT_APPROVED', retryPolicyVersion: null }),
      }));
      expect(terminalFailureMetric).toHaveBeenCalledWith('retry_policy_unavailable');
    } finally {
      terminalFailureMetric.mockRestore();
      if (previousInbox === undefined) delete process.env.SUPPORT_INBOX_EMAIL;
      else process.env.SUPPORT_INBOX_EMAIL = previousInbox;
      if (previousApiKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = previousApiKey;
      if (previousPolicyApproved === undefined) delete process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_APPROVED;
      else process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_APPROVED = previousPolicyApproved;
      if (previousPolicyVersion === undefined) delete process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_VERSION;
      else process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_VERSION = previousPolicyVersion;
      if (previousPolicyDelays === undefined) delete process.env.SUPPORT_NOTIFICATION_RETRY_DELAYS_MINUTES;
      else process.env.SUPPORT_NOTIFICATION_RETRY_DELAYS_MINUTES = previousPolicyDelays;
    }
  });

  it('records an operator escalation when the approved retry policy is exhausted', async () => {
    const terminalFailureMetric = jest.spyOn(businessMetrics, 'recordSupportNotificationTerminalFailure');
    const previousInbox = process.env.SUPPORT_INBOX_EMAIL;
    const previousApiKey = process.env.RESEND_API_KEY;
    const previousPolicyApproved = process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_APPROVED;
    const previousPolicyVersion = process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_VERSION;
    const previousPolicyDelays = process.env.SUPPORT_NOTIFICATION_RETRY_DELAYS_MINUTES;
    process.env.SUPPORT_INBOX_EMAIL = 'support@flowforge.test';
    process.env.RESEND_API_KEY = 're_test';
    process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_APPROVED = 'true';
    process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_VERSION = 'test-policy-v1';
    process.env.SUPPORT_NOTIFICATION_RETRY_DELAYS_MINUTES = '1,5';
    prisma.supportNotification.findUnique.mockResolvedValue({
      id: 'notification-1', kind: 'CASE_CREATED', recipientEmail: 'support@flowforge.test', idempotencyKey: 'case-created-key', attempts: 3,
      supportCase: { protocol: 'FF-202610-ABCDEF0123', requesterName: 'Test Contact', requesterEmail: 'contact@example.invalid', subject: 'Cannot sign in', category: 'ACCESS' },
      message: { authorName: 'Test Contact', body: 'I cannot access my account after registering.' },
    });
    resendProvider.send.mockResolvedValue({ success: false, error: 'temporary provider error' });

    try {
      await service.createPublic({
        name: 'Test Contact', email: 'contact@example.invalid', subject: 'Cannot sign in',
        category: CustomerSupportCaseCategory.ACCESS, message: 'I cannot access my account after registering.',
      }, 'client-subnet-10');

      expect(prisma.supportNotification.update).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 'notification-1' },
        data: expect.objectContaining({ status: 'FAILED', lastErrorCode: 'EMAIL_DELIVERY_FAILED', retryPolicyVersion: 'test-policy-v1' }),
      }));
      expect(terminalFailureMetric).toHaveBeenCalledWith('retries_exhausted');
    } finally {
      terminalFailureMetric.mockRestore();
      if (previousInbox === undefined) delete process.env.SUPPORT_INBOX_EMAIL;
      else process.env.SUPPORT_INBOX_EMAIL = previousInbox;
      if (previousApiKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = previousApiKey;
      if (previousPolicyApproved === undefined) delete process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_APPROVED;
      else process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_APPROVED = previousPolicyApproved;
      if (previousPolicyVersion === undefined) delete process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_VERSION;
      else process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_VERSION = previousPolicyVersion;
      if (previousPolicyDelays === undefined) delete process.env.SUPPORT_NOTIFICATION_RETRY_DELAYS_MINUTES;
      else process.env.SUPPORT_NOTIFICATION_RETRY_DELAYS_MINUTES = previousPolicyDelays;
    }
  });

  it('blocks automatic retry when an approved support retry policy is invalid', async () => {
    const previousInbox = process.env.SUPPORT_INBOX_EMAIL;
    const previousApiKey = process.env.RESEND_API_KEY;
    const previousPolicyApproved = process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_APPROVED;
    const previousPolicyVersion = process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_VERSION;
    const previousPolicyDelays = process.env.SUPPORT_NOTIFICATION_RETRY_DELAYS_MINUTES;
    process.env.SUPPORT_INBOX_EMAIL = 'support@flowforge.test';
    process.env.RESEND_API_KEY = 're_test';
    process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_APPROVED = 'true';
    process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_VERSION = 'test-policy-v1';
    process.env.SUPPORT_NOTIFICATION_RETRY_DELAYS_MINUTES = '1,0';
    prisma.supportNotification.findUnique.mockResolvedValue({
      id: 'notification-1', kind: 'CASE_CREATED', recipientEmail: 'support@flowforge.test', idempotencyKey: 'case-created-key', attempts: 1,
      supportCase: { protocol: 'FF-202610-ABCDEF0123', requesterName: 'Test Contact', requesterEmail: 'contact@example.invalid', subject: 'Cannot sign in', category: 'ACCESS' },
      message: { authorName: 'Test Contact', body: 'I cannot access my account after registering.' },
    });
    resendProvider.send.mockResolvedValue({ success: false, error: 'temporary provider error' });

    try {
      await service.createPublic({
        name: 'Test Contact', email: 'contact@example.invalid', subject: 'Cannot sign in',
        category: CustomerSupportCaseCategory.ACCESS, message: 'I cannot access my account after registering.',
      }, 'client-subnet-10');

      expect(prisma.supportNotification.update).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 'notification-1' },
        data: expect.objectContaining({ status: 'BLOCKED', lastErrorCode: 'SUPPORT_RETRY_POLICY_INVALID', retryPolicyVersion: null }),
      }));
    } finally {
      if (previousInbox === undefined) delete process.env.SUPPORT_INBOX_EMAIL;
      else process.env.SUPPORT_INBOX_EMAIL = previousInbox;
      if (previousApiKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = previousApiKey;
      if (previousPolicyApproved === undefined) delete process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_APPROVED;
      else process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_APPROVED = previousPolicyApproved;
      if (previousPolicyVersion === undefined) delete process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_VERSION;
      else process.env.SUPPORT_NOTIFICATION_RETRY_POLICY_VERSION = previousPolicyVersion;
      if (previousPolicyDelays === undefined) delete process.env.SUPPORT_NOTIFICATION_RETRY_DELAYS_MINUTES;
      else process.env.SUPPORT_NOTIFICATION_RETRY_DELAYS_MINUTES = previousPolicyDelays;
    }
  });

  it('blocks delivery visibly when the official support inbox is not configured', async () => {
    const previousInbox = process.env.SUPPORT_INBOX_EMAIL;
    const previousApiKey = process.env.RESEND_API_KEY;
    delete process.env.SUPPORT_INBOX_EMAIL;
    process.env.RESEND_API_KEY = 're_test';
    try {
      const result = await service.createPublic({
        name: 'Test Contact', email: 'contact@example.invalid', subject: 'Cannot sign in',
        category: CustomerSupportCaseCategory.ACCESS, message: 'I cannot access my account after registering.',
      }, 'client-subnet-10');
      if (!('protocol' in result)) throw new Error('Expected the support request protocol to be returned.');
      expect(result.protocol).toMatch(/^FF-\d{6}-[A-F0-9]{10}$/);
      expect(prisma.supportNotification.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'BLOCKED', lastErrorCode: 'SUPPORT_RECIPIENT_NOT_CONFIGURED' }),
      }));
      expect(resendProvider.send).not.toHaveBeenCalled();
    } finally {
      if (previousInbox === undefined) delete process.env.SUPPORT_INBOX_EMAIL;
      else process.env.SUPPORT_INBOX_EMAIL = previousInbox;
      if (previousApiKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = previousApiKey;
    }
  });

  it('retries failed and blocked notifications only through the ROOT operation', async () => {
    prisma.customerSupportCase.findUnique.mockResolvedValue({ id: 'case-1' });
    prisma.supportNotification.findMany.mockResolvedValueOnce([{ id: 'notification-1', kind: 'CASE_CREATED' }, { id: 'notification-2', kind: 'OPERATOR_REPLY' }]);
    prisma.supportNotification.findMany.mockResolvedValueOnce([]);
    prisma.supportNotification.updateMany.mockResolvedValue({ count: 1 });
    const result = await service.retryNotifications('FF-202610-ABCDEF0123', {
      id: 'root-1', tenantId: 'platform', email: 'root@example.invalid', name: 'Support Operator',
    });

    expect(result).toEqual({ protocol: 'FF-202610-ABCDEF0123', queued: 2 });
    expect(prisma.supportNotification.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'notification-1', caseId: 'case-1', status: { in: ['FAILED', 'BLOCKED'] } },
      data: expect.objectContaining({ status: 'PENDING', attempts: 0, lastErrorCode: null }),
    }));
    expect(prisma.customerSupportMessage.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ internalOnly: true, authorUserId: 'root-1', body: expect.stringContaining('reenfileirada') }),
    }));
  });
});
