import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { TRPCError } from '@trpc/server';
import { google } from 'googleapis';
import { CalendarProvider } from '../calendar.service';

/**
 * Interface para eventos do calendário
 */
export interface CalendarEvent {
  id: string;
  title: string;
  description?: string;
  start: Date;
  end: Date;
  customerName?: string;
  location?: string;
  attendees?: string[];
  // Campos para two-way sync
  etag?: string;
  sequence?: number;
  updated?: Date;
}

/**
 * Interface para criar eventos
 */
export interface CreateEventInput {
  title: string;
  start: Date;
  end: Date;
  customerName?: string;
  description?: string;
  location?: string;
  attendees?: string[];
  // Metadados para filtrar sincronização
  tenantId?: string;
  bookingId?: string;
}

/**
 * Interface para atualizar eventos
 */
export interface UpdateEventInput {
  title?: string;
  start?: Date;
  end?: Date;
  customerName?: string;
  description?: string;
  location?: string;
  attendees?: string[];
}

/**
 * Conector para Google Calendar API
 * Gerencia operações CRUD de eventos no Google Calendar
 */
@Injectable()
export class GoogleCalendarConnector {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  private readonly logger = new Logger(GoogleCalendarConnector.name);

  /**
   * Mensagens de erro em PT e EN
   */
  private errorMessages = {
    connectionNotFound: {
      en: 'Google Calendar connection not found for this tenant',
      pt: 'Conexão com Google Calendar não encontrada para este tenant',
    },
    tokenExpired: {
      en: 'Access token expired. Please reconnect your calendar',
      pt: 'Token de acesso expirado. Por favor, reconecte seu calendário',
    },
    apiError: {
      en: 'Failed to communicate with Google Calendar API',
      pt: 'Falha ao comunicar com a API do Google Calendar',
    },
    eventNotFound: {
      en: 'Event not found',
      pt: 'Evento não encontrado',
    },
    invalidDateRange: {
      en: 'Invalid date range',
      pt: 'Intervalo de datas inválido',
    },
    tenantRequired: {
      en: 'Tenant is required',
      pt: 'Tenant é obrigatório',
    },
    refreshTokenMissing: {
      en: 'Missing refresh token. Please reconnect your calendar',
      pt: 'Refresh token não encontrado. Por favor, reconecte seu calendário',
    },
  };

  /**
   * Obtém a conexão do Google Calendar para o tenant
   */
  private async getConnection(tenantId: string) {
    if (!tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.tenantRequired.en,
      });
    }

    const connection = await (this.prisma as any).calendarConnection.findFirst({
      where: {
        tenantId,
        provider: CalendarProvider.GOOGLE,
      },
    });

    if (!connection) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: this.errorMessages.connectionNotFound.en,
      });
    }

    if (this.isTokenExpired(connection.expiresAt)) {
      return this.refreshAccessToken(connection);
    }

    return connection;
  }

  private isTokenExpired(expiresAt?: Date | string | null) {
    if (!expiresAt) {
      return false;
    }

    const expiryDate = new Date(expiresAt);
    const safetyWindowMs = 60_000; // 1 minuto
    return expiryDate.getTime() - safetyWindowMs <= Date.now();
  }

  private createOAuthClient() {
    const clientId = this.configService.get<string>('GOOGLE_CLIENT_ID');
    const clientSecret = this.configService.get<string>('GOOGLE_CLIENT_SECRET');

    if (!clientId || !clientSecret) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: this.errorMessages.apiError.en,
      });
    }

    return new google.auth.OAuth2(clientId, clientSecret);
  }

  /**
   * Atualiza o access token usando o refresh token
   */
  private async refreshAccessToken(connection: any) {
    if (!connection.refreshToken) {
      throw new TRPCError({
        code: 'UNAUTHORIZED',
        message: this.errorMessages.refreshTokenMissing.en,
      });
    }

    try {
      const oauth2Client = this.createOAuthClient();
      oauth2Client.setCredentials({ refresh_token: connection.refreshToken });
      const { credentials } = await oauth2Client.refreshAccessToken();
      const { access_token, expiry_date } = credentials;

      if (!access_token) {
        throw new Error('No access token returned');
      }

      const updatedConnection = await (this.prisma as any).calendarConnection.update({
        where: { id: connection.id },
        data: {
          accessToken: access_token,
          expiresAt: expiry_date ? new Date(expiry_date) : null,
        },
      });

      return updatedConnection;
    } catch (error) {
      throw new TRPCError({
        code: 'UNAUTHORIZED',
        message: this.errorMessages.tokenExpired.en,
      });
    }
  }

  /**
   * Lista eventos do calendário em um intervalo de datas
   */
  async listEvents(params: {
    tenantId: string;
    start: Date;
    end: Date;
  }): Promise<CalendarEvent[]> {
    const { tenantId, start, end } = params;

    if (start >= end) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: this.errorMessages.invalidDateRange.en,
      });
    }

    const connection = await this.getConnection(tenantId);

    try {
      // Configurar OAuth2 client
      const oauth2Client = this.createOAuthClient();
      oauth2Client.setCredentials({
        access_token: connection.accessToken,
        refresh_token: connection.refreshToken,
      });

      const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

      this.logger.log(`Listing events for tenant ${tenantId} from ${start} to ${end}`);

      const response = await calendar.events.list({
        calendarId: 'primary',
        timeMin: start.toISOString(),
        timeMax: end.toISOString(),
        singleEvents: true,
        orderBy: 'startTime',
      });

      return (
        response.data.items?.map((event) => ({
          id: event.id!,
          title: event.summary || 'Untitled',
          description: event.description || undefined,
          start: new Date(event.start?.dateTime || event.start?.date!),
          end: new Date(event.end?.dateTime || event.end?.date!),
          location: event.location || undefined,
          attendees: event.attendees?.map((a) => a.email!),
        })) || []
      );
    } catch (error) {
      this.logger.error({ error }, 'Error listing events');
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: this.errorMessages.apiError.en,
      });
    }
  }

  /**
   * Cria um novo evento no calendário
   */
  async createEvent(params: {
    tenantId: string;
    event: CreateEventInput;
  }): Promise<CalendarEvent> {
    const { tenantId, event } = params;

    const connection = await this.getConnection(tenantId);

    try {
      // Configurar OAuth2 client
      const oauth2Client = this.createOAuthClient();
      oauth2Client.setCredentials({
        access_token: connection.accessToken,
        refresh_token: connection.refreshToken,
      });

      const calendar = google.calendar({ version: 'v3', auth: oauth2Client });
      
      // Preparar descrição com nome do cliente
      const description = event.customerName
        ? `Cliente: ${event.customerName}\n\n${event.description || ''}`
        : event.description;

      this.logger.log({ title: event.title, start: event.start, end: event.end }, `Creating event for tenant ${tenantId}`);

      const response = await calendar.events.insert({
        calendarId: 'primary',
        requestBody: {
          summary: event.title,
          description,
          location: event.location,
          start: {
            dateTime: event.start.toISOString(),
            timeZone: 'America/Sao_Paulo',
          },
          end: {
            dateTime: event.end.toISOString(),
            timeZone: 'America/Sao_Paulo',
          },
          attendees: event.attendees?.map(email => ({ email })),
          // Marcar evento como criado pelo Ciberforge para filtrar na sincronização
          extendedProperties: {
            private: {
              source: 'flowforge',
              tenantId: event.tenantId || '',
              bookingId: event.bookingId || '',
              version: '1.0',
            },
          },
        },
      }) as any;

      this.logger.log(`Event created successfully: ${response.data.id}`);

      return {
        id: response.data.id!,
        title: response.data.summary!,
        description: response.data.description || undefined,
        start: new Date(response.data.start?.dateTime!),
        end: new Date(response.data.end?.dateTime!),
        customerName: event.customerName,
        location: response.data.location || undefined,
        attendees: response.data.attendees?.map((a: { email?: string | null }) => a.email!),
        // Campos para two-way sync
        etag: response.data.etag || undefined,
        sequence: response.data.sequence || undefined,
        updated: response.data.updated ? new Date(response.data.updated) : undefined,
      };
    } catch (error) {
      this.logger.error({ error }, 'Error creating event');
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: this.errorMessages.apiError.en,
      });
    }
  }

  /**
   * Atualiza um evento existente no calendário
   */
  async updateEvent(params: {
    tenantId: string;
    eventId: string;
    updates: UpdateEventInput;
  }): Promise<CalendarEvent> {
    const { tenantId, eventId, updates } = params;

    const connection = await this.getConnection(tenantId);

    try {
      // Configurar OAuth2 client
      const oauth2Client = this.createOAuthClient();
      oauth2Client.setCredentials({
        access_token: connection.accessToken,
        refresh_token: connection.refreshToken,
      });

      const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

      // Buscar evento existente
      const existingEvent = await calendar.events.get({
        calendarId: 'primary',
        eventId,
      });

      // Preparar descrição atualizada
      let description = existingEvent.data.description;
      if (updates.customerName !== undefined) {
        description = updates.customerName
          ? `Cliente: ${updates.customerName}\n\n${updates.description || ''}`
          : updates.description;
      } else if (updates.description !== undefined) {
        description = updates.description;
      }

      this.logger.log(`Updating event ${eventId} for tenant ${tenantId}`);

      const response = await calendar.events.patch({
        calendarId: 'primary',
        eventId,
        requestBody: {
          summary: updates.title,
          description,
          location: updates.location,
          start: updates.start ? {
            dateTime: updates.start.toISOString(),
            timeZone: 'America/Sao_Paulo',
          } : undefined,
          end: updates.end ? {
            dateTime: updates.end.toISOString(),
            timeZone: 'America/Sao_Paulo',
          } : undefined,
          attendees: updates.attendees?.map(email => ({ email })),
        },
      });

      this.logger.log(`Event updated successfully: ${response.data.id}`);

      return {
        id: response.data.id!,
        title: response.data.summary!,
        description: response.data.description || undefined,
        start: new Date(response.data.start?.dateTime!),
        end: new Date(response.data.end?.dateTime!),
        customerName: updates.customerName,
        location: response.data.location || undefined,
        attendees: response.data.attendees?.map((a: { email?: string | null }) => a.email!),
      };
    } catch (error) {
      this.logger.error({ error }, 'Error updating event');
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: this.errorMessages.apiError.en,
      });
    }
  }

  /**
   * Deleta um evento do calendário
   */
  async deleteEvent(params: {
    tenantId: string;
    eventId: string;
  }): Promise<void> {
    const { tenantId, eventId } = params;

    const connection = await this.getConnection(tenantId);

    try {
      const oauth2Client = this.createOAuthClient();
      oauth2Client.setCredentials({
        access_token: connection.accessToken,
        refresh_token: connection.refreshToken,
      });

      const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

      this.logger.log(`Deleting event ${eventId} for tenant ${tenantId}`);

      await calendar.events.delete({
        calendarId: 'primary',
        eventId,
      });

      this.logger.log(`Event deleted successfully: ${eventId}`);
    } catch (error) {
      this.logger.error({ error }, 'Error deleting event');
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: this.errorMessages.apiError.en,
      });
    }
  }
}
