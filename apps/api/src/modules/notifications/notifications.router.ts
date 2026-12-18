import { z } from 'zod';
import { protectedProcedure, createTRPCRouter } from '../../trpc/trpc';
import { NotificationsService } from './notifications.service';

export const createNotificationsRouter = (notificationsService: NotificationsService) =>
  createTRPCRouter({
    /**
     * Get notifications
     */
    getNotifications: protectedProcedure
      .input(
        z.object({
          unreadOnly: z.boolean().optional(),
          limit: z.number().min(1).max(100).optional(),
        }),
      )
      .query(async ({ ctx, input }) => {
        return notificationsService.getNotifications({
          tenantId: ctx.tenant.id,
          userId: ctx.user.id,
          unreadOnly: input.unreadOnly,
          limit: input.limit,
        });
      }),

    /**
     * Get unread count
     */
    getUnreadCount: protectedProcedure.query(async ({ ctx }) => {
      return notificationsService.getUnreadCount({
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
      });
    }),

    /**
     * Mark notification as read
     */
    markAsRead: protectedProcedure
      .input(z.object({ notificationId: z.string() }))
      .mutation(async ({ input }) => {
        return notificationsService.markAsRead(input.notificationId);
      }),

    /**
     * Mark all as read
     */
    markAllAsRead: protectedProcedure.mutation(async ({ ctx }) => {
      return notificationsService.markAllAsRead({
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
      });
    }),
  });
