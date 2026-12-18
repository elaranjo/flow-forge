import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { TRPCError } from '@trpc/server';
import { ConfigService } from '@nestjs/config';
import { GoogleCalendarConnector } from './connectors/google-calendar.connector';
import { OutlookCalendarConnector } from './connectors/outlook-calendar.connector';
import type { CalendarEvent, CreateEventInput, UpdateEventInput } from './connectors/google-calendar.connector';
import { createHash } from 'crypto';
import { NotificationsService } from '../notifications/notifications.service';
import { getAppUrl } from '../../config/url.utils';
import { CustomerTimelineService } from '../activity/customer-timeline.service';
import {
  CalendarProvider,
  TimeSlot,
  ResourceTimeSlot,
  CreateAppointmentInput,
  UpdateAppointmentInput,
} from './calendar.types';

export { CalendarProvider };
export type { TimeSlot, ResourceTimeSlot, CreateAppointmentInput, UpdateAppointmentInput };

type ServiceAvailabilityConfig = {
  bufferMin?: number | null;
  availableFrom?: Date | null;
  availableUntil?: Date | null;
  windows?: Array<{
    dayOfWeek: number;
    startMinutes: number;
    endMinutes: number;
    active?: boolean;
  }>;
};

/**
 * Serviço para gerenciar conexões com calendários externos e agendamentos
 */
@Injectable()
export class CalendarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly googleCalendar: GoogleCalendarConnector,
    private readonly outlookCalendar: OutlookCalendarConnector,
    private readonly notificationsService: NotificationsService,
    @Optional() private readonly timeline?: CustomerTimelineService,
  ) {}

  private readonly logger = new Logger(CalendarService.name);

  /**
   * Mensagens de erro em PT e EN
   */
  private errorMessages = {
    tenantRequired: {
      en: 'Tenant is required',
      pt: 'Tenant é obrigatório',
    },
    connectionNotFound: {
      en: 'Calendar connection not found',
      pt: 'Conexão com calendário não encontrada',
    },
    providerRequired: {
      en: 'Calendar provider is required',
      pt: 'Provedor de calendário é obrigatório',
    },
    accessTokenRequired: {
      en: 'Access token is required',
      pt: 'Token de acesso é obrigatório',
    },
    connectionExists: {
      en: 'Calendar connection already exists for this provider',
      pt: 'Já existe uma conexão com este provedor de calendário',
    },
    invalidProvider: {
      en: 'Invalid calendar provider',
      pt: 'Provedor de calendário inválido',
    },
    oauthFailed: {
      en: 'OAuth authentication failed',
      pt: 'Falha na autenticação OAuth',
    },
    invalidCode: {
      en: 'Invalid authorization code',
      pt: 'Código de autorização inválido',
    },
    noActiveConnection: {
      en: 'No active calendar connection found for this tenant',
      pt: 'Nenhuma conexão de calendário ativa encontrada para este tenant',
    },
    invalidDate: {
      en: 'Invalid date',
      pt: 'Data inválida',
    },
    invalidDuration: {
      en: 'Invalid duration. Must be greater than 0',
      pt: 'Duração inválida. Deve ser maior que 0',
    },
    appointmentNotFound: {
      en: 'Appointment not found',
      pt: 'Agendamento não encontrado',
    },
    noAvailableSlots: {
      en: 'No available time slots for the selected date',
      pt: 'Nenhum horário disponível para a data selecionada',
    },
  };

  /**
   * Configurações OAuth2 para cada provedor
   */
  private getOAuthConfig(provider: CalendarProvider) {
    const baseUrl = getAppUrl(this.configService);
    
    if (provider === CalendarProvider.GOOGLE) {
      return {
        clientId: this.configService.get<string>('GOOGLE_CLIENT_ID'),
        clientSecret: this.configService.get<string>('GOOGLE_CLIENT_SECRET'),
        redirectUri: `${baseUrl}/api/calendar/oauth/callback/google`,
        authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
        tokenUrl: 'https://oauth2.googleapis.com/token',
        scopes: [
          'https://www.googleapis.com/auth/calendar.readonly',
          'https://www.googleapis.com/auth/calendar.events',
        ],
      };
    }
    
    if (provider === CalendarProvider.OUTLOOK) {
      return {
        clientId: this.configService.get<string>('OUTLOOK_CLIENT_ID'),
        clientSecret: this.configService.get<string>('OUTLOOK_CLIENT_SECRET'),
        redirectUri: `${baseUrl}/api/calendar/oauth/callback/outlook`,
        authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
        tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
        scopes: [
          'https://graph.microsoft.com/Calendars.Read',
          'https://graph.microsoft.com/Calendars.ReadWrite',
        ],
      };
    }
    
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: this.errorMessages.invalidProvider.en,
    });
  };

  /**
   * Lista todas as conexões de calendário de um tenant
   */
  async listConnections(tenantId: string) {
    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    // Usando o Prisma Client de forma dinâmica para acessar o modelo que ainda não foi gerado
    // Isso é temporário até que o Prisma Client seja atualizado com o novo modelo
    return (this.prisma as any).calendarConnection.findMany({
      where: {
        tenantId,
      },
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
        provider: true,
        expiresAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  /**
   * Obtém uma conexão de calendário específica
   */
  async getConnection(params: { id: string; tenantId: string }) {
    const { id, tenantId } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    const connection = await (this.prisma as any).calendarConnection.findFirst({
      where: {
        id,
        tenantId,
      },
    });

    if (!connection) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: this.errorMessages.connectionNotFound.en,
      });
    }

    return connection;
  }

  /**
   * Cria uma nova conexão de calendário
   */
  async createConnection(params: {
    tenantId: string;
    provider: CalendarProvider;
    accessToken: string;
    refreshToken?: string;
    expiresAt?: Date;
  }) {
    const { tenantId, provider, accessToken, refreshToken, expiresAt } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    if (!provider) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.providerRequired.en,
      });
    }

    if (!accessToken) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.accessTokenRequired.en,
      });
    }

    // Verificar se já existe uma conexão para este provedor
    const existingConnection = await (this.prisma as any).calendarConnection.findFirst({
      where: {
        tenantId,
        provider,
      },
    });

    if (existingConnection) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.connectionExists.en,
      });
    }

    return (this.prisma as any).calendarConnection.create({
      data: {
        tenantId,
        provider,
        accessToken,
        refreshToken,
        expiresAt,
      },
    });
  }

  /**
   * Atualiza uma conexão de calendário existente
   */
  async updateConnection(params: {
    id: string;
    tenantId: string;
    accessToken?: string;
    refreshToken?: string;
    expiresAt?: Date;
  }) {
    const { id, tenantId, accessToken, refreshToken, expiresAt } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    // Verificar se a conexão existe
    const connection = await (this.prisma as any).calendarConnection.findFirst({
      where: {
        id,
        tenantId,
      },
    });

    if (!connection) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: this.errorMessages.connectionNotFound.en,
      });
    }

    return (this.prisma as any).calendarConnection.update({
      where: {
        id,
      },
      data: {
        accessToken: accessToken || connection.accessToken,
        refreshToken: refreshToken !== undefined ? refreshToken : connection.refreshToken,
        expiresAt: expiresAt || connection.expiresAt,
      },
    });
  }

  /**
   * Remove uma conexão de calendário
   */
  async deleteConnection(params: { id: string; tenantId: string }) {
    const { id, tenantId } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    // Verificar se a conexão existe
    const connection = await (this.prisma as any).calendarConnection.findFirst({
      where: {
        id,
        tenantId,
      },
    });

    if (!connection) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: this.errorMessages.connectionNotFound.en,
      });
    }

    return (this.prisma as any).calendarConnection.delete({
      where: {
        id,
      },
    });
  }

  /**
   * Gera a URL de autorização OAuth2
   */
  async createAuthUrl(params: { provider: CalendarProvider; tenantId: string }) {
    const { provider, tenantId } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    const config = this.getOAuthConfig(provider);
    
    if (!config.clientId) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'OAuth client not configured',
      });
    }

    const params_url = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      response_type: 'code',
      scope: config.scopes.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      state: tenantId, // Pass tenantId as state for validation
    });

    return {
      authUrl: `${config.authUrl}?${params_url.toString()}`,
      provider,
    };
  }

  /**
   * Calcula slots disponíveis para um serviço específico considerando recursos de agenda
   *
   * - Usa CalendarResource (profissionais/linhas) ativos do tenant
   * - Usa CalendarBooking como fonte de ocupação
   * - Ignora por enquanto eventos externos diretos do Google/Outlook (conectores ainda são stubs)
   */
  async getAvailableSlotsForService(params: {
    tenantId: string;
    serviceId: string;
    from?: Date;
    days?: number; // quantidade de dias a partir de "from" (padrão: 7)
  }): Promise<ResourceTimeSlot[]> {
    const { tenantId, serviceId } = params;
    const days = params.days ?? 7;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    const service = await this.prisma.service.findFirst({
      where: {
        id: serviceId,
        tenantId,
        active: true,
      },
      select: {
        id: true,
        durationMin: true,
        bufferMin: true,
        availableFrom: true,
        availableUntil: true,
        availabilityWindows: {
          select: {
            dayOfWeek: true,
            startMinutes: true,
            endMinutes: true,
            active: true,
          },
          orderBy: [{ dayOfWeek: 'asc' }, { startMinutes: 'asc' }],
        },
      },
    });

    if (!service) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Service not found for scheduling',
      });
    }

    const serviceDuration = service.durationMin;
    if (!serviceDuration || serviceDuration <= 0) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.invalidDuration.en,
      });
    }

    const availabilityConfig: ServiceAvailabilityConfig = {
      bufferMin: service.bufferMin ?? 0,
      availableFrom: service.availableFrom ?? null,
      availableUntil: service.availableUntil ?? null,
      windows:
        service.availabilityWindows?.map((window) => ({
          dayOfWeek: window.dayOfWeek,
          startMinutes: window.startMinutes,
          endMinutes: window.endMinutes,
          active: window.active,
        })) ?? [],
    };

    this.logger.log(`getAvailableSlotsForService - Service: ${serviceId}`);
    this.logger.debug({ windows: availabilityConfig.windows }, 'Availability windows');
    this.logger.log(`Service duration: ${serviceDuration} minutes`);

    const fromDate = params.from ? new Date(params.from) : new Date();
    fromDate.setHours(0, 0, 0, 0);
    this.logger.log(`From date: ${fromDate.toISOString()}, Days: ${days}`);

    const resources = await (this.prisma as any).calendarResource.findMany({
      where: {
        tenantId,
        active: true,
      },
      orderBy: {
        name: 'asc',
      },
    });

    this.logger.log(`Resources found: ${resources.length}`);

    const businessHours = this.getBusinessHours();

    if (!resources || resources.length === 0) {
      const fallbackSlots: ResourceTimeSlot[] = [];
      const date = new Date(fromDate);
      for (let i = 0; i < days; i++) {
        const day = new Date(date);
        const slots = await this.getAvailableSlots({
          tenantId,
          date: day,
          serviceDuration,
          config: availabilityConfig,
        });
        fallbackSlots.push(
          ...slots.map((slot) => ({
            ...slot,
            resourceId: 'default',
          })),
        );
        date.setDate(date.getDate() + 1);
      }
      return fallbackSlots;
    }

    // Buscar business hours do tenant
    const tenantBusinessHoursData = await this.getBusinessHoursForTenant(tenantId);

    const result: ResourceTimeSlot[] = [];

    for (let dayOffset = 0; dayOffset < days; dayOffset++) {
      const day = new Date(fromDate);
      day.setDate(day.getDate() + dayOffset);

      const dayWindows = this.getDailyWindows(
        day,
        availabilityConfig,
        businessHours,
        tenantBusinessHoursData.configured ? tenantBusinessHoursData.daySchedules : undefined,
      );
      this.logger.log(`Day: ${day.toISOString().split('T')[0]}, dayOfWeek: ${day.getDay()}, Windows: ${dayWindows.length}`);
      if (dayWindows.length === 0) {
        this.logger.debug('No windows for this day, skipping');
        continue;
      }

      const dayWindowStart = dayWindows[0].start;
      const dayWindowEnd = dayWindows[dayWindows.length - 1].end;

      for (const resource of resources) {
        const capacity: number = resource.capacity ?? 1;

        const bookings = await (this.prisma as any).calendarBooking.findMany({
          where: {
            tenantId,
            resourceId: resource.id,
            status: {
              not: 'CANCELED',
            },
            start: {
              lt: dayWindowEnd,
            },
            end: {
              gt: dayWindowStart,
            },
          },
          select: {
            start: true,
            end: true,
          },
        });

        for (const window of dayWindows) {
          result.push(
            ...this.generateResourceSlotsForWindow({
              windowStart: window.start,
              windowEnd: window.end,
              serviceDuration,
              bufferMin: availabilityConfig.bufferMin ?? 0,
              bookings,
              capacity,
              resourceId: resource.id,
            }),
          );
        }
      }
    }

    return result;
  }

  /**
   * Processa o callback OAuth2 e armazena os tokens
   */
  async handleOAuthCallback(params: {
    provider: CalendarProvider;
    code: string;
    tenantId: string;
  }) {
    const { provider, code, tenantId } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    if (!code) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.invalidCode.en,
      });
    }

    const config = this.getOAuthConfig(provider);

    try {
      // Exchange authorization code for tokens
      const tokenResponse = await fetch(config.tokenUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: config.clientId!,
          client_secret: config.clientSecret!,
          code,
          redirect_uri: config.redirectUri,
          grant_type: 'authorization_code',
        }),
      });

      if (!tokenResponse.ok) {
        throw new Error('Token exchange failed');
      }

      const tokenData = await tokenResponse.json();

      // Calculate expiration date
      const expiresAt = tokenData.expires_in
        ? new Date(Date.now() + tokenData.expires_in * 1000)
        : null;

      // Check if connection already exists
      const existingConnection = await (this.prisma as any).calendarConnection.findFirst({
        where: {
          tenantId,
          provider,
        },
      });

      if (existingConnection) {
        // Update existing connection
        return (this.prisma as any).calendarConnection.update({
          where: {
            id: existingConnection.id,
          },
          data: {
            accessToken: tokenData.access_token,
            refreshToken: tokenData.refresh_token || existingConnection.refreshToken,
            expiresAt,
          },
        });
      }

      // Create new connection
      return (this.prisma as any).calendarConnection.create({
        data: {
          tenantId,
          provider,
          accessToken: tokenData.access_token,
          refreshToken: tokenData.refresh_token,
          expiresAt,
        },
      });
    } catch (error) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: this.errorMessages.oauthFailed.en,
      });
    }
  }

  /**
   * Revoga uma conexão de calendário
   */
  async revokeConnection(params: { provider: CalendarProvider; tenantId: string }) {
    const { provider, tenantId } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    // Find the connection
    const connection = await (this.prisma as any).calendarConnection.findFirst({
      where: {
        tenantId,
        provider,
      },
    });

    if (!connection) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: this.errorMessages.connectionNotFound.en,
      });
    }

    const config = this.getOAuthConfig(provider);

    // Revoke the token with the provider
    try {
      if (provider === CalendarProvider.GOOGLE) {
        await fetch(`https://oauth2.googleapis.com/revoke?token=${connection.accessToken}`, {
          method: 'POST',
        });
      } else if (provider === CalendarProvider.OUTLOOK) {
        // Outlook doesn't have a revoke endpoint, just delete the connection
      }
    } catch (error) {
      // Continue even if revocation fails
      this.logger.error({ error }, 'Failed to revoke token with provider');
    }

    // Delete the connection from database
    return (this.prisma as any).calendarConnection.delete({
      where: {
        id: connection.id,
      },
    });
  }

  /**
   * Lista todas as conexões de calendário (sem tokens sensíveis)
   */
  async getConnections(tenantId: string) {
    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    const connections = await (this.prisma as any).calendarConnection.findMany({
      where: {
        tenantId,
      },
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
        provider: true,
        expiresAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return connections;
  }

  /**
   * Lista conexões de calendário individuais do usuário (UserCalendarConnection) sem tokens sensíveis
   */
  async listUserConnections(params: { tenantId: string; userId: string }) {
    const { tenantId, userId } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    if (!userId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'User is required',
      });
    }

    const connections = await (this.prisma as any).userCalendarConnection.findMany({
      where: {
        tenantId,
        userId,
      },
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
        provider: true,
        primaryCalendarId: true,
        expiresAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return connections;
  }

  /**
   * Obtém uma conexão individual específica do usuário
   */
  async getUserConnection(params: { tenantId: string; userId: string; id: string }) {
    const { tenantId, userId, id } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    if (!userId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'User is required',
      });
    }

    const connection = await (this.prisma as any).userCalendarConnection.findFirst({
      where: {
        id,
        tenantId,
        userId,
      },
    });

    if (!connection) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: this.errorMessages.connectionNotFound.en,
      });
    }

    return connection;
  }

  /**
   * Cria uma nova conexão de calendário individual para o usuário
   */
  async createUserConnection(params: {
    tenantId: string;
    userId: string;
    provider: CalendarProvider;
    accessToken: string;
    refreshToken?: string;
    expiresAt?: Date;
    primaryCalendarId?: string;
  }) {
    const { tenantId, userId, provider, accessToken, refreshToken, expiresAt, primaryCalendarId } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    if (!userId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'User is required',
      });
    }

    if (!provider) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.providerRequired.en,
      });
    }

    if (!accessToken) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.accessTokenRequired.en,
      });
    }

    // Verificar se já existe uma conexão para este provedor e usuário
    const existingConnection = await (this.prisma as any).userCalendarConnection.findFirst({
      where: {
        tenantId,
        userId,
        provider,
      },
    });

    if (existingConnection) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.connectionExists.en,
      });
    }

    return (this.prisma as any).userCalendarConnection.create({
      data: {
        tenantId,
        userId,
        provider,
        accessToken,
        refreshToken,
        expiresAt,
        primaryCalendarId,
      },
    });
  }

  /**
   * Atualiza uma conexão de calendário individual do usuário
   */
  async updateUserConnection(params: {
    tenantId: string;
    userId: string;
    id: string;
    accessToken?: string;
    refreshToken?: string;
    expiresAt?: Date;
    primaryCalendarId?: string | null;
  }) {
    const { tenantId, userId, id, accessToken, refreshToken, expiresAt, primaryCalendarId } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    if (!userId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'User is required',
      });
    }

    const existing = await (this.prisma as any).userCalendarConnection.findFirst({
      where: {
        id,
        tenantId,
        userId,
      },
    });

    if (!existing) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: this.errorMessages.connectionNotFound.en,
      });
    }

    const data: any = {};
    if (accessToken !== undefined) data.accessToken = accessToken;
    if (refreshToken !== undefined) data.refreshToken = refreshToken;
    if (expiresAt !== undefined) data.expiresAt = expiresAt;
    if (primaryCalendarId !== undefined) data.primaryCalendarId = primaryCalendarId;

    return (this.prisma as any).userCalendarConnection.update({
      where: {
        id,
      },
      data,
    });
  }

  /**
   * Remove uma conexão de calendário individual do usuário
   */
  async deleteUserConnection(params: { tenantId: string; userId: string; id: string }) {
    const { tenantId, userId, id } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    if (!userId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'User is required',
      });
    }

    const existing = await (this.prisma as any).userCalendarConnection.findFirst({
      where: {
        id,
        tenantId,
        userId,
      },
    });

    if (!existing) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: this.errorMessages.connectionNotFound.en,
      });
    }

    return (this.prisma as any).userCalendarConnection.delete({
      where: {
        id,
      },
    });
  }

  /**
   * Lista recursos de calendário (profissionais, salas, linhas, etc.) do tenant
   */
  async listResources(tenantId: string) {
    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    const resources = await (this.prisma as any).calendarResource.findMany({
      where: {
        tenantId,
      },
      orderBy: {
        name: 'asc',
      },
    });

    return resources;
  }

  /**
   * Obtém um recurso de calendário específico do tenant
   */
  async getResource(params: { tenantId: string; id: string }) {
    const { tenantId, id } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    const resource = await (this.prisma as any).calendarResource.findFirst({
      where: {
        id,
        tenantId,
      },
    });

    if (!resource) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Calendar resource not found',
      });
    }

    return resource;
  }

  /**
   * Cria um novo recurso de calendário para o tenant
   */
  async createResource(params: {
    tenantId: string;
    name: string;
    type: string;
    calendarMode?: string;
    externalCalendarId?: string | null;
    userId?: string | null;
    capacity?: number;
    durationDefaultMinutes?: number;
  }) {
    const {
      tenantId,
      name,
      type,
      calendarMode,
      externalCalendarId,
      userId,
      capacity,
      durationDefaultMinutes,
    } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    if (!name || !type) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Name and type are required for calendar resource',
      });
    }

    const resource = await (this.prisma as any).calendarResource.create({
      data: {
        tenantId,
        name,
        type, // Prisma enum CalendarResourceType
        calendarMode: calendarMode ?? 'TENANT', // Prisma enum CalendarMode
        externalCalendarId: externalCalendarId ?? null,
        userId: userId ?? null,
        capacity: capacity ?? 1,
        durationDefaultMinutes: durationDefaultMinutes ?? null,
      },
    });

    return resource;
  }

  /**
   * Atualiza um recurso de calendário existente
   */
  async updateResource(params: {
    tenantId: string;
    id: string;
    name?: string;
    calendarMode?: string;
    externalCalendarId?: string | null;
    userId?: string | null;
    capacity?: number;
    durationDefaultMinutes?: number;
    active?: boolean;
  }) {
    const {
      tenantId,
      id,
      name,
      calendarMode,
      externalCalendarId,
      userId,
      capacity,
      durationDefaultMinutes,
      active,
    } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    const existing = await (this.prisma as any).calendarResource.findFirst({
      where: {
        id,
        tenantId,
      },
    });

    if (!existing) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Calendar resource not found',
      });
    }

    const data: any = {};
    if (name !== undefined) data.name = name;
    if (calendarMode !== undefined) data.calendarMode = calendarMode;
    if (externalCalendarId !== undefined) data.externalCalendarId = externalCalendarId;
    if (userId !== undefined) data.userId = userId;
    if (capacity !== undefined) data.capacity = capacity;
    if (durationDefaultMinutes !== undefined) data.durationDefaultMinutes = durationDefaultMinutes;
    if (active !== undefined) data.active = active;

    const updated = await (this.prisma as any).calendarResource.update({
      where: {
        id,
      },
      data,
    });

    return updated;
  }

  /**
   * Desativa (soft delete) um recurso de calendário do tenant
   */
  async deleteResource(params: { tenantId: string; id: string }) {
    const { tenantId, id } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    const existing = await (this.prisma as any).calendarResource.findFirst({
      where: {
        id,
        tenantId,
      },
    });

    if (!existing) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Calendar resource not found',
      });
    }

    const updated = await (this.prisma as any).calendarResource.update({
      where: {
        id,
      },
      data: {
        active: false,
      },
    });

    return updated;
  }

  /**
   * Detecta qual provedor o tenant usa
   */
  private async detectProvider(tenantId: string): Promise<{
    provider: CalendarProvider;
    connection: any;
  }> {
    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    // Buscar qualquer conexão ativa do tenant
    const connection = await (this.prisma as any).calendarConnection.findFirst({
      where: {
        tenantId,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (!connection) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: this.errorMessages.noActiveConnection.en,
      });
    }

    return {
      provider: connection.provider as CalendarProvider,
      connection,
    };
  }

  /**
   * Obtém o conector apropriado baseado no provedor
   */
  private getConnector(provider: CalendarProvider) {
    if (provider === CalendarProvider.GOOGLE) {
      return this.googleCalendar;
    }
    if (provider === CalendarProvider.OUTLOOK) {
      return this.outlookCalendar;
    }
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: this.errorMessages.invalidProvider.en,
    });
  }

  /**
   * Cria um hash do conteúdo do evento para detectar mudanças (two-way sync)
   */
  private createContentHash(event: {
    title: string;
    start: Date;
    end: Date;
    description?: string;
    location?: string;
  }): string {
    const content = JSON.stringify({
      title: event.title,
      start: event.start.toISOString(),
      end: event.end.toISOString(),
      description: event.description || '',
      location: event.location || '',
    });
    return createHash('sha256').update(content).digest('hex');
  }

  /**
   * Obtém horário comercial do tenant
   * Retorna horário padrão (9h-18h) se não configurado
   */
  private async getBusinessHoursForTenant(tenantId: string): Promise<{
    configured: boolean;
    daySchedules: Array<{
      dayOfWeek: number;
      active: boolean;
      intervals: Array<{ start: string; end: string }>;
    }>;
  }> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { businessHours: true },
    });

    if (!tenant || !tenant.businessHours) {
      return {
        configured: false,
        daySchedules: [],
      };
    }

    return {
      configured: true,
      daySchedules: tenant.businessHours as any[],
    };
  }

  /**
   * @deprecated Use getBusinessHoursForTenant instead
   * Mantido para compatibilidade com código legado
   */
  private getBusinessHours(): { start: number; end: number } {
    return {
      start: 9, // 9h
      end: 18, // 18h
    };
  }

  /**
   * Obtém horários disponíveis para agendamento
   */
  async getAvailableSlots(params: {
    tenantId: string;
    date: Date;
    serviceDuration: number;
    config?: ServiceAvailabilityConfig;
  }): Promise<TimeSlot[]> {
    const { tenantId, date, serviceDuration, config } = params;

    if (!date || isNaN(date.getTime())) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.invalidDate.en,
      });
    }

    if (!serviceDuration || serviceDuration <= 0) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.invalidDuration.en,
      });
    }

    // Detectar provedor
    const { provider } = await this.detectProvider(tenantId);
    const connector = this.getConnector(provider);

    // Buscar eventos do dia
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const existingEvents = await connector.listEvents({
      tenantId,
      start: startOfDay,
      end: endOfDay,
    });

    const businessHours = this.getBusinessHours();
    const availabilityConfig: ServiceAvailabilityConfig = config ?? {};
    
    // Buscar business hours do tenant
    const tenantBusinessHoursData = await this.getBusinessHoursForTenant(tenantId);
    
    const dayWindows = this.getDailyWindows(
      date,
      availabilityConfig,
      businessHours,
      tenantBusinessHoursData.configured ? tenantBusinessHoursData.daySchedules : undefined,
    );

    if (dayWindows.length === 0) {
      return [];
    }

    const bookings = existingEvents.map((event) => ({
      start: new Date(event.start),
      end: new Date(event.end),
    }));

    const slots: TimeSlot[] = [];

    for (const window of dayWindows) {
      const resourceSlots = this.generateResourceSlotsForWindow({
        windowStart: window.start,
        windowEnd: window.end,
        serviceDuration,
        bufferMin: availabilityConfig.bufferMin ?? 0,
        bookings,
        capacity: 1,
        resourceId: 'default',
      });

      slots.push(
        ...resourceSlots.map((slot) => ({
          start: slot.start,
          end: slot.end,
          available: slot.available,
        })),
      );
    }

    return slots;
  }

  /**
   * Calcula as janelas de disponibilidade para um dia específico
   * Prioridade:
   * 1. Service Availability Windows (se configuradas e ativas)
   * 2. Tenant Business Hours (se configuradas)
   * 3. Horário padrão 9h-18h
   */
  private getDailyWindows(
    targetDate: Date,
    config: ServiceAvailabilityConfig,
    businessHours: { start: number; end: number },
    tenantBusinessHours?: Array<{
      dayOfWeek: number;
      active: boolean;
      intervals: Array<{ start: string; end: string }>;
    }>,
  ) {
    const dayOfWeek = targetDate.getDay();
    const serviceWindows = config.windows ?? [];

    // 1. Verificar se o serviço tem availability windows configuradas para este dia
    const applicableServiceWindows = serviceWindows.filter((window) => {
      if (window.dayOfWeek !== dayOfWeek) {
        return false;
      }
      if (window.active === false) {
        return false;
      }
      return true;
    });

    // Se o serviço tem windows configuradas, usar elas (prioridade 1)
    if (applicableServiceWindows.length > 0) {
      return applicableServiceWindows
        .map((window) => this.buildWindowRange(targetDate, window.startMinutes, window.endMinutes))
        .filter((window) => window.start < window.end)
        .sort((a, b) => a.start.getTime() - b.start.getTime());
    }

    // 2. Se não tem service windows, verificar business hours do tenant
    if (tenantBusinessHours && tenantBusinessHours.length > 0) {
      const tenantDayConfig = tenantBusinessHours.find((day) => day.dayOfWeek === dayOfWeek);
      
      if (tenantDayConfig && tenantDayConfig.active && tenantDayConfig.intervals.length > 0) {
        return tenantDayConfig.intervals
          .map((interval) => {
            const [startHour, startMin] = interval.start.split(':').map(Number);
            const [endHour, endMin] = interval.end.split(':').map(Number);
            const startMinutes = startHour * 60 + startMin;
            const endMinutes = endHour * 60 + endMin;
            return this.buildWindowRange(targetDate, startMinutes, endMinutes);
          })
          .filter((window) => window.start < window.end)
          .sort((a, b) => a.start.getTime() - b.start.getTime());
      }

      // Se o dia não está ativo no business hours, retornar vazio
      if (tenantDayConfig && !tenantDayConfig.active) {
        return [];
      }
    }

    // 3. Fallback para horário padrão (9h-18h)
    const startMinutes = businessHours.start * 60;
    const endMinutes = businessHours.end * 60;
    return [
      this.buildWindowRange(targetDate, startMinutes, endMinutes),
    ];
  }

  private buildWindowRange(targetDate: Date, startMinutes: number, endMinutes: number) {
    const windowStart = new Date(targetDate);
    windowStart.setHours(0, 0, 0, 0);
    windowStart.setMinutes(startMinutes);

    const windowEnd = new Date(targetDate);
    windowEnd.setHours(0, 0, 0, 0);
    windowEnd.setMinutes(endMinutes);

    return { start: windowStart, end: windowEnd };
  }

  private generateResourceSlotsForWindow(params: {
    windowStart: Date;
    windowEnd: Date;
    serviceDuration: number;
    bufferMin: number;
    bookings: { start: Date; end: Date }[];
    capacity: number;
    resourceId: string;
  }): ResourceTimeSlot[] {
    const { windowStart, windowEnd, serviceDuration, bufferMin, bookings, capacity, resourceId } = params;

    const slots: ResourceTimeSlot[] = [];
    const durationMs = serviceDuration * 60000;
    const bufferMs = bufferMin * 60000;
    const now = new Date();

    let start = new Date(windowStart);

    while (start.getTime() + durationMs <= windowEnd.getTime()) {
      const end = new Date(start.getTime() + durationMs);
      
      // Filtrar horários passados - não mostrar slots que já passaram
      if (end.getTime() <= now.getTime()) {
        start = new Date(start.getTime() + durationMs);
        continue;
      }
      
      const slotStartWithBuffer = new Date(start.getTime() - bufferMs);
      const slotEndWithBuffer = new Date(end.getTime() + bufferMs);

      const overlaps = bookings.filter(
        (booking) => booking.start < slotEndWithBuffer && booking.end > slotStartWithBuffer,
      );

      const available = overlaps.length < capacity;

      slots.push({
        start: new Date(start),
        end: new Date(end),
        available,
        resourceId,
      });

      start = new Date(start.getTime() + durationMs);
    }

    return slots;
  }

  /**
   * Cria um novo agendamento
   */
  async createAppointment(params: {
    tenantId: string;
    appointment: CreateAppointmentInput;
  }): Promise<CalendarEvent> {
    const { tenantId, appointment } = params;

    if (!appointment.date || isNaN(appointment.date.getTime())) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.invalidDate.en,
      });
    }

    if (!appointment.duration || appointment.duration <= 0) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.invalidDuration.en,
      });
    }

    // Detectar provedor
    const { provider } = await this.detectProvider(tenantId);
    const connector = this.getConnector(provider);

    // Calcular data de término
    const endDate = new Date(appointment.date);
    endDate.setMinutes(endDate.getMinutes() + appointment.duration);

    // Criar evento no calendário
    const event = await connector.createEvent({
      tenantId,
      event: {
        title: appointment.title,
        start: appointment.date,
        end: endDate,
        customerName: appointment.customerName,
        description: appointment.description,
        location: appointment.location,
      },
    });

    return event;
  }

  /**
   * Atualiza um agendamento existente
   */
  async updateAppointment(params: {
    tenantId: string;
    update: UpdateAppointmentInput;
  }): Promise<CalendarEvent> {
    const { tenantId, update } = params;

    if (!update.eventId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.appointmentNotFound.en,
      });
    }

    if (update.date && isNaN(update.date.getTime())) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.invalidDate.en,
      });
    }

    if (update.duration !== undefined && update.duration <= 0) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.invalidDuration.en,
      });
    }

    // Detectar provedor
    const { provider } = await this.detectProvider(tenantId);
    const connector = this.getConnector(provider);

    // Preparar atualizações
    const updates: UpdateEventInput = {
      title: update.title,
      customerName: update.customerName,
      description: update.description,
      location: update.location,
    };

    // Se data ou duração mudaram, recalcular início e fim
    if (update.date) {
      updates.start = update.date;
      if (update.duration) {
        const endDate = new Date(update.date);
        endDate.setMinutes(endDate.getMinutes() + update.duration);
        updates.end = endDate;
      }
    }

    // Atualizar evento no calendário
    const event = await connector.updateEvent({
      tenantId,
      eventId: update.eventId,
      updates,
    });

    return event;
  }

  /**
   * Cancela um agendamento
   */
  async cancelAppointment(params: {
    tenantId: string;
    eventId: string;
  }): Promise<void> {
    const { tenantId, eventId } = params;

    if (!eventId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.appointmentNotFound.en,
      });
    }

    // Detectar provedor
    const { provider } = await this.detectProvider(tenantId);
    const connector = this.getConnector(provider);

    // Deletar evento do calendário
    await connector.deleteEvent({
      tenantId,
      eventId,
    });
  }

  async getUpcomingBookings(params: {
    tenantId: string;
    conversationId?: string;
    from?: Date;
    limit?: number;
  }) {
    const { tenantId, conversationId, from, limit } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    const fromDate = from ? new Date(from) : new Date();

    const where: any = {
      tenantId,
      status: {
        not: 'CANCELED',
      },
      start: {
        gte: fromDate,
      },
    };

    if (conversationId) {
      where.conversationId = conversationId;
    }

    const bookings = await (this.prisma as any).calendarBooking.findMany({
      where,
      orderBy: {
        start: 'asc',
      },
      take: limit ?? 50,
      select: {
        id: true,
        start: true,
        end: true,
        status: true,
        serviceId: true,
        resourceId: true,
      },
    });

    return bookings;
  }

  async createBookingForService(params: {
    tenantId: string;
    resourceId: string;
    serviceId: string;
    start: Date;
    customerName?: string;
    customerEmail?: string;
    customerPhone?: string;
    conversationId?: string;
    location?: string;
    description?: string;
  }): Promise<{
    bookingId: string;
    eventId?: string;
    start: Date;
    end: Date;
    resourceId: string;
    serviceId: string;
    calendarSyncFailed?: boolean;
    calendarSyncError?: string;
  }> {
    const {
      tenantId,
      resourceId,
      serviceId,
      start,
      customerName,
      customerEmail,
      customerPhone,
      conversationId,
      location,
      description,
    } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    if (!resourceId || !serviceId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'ResourceId and serviceId are required',
      });
    }

    if (!start || isNaN(start.getTime())) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.invalidDate.en,
      });
    }

    const resource = await (this.prisma as any).calendarResource.findFirst({
      where: {
        id: resourceId,
        tenantId,
        active: true,
      },
      select: {
        id: true,
        capacity: true,
        durationDefaultMinutes: true,
      },
    });

    if (!resource) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Calendar resource not found',
      });
    }

    const service = await this.prisma.service.findFirst({
      where: {
        id: serviceId,
        tenantId,
        active: true,
      },
      select: {
        id: true,
        name: true,
        durationMin: true,
      },
    });

    if (!service) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Service not found for booking',
      });
    }

    const duration = service.durationMin || resource.durationDefaultMinutes;
    if (!duration || duration <= 0) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.invalidDuration.en,
      });
    }

    const capacity: number = resource.capacity ?? 1;

    const startDate = new Date(start);
    const endDate = new Date(start);
    endDate.setMinutes(endDate.getMinutes() + duration);

    const overlappingCount = await (this.prisma as any).calendarBooking.count({
      where: {
        tenantId,
        resourceId,
        status: {
          not: 'CANCELED',
        },
        start: {
          lt: endDate,
        },
        end: {
          gt: startDate,
        },
      },
    });

    if (overlappingCount >= capacity) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.noAvailableSlots.en,
      });
    }

    // Tentar criar evento no calendário externo (Google, Outlook, etc.) com retry
    let event: CalendarEvent | null = null;
    let provider: CalendarProvider | null = null;
    let calendarSyncError: Error | null = null;

    try {
      const providerData = await this.detectProvider(tenantId);
      provider = providerData.provider;
      const connector = this.getConnector(provider);

      this.logger.log({ provider, service: service.name, start: startDate, end: endDate }, 'Creating event in external calendar');

      // Retry com backoff exponencial (3 tentativas)
      const maxRetries = 3;
      let lastError: Error | null = null;
      
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          event = await connector.createEvent({
            tenantId,
            event: {
              title: service.name,
              start: startDate,
              end: endDate,
              customerName,
              description,
              location,
            },
          });
          
          this.logger.log(`Event created successfully on attempt ${attempt}: ${event?.id}`);
          break; // Sucesso, sair do loop
        } catch (err) {
          lastError = err as Error;
          this.logger.error({ err }, `Attempt ${attempt}/${maxRetries} failed`);

          if (attempt < maxRetries) {
            const delayMs = Math.pow(2, attempt - 1) * 1000;
            this.logger.log(`Retrying in ${delayMs}ms...`);
            await new Promise(resolve => setTimeout(resolve, delayMs));
          }
        }
      }
      
      if (!event && lastError) {
        throw lastError;
      }
    } catch (error) {
      calendarSyncError = error as Error;
      this.logger.error({ error }, 'Failed to create event in external calendar after all retries');
      // Continuar mesmo se falhar - o agendamento será salvo no banco de dados
      // mas vamos marcar como erro para avisar o usuário
    }

    // Calcular hash do conteúdo para two-way sync
    const contentHash = event ? this.createContentHash({
      title: service.name,
      start: startDate,
      end: endDate,
      description,
      location,
    }) : undefined;

    const booking = await (this.prisma as any).calendarBooking.create({
      data: {
        tenantId,
        resourceId,
        serviceId: service.id,
        conversationId,
        customerName,
        customerEmail,
        customerPhone,
        start: startDate,
        end: endDate,
        status: 'CONFIRMED',
        providerEventId: event?.id,
        // Two-way sync fields
        providerEventEtag: event?.etag,
        providerEventSequence: event?.sequence,
        providerUpdatedAt: event?.updated,
        contentHash,
        lastSyncedAt: event ? new Date() : undefined,
        syncStatus: event ? 'synced' : 'pending',
        metadata: provider ? { provider } : {},
      },
    });

    if (this.timeline && conversationId) {
      const conversation = await this.prisma.conversation.findFirst({ where: { id: conversationId, tenantId }, select: { contactId: true, leadId: true, dealId: true } });
      if (conversation) {
        const [contact, lead, deal] = await Promise.all([
          conversation.contactId ? this.prisma.contact.findFirst({ where: { id: conversation.contactId, tenantId }, select: { id: true, companyId: true } }) : null,
          conversation.leadId ? this.prisma.lead.findFirst({ where: { id: conversation.leadId, tenantId }, select: { id: true, companyId: true, contactId: true } }) : null,
          conversation.dealId ? this.prisma.deal.findFirst({ where: { id: conversation.dealId, tenantId }, select: { id: true, companyId: true, contactId: true, leadId: true } }) : null,
        ]);
        const contactId = contact?.id ?? deal?.contactId ?? lead?.contactId ?? null;
        const linkedContact = contact ?? (contactId ? await this.prisma.contact.findFirst({ where: { id: contactId, tenantId }, select: { id: true, companyId: true } }) : null);
        await this.timeline.record({ tenantId, sourceType: 'MEETING', sourceId: booking.id, eventType: 'meeting_scheduled', occurredAt: booking.start,
          channel: 'CALENDAR', contactId: linkedContact?.id ?? null, companyId: deal?.companyId ?? lead?.companyId ?? linkedContact?.companyId ?? null,
          leadId: lead?.id ?? deal?.leadId ?? null, dealId: deal?.id ?? null });
      }
    }

    return {
      bookingId: booking.id,
      eventId: event?.id,
      start: booking.start,
      end: booking.end,
      resourceId: booking.resourceId,
      serviceId: booking.serviceId,
      calendarSyncFailed: calendarSyncError !== null,
      calendarSyncError: calendarSyncError?.message,
    };
  }

  async cancelBooking(params: {
    tenantId: string;
    bookingId: string;
  }): Promise<void> {
    const { tenantId, bookingId } = params;

    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    if (!bookingId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.appointmentNotFound.en,
      });
    }

    const booking = await (this.prisma as any).calendarBooking.findFirst({
      where: {
        id: bookingId,
        tenantId,
      },
      select: {
        id: true,
        providerEventId: true,
        start: true,
        customerName: true,
        service: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!booking) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: this.errorMessages.appointmentNotFound.en,
      });
    }

    if (booking.providerEventId) {
      try {
        const { provider } = await this.detectProvider(tenantId);
        const connector = this.getConnector(provider);
        await connector.deleteEvent({
          tenantId,
          eventId: booking.providerEventId,
        });
      } catch (error) {
        this.logger.error({ error, bookingId: booking.id }, 'Failed to delete external event for booking');
      }
    }

    await (this.prisma as any).calendarBooking.update({
      where: {
        id: bookingId,
      },
      data: {
        status: 'CANCELED',
      },
    });

    // Criar notificação
    try {
      await this.notificationsService.notifyBookingCanceled({
        tenantId,
        bookingId,
        serviceName: booking.service?.name || 'Serviço',
        customerName: booking.customerName,
        dateTime: booking.start,
      });
    } catch (error) {
      this.logger.error({ error }, 'Failed to create notification (cancel)');
    }
  }

  /**
   * ========================================
   * BOT HELPER METHODS
   * ========================================
   * Métodos simplificados para o bot consultar e agendar
   */

  /**
   * Consulta horários disponíveis para um serviço (usado pelo bot)
   * Retorna slots formatados para apresentação ao usuário
   */
  async getAvailableSlotsForBot(params: {
    tenantId: string;
    serviceId: string;
    fromDate?: Date;
    days?: number;
  }): Promise<{
    serviceId: string;
    serviceName: string;
    slots: Array<{
      index: number;
      start: Date;
      end: Date;
      resourceId: string;
      formattedDate: string;
      formattedTime: string;
    }>;
  }> {
    const { tenantId, serviceId, fromDate, days = 7 } = params;

    // Buscar informações do serviço
    const service = await this.prisma.service.findFirst({
      where: {
        id: serviceId,
        tenantId,
        active: true,
      },
      select: {
        id: true,
        name: true,
      },
    });

    if (!service) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Service not found',
      });
    }

    // Buscar slots disponíveis
    const availableSlots = await this.getAvailableSlotsForService({
      tenantId,
      serviceId,
      from: fromDate,
      days,
    });

    // Filtrar apenas slots disponíveis e formatar
    const formattedSlots = availableSlots
      .filter((slot) => slot.available)
      .map((slot, index) => {
        const date = new Date(slot.start);
        const formattedDate = date.toLocaleDateString('pt-BR', {
          weekday: 'long',
          day: '2-digit',
          month: 'long',
        });
        const formattedTime = date.toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
        });

        return {
          index: index + 1,
          start: slot.start,
          end: slot.end,
          resourceId: slot.resourceId,
          formattedDate,
          formattedTime,
        };
      });

    return {
      serviceId: service.id,
      serviceName: service.name,
      slots: formattedSlots,
    };
  }

  /**
   * Cria um agendamento a partir de um slot selecionado pelo bot
   */
  async createBookingFromBot(params: {
    tenantId: string;
    serviceId: string;
    resourceId: string;
    slotStart: Date;
    customerName?: string;
    customerEmail?: string;
    customerPhone?: string;
    conversationId?: string;
  }): Promise<{
    success: boolean;
    bookingId: string;
    eventId?: string;
    start: Date;
    end: Date;
    serviceName: string;
    formattedDate: string;
    formattedTime: string;
    calendarSyncFailed?: boolean;
    calendarSyncError?: string;
  }> {
    const {
      tenantId,
      serviceId,
      resourceId,
      slotStart,
      customerName,
      customerEmail,
      customerPhone,
      conversationId,
    } = params;

    // Buscar informações do serviço
    const service = await this.prisma.service.findFirst({
      where: {
        id: serviceId,
        tenantId,
        active: true,
      },
      select: {
        id: true,
        name: true,
        description: true,
      },
    });

    if (!service) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Service not found',
      });
    }

    // Se o resourceId é 'default', criar ou buscar recurso padrão
    let finalResourceId = resourceId;
    if (resourceId === 'default') {
      const defaultResource = await (this.prisma as any).calendarResource.findFirst({
        where: {
          tenantId,
          active: true,
        },
        select: {
          id: true,
        },
      });

      if (!defaultResource) {
        // Criar recurso padrão se não existir
        const newResource = await (this.prisma as any).calendarResource.create({
          data: {
            tenantId,
            name: 'Recurso Padrão',
            type: 'PERSON',
            calendarMode: 'TENANT',
            capacity: 1,
            durationDefaultMinutes: 60,
            active: true,
          },
        });
        finalResourceId = newResource.id;
      } else {
        finalResourceId = defaultResource.id;
      }
    }

    // Criar o agendamento
    const booking = await this.createBookingForService({
      tenantId,
      resourceId: finalResourceId,
      serviceId,
      start: slotStart,
      customerName,
      customerEmail,
      customerPhone,
      conversationId,
      description: service.description || undefined,
    });

    // Criar notificação
    try {
      await this.notificationsService.notifyBookingCreated({
        tenantId,
        bookingId: booking.bookingId,
        serviceName: service.name,
        customerName,
        dateTime: booking.start,
      });
    } catch (error) {
      this.logger.error({ error }, 'Failed to create notification');
    }

    // Formatar resposta
    const formattedDate = booking.start.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
    const formattedTime = booking.start.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });

    return {
      success: true,
      bookingId: booking.bookingId,
      eventId: booking.eventId,
      start: booking.start,
      end: booking.end,
      serviceName: service.name,
      formattedDate,
      formattedTime,
      calendarSyncFailed: booking.calendarSyncFailed,
      calendarSyncError: booking.calendarSyncError,
    };
  }

  /**
   * Valida se um horário está dentro do business hours da empresa
   */
  async validateBusinessHours(params: {
    tenantId: string;
    dateTime: Date;
  }): Promise<{ isValid: boolean; reason?: string }> {
    const { tenantId, dateTime } = params;

    // Buscar business hours do tenant
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { businessHours: true },
    });

    if (!tenant || !tenant.businessHours) {
      // Se não houver business hours configurado, permitir qualquer horário
      return { isValid: true };
    }

    const businessHours = tenant.businessHours as any[];
    const dayOfWeek = dateTime.getDay();
    const timeInMinutes = dateTime.getHours() * 60 + dateTime.getMinutes();

    // Buscar configuração do dia da semana
    const dayConfig = businessHours.find((day) => day.dayOfWeek === dayOfWeek);

    if (!dayConfig || !dayConfig.active) {
      return {
        isValid: false,
        reason: 'A empresa não funciona neste dia da semana',
      };
    }

    // Verificar se o horário está dentro de algum intervalo
    const isWithinInterval = dayConfig.intervals.some((interval: any) => {
      const [startHour, startMin] = interval.start.split(':').map(Number);
      const [endHour, endMin] = interval.end.split(':').map(Number);
      const startMinutes = startHour * 60 + startMin;
      const endMinutes = endHour * 60 + endMin;

      return timeInMinutes >= startMinutes && timeInMinutes < endMinutes;
    });

    if (!isWithinInterval) {
      return {
        isValid: false,
        reason: 'Este horário está fora do horário de funcionamento da empresa',
      };
    }

    return { isValid: true };
  }
}
