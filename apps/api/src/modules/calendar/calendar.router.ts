import { createTRPCRouter, protectedProcedure } from '../../trpc/trpc';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { CalendarService } from './calendar.service';
import { CalendarSyncService } from './calendar-sync.service';
import { ServicesService } from '../services/services.service';
import {
  CalendarProviderEnum,
  CreateConnectionInputSchema,
  UpdateConnectionInputSchema,
  DeleteConnectionInputSchema,
  CreateAuthUrlInputSchema,
  HandleOAuthCallbackInputSchema,
  RevokeConnectionInputSchema,
  CreateCalendarResourceInputSchema,
  UpdateCalendarResourceInputSchema,
  GetUserConnectionsOutputSchema,
  CreateUserConnectionInputSchema,
  UpdateUserConnectionInputSchema,
  DeleteUserConnectionInputSchema,
} from './calendar-router.types';

// Mensagens de erro em PT e EN
const errorMessages = {
  unauthorized: {
    en: 'Unauthorized',
    pt: 'Não autorizado',
  },
  tenantRequired: {
    en: 'Tenant is required',
    pt: 'Tenant é obrigatório',
  },
};

function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export const createCalendarRouter = (
  calendarService: CalendarService,
  calendarSyncService: CalendarSyncService,
  servicesService: ServicesService,
) =>
  createTRPCRouter({
    // Listar todas as conexões de calendário do tenant (sem tokens sensíveis)
    getConnections: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.tenant) {
        throw new TRPCError({
          code: 'UNAUTHORIZED',
          message: errorMessages.unauthorized.en,
        });
      }

      return calendarService.getConnections(ctx.tenant.id);
    }),

    // Listar serviços de agendamento do tenant (shape alinhado ao frontend settings/services)
    getServices: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.tenant) {
        throw new TRPCError({
          code: 'UNAUTHORIZED',
          message: errorMessages.unauthorized.en,
        });
      }

      const services = await servicesService.list({
        tenantId: ctx.tenant.id,
        locale: 'en',
      });

      return services.map((s) => ({
        id: s.id,
        name: s.name,
        duration: s.durationMin,
      }));
    }),

    // Obter um serviço específico
    getService: protectedProcedure
      .input(z.object({ id: z.string() }))
      .query(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        const service = await servicesService.get({
          tenantId: ctx.tenant.id,
          input: { id: input.id },
          locale: 'en',
        });

        return {
          id: service.id,
          name: service.name,
          duration: service.durationMin,
        };
      }),

    // Criar um serviço de agendamento
    createService: protectedProcedure
      .input(z.object({ name: z.string().min(1), duration: z.number().min(1) }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        const service = await servicesService.create({
          tenantId: ctx.tenant.id,
          input: {
            name: input.name,
            durationMin: input.duration,
            price: 0,
          },
          locale: 'en',
        });

        return {
          id: service.id,
          name: service.name,
          duration: service.durationMin,
        };
      }),

    // Atualizar um serviço de agendamento
    updateService: protectedProcedure
      .input(z.object({ id: z.string(), name: z.string().min(1), duration: z.number().min(1) }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        const service = await servicesService.update({
          tenantId: ctx.tenant.id,
          input: {
            id: input.id,
            name: input.name,
            durationMin: input.duration,
          },
          locale: 'en',
        });

        return {
          id: service.id,
          name: service.name,
          duration: service.durationMin,
        };
      }),

    // Remover um serviço de agendamento
    deleteService: protectedProcedure
      .input(z.object({ id: z.string() }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        await servicesService.delete({
          tenantId: ctx.tenant.id,
          input: { id: input.id },
        });

        return { id: input.id };
      }),

    // Obter a disponibilidade semanal de um serviço
    getAvailability: protectedProcedure
      .input(z.object({ serviceId: z.string() }))
      .query(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        const windows = await (ctx.prisma as any).serviceAvailabilityWindow.findMany({
          where: { serviceId: input.serviceId },
          orderBy: { dayOfWeek: 'asc' },
        });

        return {
          windows: windows.map((w: any) => ({
            day: w.dayOfWeek,
            startTime: minutesToTime(w.startMinutes),
            endTime: minutesToTime(w.endMinutes),
          })),
        };
      }),

    // Atualizar a disponibilidade semanal de um serviço
    updateAvailability: protectedProcedure
      .input(
        z.object({
          serviceId: z.string(),
          weekly: z.array(
            z.object({
              day: z.number().int().min(0).max(6),
              enabled: z.boolean(),
              startTime: z.string().optional(),
              endTime: z.string().optional(),
            })
          ),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        const prisma = ctx.prisma as any;

        for (const window of input.weekly) {
          const startMinutes = timeToMinutes(window.startTime ?? '09:00');
          const endMinutes = timeToMinutes(window.endTime ?? '17:00');

          if (window.enabled) {
            const existing = await prisma.serviceAvailabilityWindow.findFirst({
              where: { serviceId: input.serviceId, dayOfWeek: window.day },
            });

            if (existing) {
              await prisma.serviceAvailabilityWindow.update({
                where: { id: existing.id },
                data: { startMinutes, endMinutes, active: true },
              });
            } else {
              await prisma.serviceAvailabilityWindow.create({
                data: {
                  serviceId: input.serviceId,
                  dayOfWeek: window.day,
                  startMinutes,
                  endMinutes,
                  active: true,
                },
              });
            }
          } else {
            await prisma.serviceAvailabilityWindow.deleteMany({
              where: { serviceId: input.serviceId, dayOfWeek: window.day },
            });
          }
        }

        const windows = await prisma.serviceAvailabilityWindow.findMany({
          where: { serviceId: input.serviceId },
          orderBy: { dayOfWeek: 'asc' },
        });

        return {
          windows: windows.map((w: any) => ({
            day: w.dayOfWeek,
            startTime: minutesToTime(w.startMinutes),
            endTime: minutesToTime(w.endMinutes),
          })),
        };
      }),

    // Listar overrides de disponibilidade de um serviço
    getAvailabilityOverrides: protectedProcedure
      .input(z.object({ serviceId: z.string() }))
      .query(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        const overrides = await (ctx.prisma as any).serviceAvailabilityOverride.findMany({
          where: { serviceId: input.serviceId },
          orderBy: { date: 'asc' },
        });

        return overrides.map((o: any) => ({
          id: o.id,
          date: o.date,
          isBlocked: o.isBlocked,
          timeSlots: (o.timeSlots as Array<{ startTime: string; endTime: string }>) ?? [],
        }));
      }),

    // Criar ou atualizar um override de disponibilidade para uma data
    upsertAvailabilityOverride: protectedProcedure
      .input(
        z.object({
          serviceId: z.string(),
          date: z.string(),
          isBlocked: z.boolean(),
          timeSlots: z.array(
            z.object({
              startTime: z.string(),
              endTime: z.string(),
            })
          ),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        const prisma = ctx.prisma as any;
        const date = new Date(input.date);

        const override = await prisma.serviceAvailabilityOverride.upsert({
          where: {
            serviceId_date: {
              serviceId: input.serviceId,
              date,
            },
          },
          create: {
            serviceId: input.serviceId,
            date,
            isBlocked: input.isBlocked,
            timeSlots: input.timeSlots,
          },
          update: {
            isBlocked: input.isBlocked,
            timeSlots: input.timeSlots,
          },
        });

        return {
          id: override.id,
          date: override.date,
          isBlocked: override.isBlocked,
          timeSlots: (override.timeSlots as Array<{ startTime: string; endTime: string }>) ?? [],
        };
      }),

    // Obter uma conexão específica
    getConnection: protectedProcedure
      .input(DeleteConnectionInputSchema)
      .query(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarService.getConnection({
          id: input.id,
          tenantId: ctx.tenant.id,
        });
      }),

    // Criar uma nova conexão de calendário
    createConnection: protectedProcedure
      .input(CreateConnectionInputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarService.createConnection({
          tenantId: ctx.tenant.id,
          provider: input.provider,
          accessToken: input.accessToken,
          refreshToken: input.refreshToken,
          expiresAt: input.expiresAt,
        });
      }),

    // Atualizar uma conexão existente
    updateConnection: protectedProcedure
      .input(UpdateConnectionInputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarService.updateConnection({
          id: input.id,
          tenantId: ctx.tenant.id,
          accessToken: input.accessToken,
          refreshToken: input.refreshToken,
          expiresAt: input.expiresAt,
        });
      }),

    // Excluir uma conexão
    deleteConnection: protectedProcedure
      .input(DeleteConnectionInputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarService.deleteConnection({
          id: input.id,
          tenantId: ctx.tenant.id,
        });
      }),

    // Criar URL de autorização OAuth2
    createAuthUrl: protectedProcedure
      .input(CreateAuthUrlInputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarService.createAuthUrl({
          provider: input.provider,
          tenantId: ctx.tenant.id,
        });
      }),

    // Processar callback OAuth2
    handleOAuthCallback: protectedProcedure
      .input(HandleOAuthCallbackInputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarService.handleOAuthCallback({
          provider: input.provider,
          code: input.code,
          tenantId: ctx.tenant.id,
        });
      }),

    // Revogar conexão de calendário
    revokeConnection: protectedProcedure
      .input(RevokeConnectionInputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarService.revokeConnection({
          provider: input.provider,
          tenantId: ctx.tenant.id,
        });
      }),

    // === Conexões individuais de calendário (UserCalendarConnection) ===

    // Listar conexões de calendário do usuário atual
    listUserConnections: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.tenant) {
        throw new TRPCError({
          code: 'UNAUTHORIZED',
          message: errorMessages.unauthorized.en,
        });
      }

      if (!ctx.user) {
        throw new TRPCError({
          code: 'UNAUTHORIZED',
          message: errorMessages.unauthorized.en,
        });
      }

      const result = await calendarService.listUserConnections({
        tenantId: ctx.tenant.id,
        userId: ctx.user.id,
      });

      return GetUserConnectionsOutputSchema.parse(result);
    }),

    // Obter uma conexão individual específica do usuário atual
    getUserConnection: protectedProcedure
      .input(DeleteUserConnectionInputSchema)
      .query(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        if (!ctx.user) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarService.getUserConnection({
          id: input.id,
          tenantId: ctx.tenant.id,
          userId: ctx.user.id,
        });
      }),

    // Criar nova conexão de calendário para o usuário atual
    createUserConnection: protectedProcedure
      .input(CreateUserConnectionInputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        if (!ctx.user) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarService.createUserConnection({
          tenantId: ctx.tenant.id,
          userId: ctx.user.id,
          provider: input.provider,
          accessToken: input.accessToken,
          refreshToken: input.refreshToken,
          expiresAt: input.expiresAt,
          primaryCalendarId: input.primaryCalendarId,
        });
      }),

    // Atualizar conexão de calendário do usuário atual
    updateUserConnection: protectedProcedure
      .input(UpdateUserConnectionInputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        if (!ctx.user) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarService.updateUserConnection({
          tenantId: ctx.tenant.id,
          userId: ctx.user.id,
          id: input.id,
          accessToken: input.accessToken,
          refreshToken: input.refreshToken,
          expiresAt: input.expiresAt,
          primaryCalendarId: input.primaryCalendarId,
        });
      }),

    // Excluir conexão de calendário do usuário atual
    deleteUserConnection: protectedProcedure
      .input(DeleteUserConnectionInputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        if (!ctx.user) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarService.deleteUserConnection({
          tenantId: ctx.tenant.id,
          userId: ctx.user.id,
          id: input.id,
        });
      }),

    // Listar recursos de calendário do tenant
    listResources: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.tenant) {
        throw new TRPCError({
          code: 'UNAUTHORIZED',
          message: errorMessages.unauthorized.en,
        });
      }

      return calendarService.listResources(ctx.tenant.id);
    }),

    // Obter um recurso específico
    getResource: protectedProcedure
      .input(z.object({ id: z.string() }))
      .query(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarService.getResource({
          id: input.id,
          tenantId: ctx.tenant.id,
        });
      }),

    // Criar um novo recurso de calendário
    createResource: protectedProcedure
      .input(CreateCalendarResourceInputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarService.createResource({
          tenantId: ctx.tenant.id,
          ...input,
        });
      }),

    // Atualizar um recurso de calendário existente
    updateResource: protectedProcedure
      .input(UpdateCalendarResourceInputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarService.updateResource({
          tenantId: ctx.tenant.id,
          ...input,
        });
      }),

    // Desativar (soft delete) um recurso de calendário
    deleteResource: protectedProcedure
      .input(DeleteConnectionInputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarService.deleteResource({
          tenantId: ctx.tenant.id,
          id: input.id,
        });
      }),

    // ========================================
    // BOT ENDPOINTS - Consulta e Agendamento
    // ========================================

    /**
     * Consulta horários disponíveis para um serviço (usado pelo bot)
     */
    getAvailableSlotsForBot: protectedProcedure
      .input(
        z.object({
          serviceId: z.string(),
          fromDate: z.date().optional(),
          days: z.number().min(1).max(30).optional(),
        }),
      )
      .query(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarService.getAvailableSlotsForBot({
          tenantId: ctx.tenant.id,
          serviceId: input.serviceId,
          fromDate: input.fromDate,
          days: input.days,
        });
      }),

    /**
     * Cria um agendamento a partir de um slot selecionado (usado pelo bot)
     */
    createBookingFromBot: protectedProcedure
      .input(
        z.object({
          serviceId: z.string(),
          resourceId: z.string(),
          slotStart: z.date(),
          customerName: z.string().optional(),
          customerEmail: z.string().email().optional(),
          customerPhone: z.string().optional(),
          conversationId: z.string().optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarService.createBookingFromBot({
          tenantId: ctx.tenant.id,
          serviceId: input.serviceId,
          resourceId: input.resourceId,
          slotStart: input.slotStart,
          customerName: input.customerName,
          customerEmail: input.customerEmail,
          customerPhone: input.customerPhone,
          conversationId: input.conversationId,
        });
      }),

    /**
     * Valida se um horário está dentro do business hours
     */
    validateBusinessHours: protectedProcedure
      .input(
        z.object({
          dateTime: z.date(),
        }),
      )
      .query(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarService.validateBusinessHours({
          tenantId: ctx.tenant.id,
          dateTime: input.dateTime,
        });
      }),

    // ==========================================
    // Two-Way Sync Endpoints
    // ==========================================

    /**
     * Cria um watch channel para sincronização bidirecional
     */
    createSyncChannel: protectedProcedure
      .input(
        z.object({
          connectionId: z.string(),
          calendarId: z.string().optional().default('primary'),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return calendarSyncService.createWatchChannel({
          tenantId: ctx.tenant.id,
          connectionId: input.connectionId,
          calendarId: input.calendarId,
        });
      }),

    /**
     * Força sincronização manual de eventos do Google
     */
    syncFromGoogle: protectedProcedure
      .input(
        z.object({
          connectionId: z.string(),
          calendarId: z.string().optional().default('primary'),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        // Buscar canal existente para pegar syncToken
        const channel = await (ctx.prisma as any).calendarSyncChannel.findFirst({
          where: {
            tenantId: ctx.tenant.id,
            calendarConnectionId: input.connectionId,
            calendarId: input.calendarId,
            active: true,
          },
        });

        return calendarSyncService.syncEventsFromGoogle({
          tenantId: ctx.tenant.id,
          connectionId: input.connectionId,
          calendarId: input.calendarId,
          syncToken: channel?.syncToken,
        });
      }),

    /**
     * Lista canais de sincronização ativos
     */
    getSyncChannels: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.tenant) {
        throw new TRPCError({
          code: 'UNAUTHORIZED',
          message: errorMessages.unauthorized.en,
        });
      }

      return (ctx.prisma as any).calendarSyncChannel.findMany({
        where: {
          tenantId: ctx.tenant.id,
          active: true,
        },
        include: {
          connection: {
            select: {
              id: true,
              provider: true,
              createdAt: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });
    }),

    /**
     * Lista conflitos de sincronização pendentes
     */
    getSyncConflicts: protectedProcedure
      .input(
        z.object({
          resolved: z.boolean().optional(),
        }),
      )
      .query(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        const where: any = {
          tenantId: ctx.tenant.id,
        };

        if (input.resolved !== undefined) {
          where.resolvedAt = input.resolved ? { not: null } : null;
        }

        return (ctx.prisma as any).calendarSyncConflict.findMany({
          where,
          include: {
            booking: {
              select: {
                id: true,
                customerName: true,
                start: true,
                end: true,
                status: true,
              },
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
          take: 50,
        });
      }),

    /**
     * Renova canais que estão expirando
     */
    renewSyncChannels: protectedProcedure.mutation(async ({ ctx }) => {
      if (!ctx.tenant) {
        throw new TRPCError({
          code: 'UNAUTHORIZED',
          message: errorMessages.unauthorized.en,
        });
      }

      return calendarSyncService.renewExpiringChannels();
    }),

    /**
     * Lista todos os agendamentos do tenant
     */
    getBookings: protectedProcedure
      .input(
        z.object({
          status: z.enum(['PENDING', 'CONFIRMED', 'CANCELED', 'COMPLETED', 'ALL']).optional(),
          search: z.string().optional(),
          limit: z.number().min(1).max(200).optional().default(50),
          offset: z.number().min(0).optional().default(0),
        }),
      )
      .query(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        const where: any = {
          tenantId: ctx.tenant.id,
        };

        // Filter by status
        if (input.status && input.status !== 'ALL') {
          where.status = input.status;
        }

        // Filter: show bookings from 1 hour ago onwards
        const oneHourAgo = new Date();
        oneHourAgo.setHours(oneHourAgo.getHours() - 1);
        where.start = {
          gte: oneHourAgo,
        };

        // Search filter
        if (input.search) {
          where.OR = [
            { customerName: { contains: input.search, mode: 'insensitive' } },
            { customerEmail: { contains: input.search, mode: 'insensitive' } },
            { customerPhone: { contains: input.search, mode: 'insensitive' } },
          ];
        }

        const [bookings, total] = await Promise.all([
          (ctx.prisma as any).calendarBooking.findMany({
            where,
            distinct: ['id'], // Evita duplicatas
            include: {
              service: {
                select: {
                  id: true,
                  name: true,
                  durationMin: true,
                  price: true,
                },
              },
              resource: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
            orderBy: {
              start: 'asc', // Ordenar por data/hora crescente (próximos agendamentos primeiro)
            },
            take: input.limit,
            skip: input.offset,
          }),
          (ctx.prisma as any).calendarBooking.count({ where }),
        ]);

        return {
          bookings,
          total,
          hasMore: input.offset + input.limit < total,
        };
      }),

    /**
     * Remove eventos pessoais sincronizados indevidamente
     */
    cleanupPersonalEvents: protectedProcedure
      .input(
        z.object({
          customerNamePattern: z.string().optional(),
          withoutService: z.boolean().optional(),
          dryRun: z.boolean().optional().default(true),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        const where: any = {
          tenantId: ctx.tenant.id,
          providerEventId: { not: null }, // Apenas eventos sincronizados
        };

        // Filtrar por nome do cliente
        if (input.customerNamePattern) {
          where.customerName = {
            contains: input.customerNamePattern,
            mode: 'insensitive',
          };
        }

        // Filtrar eventos sem serviço
        if (input.withoutService) {
          where.serviceId = null;
        }

        // Dry run: apenas contar
        if (input.dryRun) {
          const count = await (ctx.prisma as any).calendarBooking.count({ where });
          const preview = await (ctx.prisma as any).calendarBooking.findMany({
            where,
            select: {
              id: true,
              customerName: true,
              start: true,
              end: true,
              providerEventId: true,
            },
            take: 10,
          });

          return {
            dryRun: true,
            count,
            preview,
            message: `${count} eventos serão removidos. Execute com dryRun=false para confirmar.`,
          };
        }

        // Executar remoção
        const result = await (ctx.prisma as any).calendarBooking.deleteMany({ where });

        return {
          dryRun: false,
          deleted: result.count,
          message: `${result.count} eventos pessoais removidos com sucesso.`,
        };
      }),

    /**
     * Atualizar status ou dados de um agendamento
     */
    updateBooking: protectedProcedure
      .input(
        z.object({
          bookingId: z.string(),
          status: z.enum(['PENDING', 'CONFIRMED', 'CANCELED', 'COMPLETED']).optional(),
          customerName: z.string().optional(),
          customerEmail: z.string().email().optional(),
          customerPhone: z.string().optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        const { bookingId, ...updateData } = input;

        // Verificar se o booking pertence ao tenant
        const booking = await (ctx.prisma as any).calendarBooking.findFirst({
          where: {
            id: bookingId,
            tenantId: ctx.tenant.id,
          },
        });

        if (!booking) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Agendamento não encontrado',
          });
        }

        // Atualizar booking
        const updated = await (ctx.prisma as any).calendarBooking.update({
          where: { id: bookingId },
          data: updateData,
        });

        return { success: true, booking: updated };
      }),

    /**
     * Cancelar um agendamento
     */
    cancelBooking: protectedProcedure
      .input(z.object({ bookingId: z.string() }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        // Verificar se o booking pertence ao tenant
        const booking = await (ctx.prisma as any).calendarBooking.findFirst({
          where: {
            id: input.bookingId,
            tenantId: ctx.tenant.id,
          },
        });

        if (!booking) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Agendamento não encontrado',
          });
        }

        // Cancelar booking
        const canceled = await (ctx.prisma as any).calendarBooking.update({
          where: { id: input.bookingId },
          data: { status: 'CANCELED' },
        });

        return { success: true, booking: canceled };
      }),

    /**
     * Deletar um agendamento
     */
    deleteBooking: protectedProcedure
      .input(z.object({ bookingId: z.string() }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        // Verificar se o booking pertence ao tenant
        const booking = await (ctx.prisma as any).calendarBooking.findFirst({
          where: {
            id: input.bookingId,
            tenantId: ctx.tenant.id,
          },
        });

        if (!booking) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Agendamento não encontrado',
          });
        }

        // Deletar booking
        await (ctx.prisma as any).calendarBooking.delete({
          where: { id: input.bookingId },
        });

        return { success: true };
      }),
  });
