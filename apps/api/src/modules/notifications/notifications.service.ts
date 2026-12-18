import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationType } from '@prisma/client';
import type { MessageBroker } from '@flowforge/messaging';
import { MESSAGE_BROKER } from '../../messaging/messaging.constants';
import { NOTIFICATION_CREATED_TOPIC, type NotificationCreatedEvent } from './notification.events';

export interface CreateNotificationParams {
  tenantId: string;
  userId?: string;
  type: NotificationType;
  title: string;
  message: string;
  metadata?: Record<string, any>;
  actionUrl?: string;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(MESSAGE_BROKER) private readonly messageBroker: MessageBroker,
  ) {}

  /**
   * Create a new notification
   */
  async createNotification(params: CreateNotificationParams) {
    const notification = await this.prisma.notification.create({
      data: {
        tenantId: params.tenantId,
        userId: params.userId,
        type: params.type,
        title: params.title,
        message: params.message,
        metadata: params.metadata || {},
        actionUrl: params.actionUrl,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    await this.emitNotificationEvent({
      notificationId: notification.id,
      tenantId: notification.tenantId,
      userId: notification.userId,
      type: notification.type,
      title: notification.title,
    });

    return notification;
  }

  /**
   * Get notifications for a tenant/user
   */
  async getNotifications(params: {
    tenantId: string;
    userId?: string;
    unreadOnly?: boolean;
    limit?: number;
  }) {
    const { tenantId, userId, unreadOnly = false, limit = 50 } = params;

    const where: any = { tenantId };
    
    if (userId) {
      where.OR = [
        { userId },
        { userId: null }, // Tenant-wide notifications
      ];
    }

    if (unreadOnly) {
      where.read = false;
    }

    return this.prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  /**
   * Mark notification as read
   */
  async markAsRead(notificationId: string) {
    return this.prisma.notification.update({
      where: { id: notificationId },
      data: {
        read: true,
        readAt: new Date(),
      },
    });
  }

  /**
   * Mark all notifications as read for a user
   */
  async markAllAsRead(params: { tenantId: string; userId?: string }) {
    const { tenantId, userId } = params;

    const where: any = { tenantId, read: false };
    
    if (userId) {
      where.OR = [
        { userId },
        { userId: null },
      ];
    }

    return this.prisma.notification.updateMany({
      where,
      data: {
        read: true,
        readAt: new Date(),
      },
    });
  }

  /**
   * Get unread count
   */
  async getUnreadCount(params: { tenantId: string; userId?: string }) {
    const { tenantId, userId } = params;

    const where: any = { tenantId, read: false };
    
    if (userId) {
      where.OR = [
        { userId },
        { userId: null },
      ];
    }

    return this.prisma.notification.count({ where });
  }

  private async emitNotificationEvent(event: NotificationCreatedEvent): Promise<void> {
    await this.messageBroker.publish<NotificationCreatedEvent>(NOTIFICATION_CREATED_TOPIC, event, {
      tenantId: event.tenantId,
      correlationId: event.notificationId,
    });
  }

  /**
   * Delete old notifications (cleanup)
   */
  async deleteOldNotifications(policy?: {
    daysOld: number;
    policyVersion: string;
    approvalReference: string;
  }) {
    const policyVersion = policy?.policyVersion.trim();
    const approvalReference = policy?.approvalReference.trim();
    if (
      !policy ||
      !Number.isInteger(policy.daysOld) ||
      policy.daysOld < 1 ||
      policy.daysOld > 3650 ||
      !policyVersion ||
      !approvalReference
    ) {
      return { count: 0 };
    }

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - policy.daysOld);

    const result = await this.prisma.notification.deleteMany({
      where: {
        createdAt: { lt: cutoffDate },
        read: true,
      },
    });
    return result;
  }

  /**
   * Helper: Create booking notification
   */
  async notifyBookingCreated(params: {
    tenantId: string;
    bookingId: string;
    serviceName: string;
    customerName?: string;
    dateTime: Date;
  }) {
    const { tenantId, bookingId, serviceName, customerName, dateTime } = params;

    const formattedDate = dateTime.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
    const formattedTime = dateTime.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });

    return this.createNotification({
      tenantId,
      type: 'BOOKING_CREATED',
      title: 'Novo Agendamento',
      message: `${customerName || 'Cliente'} agendou ${serviceName} para ${formattedDate} às ${formattedTime}`,
      metadata: {
        bookingId,
        serviceName,
        customerName,
        dateTime: dateTime.toISOString(),
      },
      actionUrl: `/bookings`,
    });
  }

  /**
   * Helper: Create booking cancellation notification
   */
  async notifyBookingCanceled(params: {
    tenantId: string;
    bookingId: string;
    serviceName: string;
    customerName?: string;
    dateTime: Date;
  }) {
    const { tenantId, bookingId, serviceName, customerName, dateTime } = params;

    const formattedDate = dateTime.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
    });
    const formattedTime = dateTime.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });

    return this.createNotification({
      tenantId,
      type: 'BOOKING_CANCELED',
      title: 'Agendamento Cancelado',
      message: `${customerName || 'Cliente'} cancelou ${serviceName} de ${formattedDate} às ${formattedTime}`,
      metadata: {
        bookingId,
        serviceName,
        customerName,
        dateTime: dateTime.toISOString(),
      },
      actionUrl: `/bookings`,
    });
  }

  /**
   * Helper: Create job failure notification
   */
  async notifyJobFailed(params: {
    tenantId: string;
    jobId: string;
    jobType: string;
    attempt: number;
    maxAttempts: number;
    error: string;
    actionUrl?: string;
  }) {
    const { tenantId, jobId, jobType, attempt, maxAttempts, error, actionUrl } = params;

    return this.createNotification({
      tenantId,
      type: NotificationType.JOB_FAILED,
      title: 'Falha em tarefa em segundo plano',
      message: `Job ${jobType} falhou (tentativa ${attempt}/${maxAttempts}). Erro: ${error}`,
      metadata: {
        jobId,
        jobType,
        attempt,
        maxAttempts,
        error,
      },
      actionUrl: actionUrl ?? '/crm/jobs',
    });
  }

  /**
   * Helper: Create handover notification
   */
  async notifyHandoverRequested(params: {
    tenantId: string;
    conversationId: string;
    customerName?: string;
    reason?: string;
  }) {
    const { tenantId, conversationId, customerName, reason } = params;

    return this.createNotification({
      tenantId,
      type: 'HANDOVER_REQUESTED',
      title: 'Transferência Solicitada',
      message: `${customerName || 'Cliente'} solicitou atendimento humano${reason ? `: ${reason}` : ''}`,
      metadata: {
        conversationId,
        customerName,
        reason,
      },
      actionUrl: `/inbox?conversation=${conversationId}`,
    });
  }
}
