export const NOTIFICATION_CREATED_TOPIC = 'notification.created';

export interface NotificationCreatedEvent {
  notificationId: string;
  tenantId: string;
  userId?: string | null;
  type: string;
  title: string;
}
