import { Test, TestingModule } from '@nestjs/testing';
import { EmailService } from './email.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { MESSAGE_BROKER } from '../../messaging/messaging.constants';

describe('EmailService', () => {
  let service: EmailService;
  let prisma: any;
  let messageBroker: any;
  let activityService: any;

  const mockEmail = {
    id: 'email-1',
    to: 'lead@example.com',
    subject: 'Welcome',
    body: 'Hello and welcome',
    status: 'QUEUED',
    leadId: 'lead-1',
    dealId: null,
    tenantId: 'tenant-1',
    sentBy: 'user-1',
    sentAt: new Date(),
    openedAt: null,
    clickedAt: null,
    cc: null,
    bcc: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    prisma = {
      email: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirstOrThrow: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
      },
    };

    messageBroker = {
      publish: jest.fn().mockResolvedValue(undefined),
    };

    activityService = {
      logActivity: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmailService,
        { provide: PrismaService, useValue: prisma },
        { provide: ActivityService, useValue: activityService },
        { provide: MESSAGE_BROKER, useValue: messageBroker },
      ],
    }).compile();

    service = module.get<EmailService>(EmailService);
  });

  it('should queue an email and publish event to broker', async () => {
    prisma.email.create.mockResolvedValue(mockEmail);

    const result = await service.sendEmail(
      {
        to: 'lead@example.com',
        subject: 'Welcome',
        body: 'Hello and welcome',
        leadId: 'lead-1',
      },
      'tenant-1',
      'user-1',
    );

    expect(result.id).toBe('email-1');
    expect(prisma.email.create).toHaveBeenCalled();
    expect(messageBroker.publish).toHaveBeenCalledWith(
      'email.send.requested',
      expect.objectContaining({ emailId: 'email-1', tenantId: 'tenant-1' }),
      expect.any(Object),
    );
  });

  it('should throw error when tenantId is null on sendEmail', async () => {
    await expect(
      service.sendEmail(
        {
          to: 'lead@example.com',
          subject: 'Welcome',
          body: 'Hello',
        },
        null,
      ),
    ).rejects.toThrow('Tenant id is required');
  });

  it('should return emails for lead', async () => {
    prisma.email.findMany.mockResolvedValue([mockEmail]);

    const result = await service.getEmailsByLead('lead-1', 'tenant-1');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('email-1');
  });

  it('should calculate email stats', async () => {
    prisma.email.count
      .mockResolvedValueOnce(100) // totalSent
      .mockResolvedValueOnce(40)  // totalOpened
      .mockResolvedValueOnce(20); // totalClicked

    const stats = await service.getEmailStats('tenant-1');
    expect(stats.totalSent).toBe(100);
    expect(stats.totalOpened).toBe(40);
    expect(stats.totalClicked).toBe(20);
    expect(stats.openRate).toBe(40);
    expect(stats.clickRate).toBe(20);
  });
});
