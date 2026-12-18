import { Test, TestingModule } from '@nestjs/testing';
import { NotificationsService } from './notifications.service';
import { PrismaService } from '../../prisma/prisma.service';
import { MESSAGE_BROKER } from '../../messaging/messaging.constants';
import { NotificationType } from '@prisma/client';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let prisma: any;
  let messageBroker: any;

  const mockNotification = {
    id: 'notif-1',
    tenantId: 'tenant-1',
    userId: 'user-1',
    type: NotificationType.BOOKING_CREATED,
    title: 'Novo Agendamento',
    message: 'Cliente agendou Consultoria',
    metadata: {},
    actionUrl: '/bookings',
    read: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    prisma = {
      notification: {
        create: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        count: jest.fn(),
        deleteMany: jest.fn(),
      },
    };

    messageBroker = {
      publish: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: PrismaService, useValue: prisma },
        { provide: MESSAGE_BROKER, useValue: messageBroker },
      ],
    }).compile();

    service = module.get<NotificationsService>(NotificationsService);
  });

  it('does not delete notifications without a versioned approval reference', async () => {
    await expect(service.deleteOldNotifications()).resolves.toEqual({ count: 0 });
    expect(prisma.notification.deleteMany).not.toHaveBeenCalled();
  });

  it('deletes only read notifications under an explicitly approved period', async () => {
    prisma.notification.deleteMany.mockResolvedValue({ count: 2 });

    await expect(service.deleteOldNotifications({
      daysOld: 30,
      policyVersion: 'notification-retention-v1',
      approvalReference: 'approval-123',
    })).resolves.toEqual({ count: 2 });

    expect(prisma.notification.deleteMany).toHaveBeenCalledWith({
      where: { read: true, createdAt: { lt: expect.any(Date) } },
    });
  });

  it('should create notification and emit broker event', async () => {
    prisma.notification.create.mockResolvedValue(mockNotification);

    const result = await service.createNotification({
      tenantId: 'tenant-1',
      userId: 'user-1',
      type: NotificationType.BOOKING_CREATED,
      title: 'Novo Agendamento',
      message: 'Cliente agendou Consultoria',
    });

    expect(result.id).toBe('notif-1');
    expect(prisma.notification.create).toHaveBeenCalled();
    expect(messageBroker.publish).toHaveBeenCalled();
  });

  it('should get notifications for a tenant and user', async () => {
    prisma.notification.findMany.mockResolvedValue([mockNotification]);

    const result = await service.getNotifications({
      tenantId: 'tenant-1',
      userId: 'user-1',
    });

    expect(result).toHaveLength(1);
    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: 'tenant-1',
        }),
      }),
    );
  });

  it('should mark notification as read', async () => {
    prisma.notification.update.mockResolvedValue({
      ...mockNotification,
      read: true,
      readAt: new Date(),
    });

    const result = await service.markAsRead('notif-1');
    expect(result.read).toBe(true);
    expect(prisma.notification.update).toHaveBeenCalledWith({
      where: { id: 'notif-1' },
      data: expect.objectContaining({ read: true }),
    });
  });

  it('should count unread notifications', async () => {
    prisma.notification.count.mockResolvedValue(3);

    const count = await service.getUnreadCount({ tenantId: 'tenant-1', userId: 'user-1' });
    expect(count).toBe(3);
  });
});
