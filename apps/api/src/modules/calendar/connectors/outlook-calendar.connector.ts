import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { TRPCError } from '@trpc/server';
import { CalendarProvider } from '../calendar.service';
import type {
  CalendarEvent,
  CreateEventInput,
  UpdateEventInput,
} from './google-calendar.connector';

/**
 * Conector para Microsoft Outlook Calendar via Microsoft Graph API
 * Gerencia operações CRUD de eventos no Outlook Calendar
 */
@Injectable()
export class OutlookCalendarConnector {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  private readonly logger = new Logger(OutlookCalendarConnector.name);

  /**
   * Mensagens de erro em PT e EN
   */
  private errorMessages = {
    connectionNotFound: {
      en: 'Outlook Calendar connection not found for this tenant',
      pt: 'Conexão com Outlook Calendar não encontrada para este tenant',
    },
    tokenExpired: {
      en: 'Access token expired. Please reconnect your calendar',
      pt: 'Token de acesso expirado. Por favor, reconecte seu calendário',
    },
    apiError: {
      en: 'Failed to communicate with Microsoft Graph API',
      pt: 'Falha ao comunicar com a API do Microsoft Graph',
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
   * Obtém a conexão do Outlook Calendar para o tenant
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
        provider: CalendarProvider.OUTLOOK,
      },
    });

    if (!connection) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: this.errorMessages.connectionNotFound.en,
      });
    }

    // Verificar se o token expirou
    if (this.isTokenExpired(connection.expiresAt)) {
      const refreshed = await this.refreshAccessToken(connection);
      return {
        ...connection,
        accessToken: refreshed,
        expiresAt: connection.expiresAt,
      };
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

  /**
   * Atualiza o access token usando o refresh token
   */
  private async refreshAccessToken(connection: any): Promise<string> {
    const clientId = this.configService.get<string>('OUTLOOK_CLIENT_ID');
    const clientSecret = this.configService.get<string>('OUTLOOK_CLIENT_SECRET');

    if (!clientId || !clientSecret || !connection.refreshToken) {
      throw new TRPCError({
        code: 'UNAUTHORIZED',
        message: connection.refreshToken
          ? this.errorMessages.apiError.en
          : this.errorMessages.refreshTokenMissing.en,
      });
    }

    try {
      const body = new URLSearchParams();
      body.set('grant_type', 'refresh_token');
      body.set('client_id', clientId);
      body.set('client_secret', clientSecret);
      body.set('refresh_token', connection.refreshToken);
      body.set('scope', 'https://graph.microsoft.com/Calendars.ReadWrite');

      const response = await fetch(
        'https://login.microsoftonline.com/common/oauth2/v2.0/token',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: body.toString(),
        },
      );

      if (!response.ok) {
        throw new Error(`Token refresh failed with status ${response.status}`);
      }

      const data = (await response.json()) as {
        access_token?: string;
        expires_in?: number;
      };

      if (!data.access_token) {
        throw new Error('No access token returned');
      }

      const expiresAt = data.expires_in
        ? new Date(Date.now() + data.expires_in * 1000)
        : null;

      await (this.prisma as any).calendarConnection.update({
        where: { id: connection.id },
        data: {
          accessToken: data.access_token,
          expiresAt,
        },
      });

      return data.access_token;
    } catch (error) {
      this.logger.error({ error }, 'Error refreshing access token');
      throw new TRPCError({
        code: 'UNAUTHORIZED',
        message: this.errorMessages.tokenExpired.en,
      });
    }
  }

  /**
   * Converte evento do Microsoft Graph para formato interno
   */
  private mapGraphEventToCalendarEvent(graphEvent: any): CalendarEvent {
    return {
      id: graphEvent.id,
      title: graphEvent.subject || 'Untitled',
      description: graphEvent.bodyPreview || graphEvent.body?.content,
      start: new Date(graphEvent.start.dateTime),
      end: new Date(graphEvent.end.dateTime),
      location: graphEvent.location?.displayName,
      attendees: graphEvent.attendees?.map((a: any) => a.emailAddress.address),
      customerName: this.extractCustomerNameFromBody(graphEvent.body?.content),
    };
  }

  /**
   * Extrai nome do cliente da descrição do evento
   */
  private extractCustomerNameFromBody(body?: string): string | undefined {
    if (!body) return undefined;
    const match = body.match(/Cliente:\s*(.+?)(\n|$)/);
    return match ? match[1].trim() : undefined;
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
      const url =
        `https://graph.microsoft.com/v1.0/me/calendar/calendarView` +
        `?startDateTime=${encodeURIComponent(start.toISOString())}` +
        `&endDateTime=${encodeURIComponent(end.toISOString())}`;

      this.logger.log(`Listing events for tenant ${tenantId} from ${start} to ${end}`);

      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${connection.accessToken}`,
        },
      });

      if (!response.ok) {
        throw new Error(`Graph API returned status ${response.status}`);
      }

      const data = (await response.json()) as { value?: any[] };
      return (data.value || []).map((event: any) =>
        this.mapGraphEventToCalendarEvent(event),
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
      const bodyContent = event.customerName
        ? `Cliente: ${event.customerName}\n\n${event.description || ''}`
        : event.description || '';

      const graphEvent = {
        subject: event.title,
        body: {
          contentType: 'text',
          content: bodyContent,
        },
        start: {
          dateTime: event.start.toISOString(),
          timeZone: 'America/Sao_Paulo',
        },
        end: {
          dateTime: event.end.toISOString(),
          timeZone: 'America/Sao_Paulo',
        },
        location: event.location
          ? {
              displayName: event.location,
            }
          : undefined,
        attendees: event.attendees?.map((email) => ({
          emailAddress: {
            address: email,
          },
          type: 'required',
        })),
      };

      this.logger.log({ title: event.title, start: event.start, end: event.end }, `Creating event for tenant ${tenantId}`);

      const response = await fetch('https://graph.microsoft.com/v1.0/me/calendar/events', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${connection.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(graphEvent),
      });

      if (!response.ok) {
        throw new Error(`Graph API returned status ${response.status}`);
      }

      const data = await response.json();
      return this.mapGraphEventToCalendarEvent(data);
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
      // Buscar evento existente para mesclar atualizações
      const existingResponse = await fetch(
        `https://graph.microsoft.com/v1.0/me/calendar/events/${eventId}`,
        {
          headers: {
            Authorization: `Bearer ${connection.accessToken}`,
          },
        },
      );

      if (!existingResponse.ok) {
        throw new Error(`Graph API returned status ${existingResponse.status}`);
      }

      const existingEvent = await existingResponse.json();

      // Preparar descrição atualizada
      let bodyContent = existingEvent.body?.content;
      if (updates.customerName !== undefined || updates.description !== undefined) {
        bodyContent = updates.customerName
          ? `Cliente: ${updates.customerName}\n\n${updates.description || ''}`
          : updates.description || '';
      }

      const graphEventUpdate: any = {};

      if (updates.title !== undefined) {
        graphEventUpdate.subject = updates.title;
      }

      if (bodyContent !== undefined) {
        graphEventUpdate.body = {
          contentType: 'text',
          content: bodyContent,
        };
      }

      if (updates.start !== undefined) {
        graphEventUpdate.start = {
          dateTime: updates.start.toISOString(),
          timeZone: 'America/Sao_Paulo',
        };
      }

      if (updates.end !== undefined) {
        graphEventUpdate.end = {
          dateTime: updates.end.toISOString(),
          timeZone: 'America/Sao_Paulo',
        };
      }

      if (updates.location !== undefined) {
        graphEventUpdate.location = {
          displayName: updates.location,
        };
      }

      if (updates.attendees !== undefined) {
        graphEventUpdate.attendees = updates.attendees.map((email) => ({
          emailAddress: {
            address: email,
          },
          type: 'required',
        }));
      }

      this.logger.log(`Updating event ${eventId} for tenant ${tenantId}`);

      const response = await fetch(
        `https://graph.microsoft.com/v1.0/me/calendar/events/${eventId}`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${connection.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(graphEventUpdate),
        },
      );

      if (!response.ok) {
        throw new Error(`Graph API returned status ${response.status}`);
      }

      const data = await response.json();
      return this.mapGraphEventToCalendarEvent(data);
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
      this.logger.log(`Deleting event ${eventId} for tenant ${tenantId}`);

      const response = await fetch(
        `https://graph.microsoft.com/v1.0/me/calendar/events/${eventId}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${connection.accessToken}`,
          },
        },
      );

      if (!response.ok) {
        throw new Error(`Graph API returned status ${response.status}`);
      }
    } catch (error) {
      this.logger.error({ error }, 'Error deleting event');
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: this.errorMessages.apiError.en,
      });
    }
  }
}
