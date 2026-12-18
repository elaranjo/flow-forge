import { Injectable, Logger } from '@nestjs/common';
import { TRPCError } from '@trpc/server';
import { google } from 'googleapis';
import { createHash } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Serviço para sincronização bidirecional com Google Calendar
 * 
 * Implementa:
 * 1. Ciberforge → Google (criar/alterar eventos) - já implementado no connector
 * 2. Google → Ciberforge (webhook + sync token)
 * 3. Resolução de conflitos (política + etag)
 */
@Injectable()
export class CalendarSyncService {
  private readonly logger = new Logger(CalendarSyncService.name);

  // Política de resolução de conflitos
  private readonly CONFLICT_POLICY = 'last_write_wins'; // ou 'google_wins', 'flowforge_wins'

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Cria um hash do conteúdo do evento para detectar mudanças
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
   * PARTE 2: Google → Ciberforge
   * Cria um watch channel para receber notificações do Google Calendar
   */
  async createWatchChannel(params: {
    tenantId: string;
    connectionId: string;
    calendarId?: string;
  }): Promise<{
    channelId: string;
    resourceId: string;
    expiration: Date;
  }> {
    const { tenantId, connectionId, calendarId = 'primary' } = params;

    this.logger.log(`[createWatchChannel] Creating watch channel for tenant ${tenantId}`);

    // Buscar conexão
    const connection = await (this.prisma as any).calendarConnection.findUnique({
      where: { id: connectionId },
    });

    if (!connection) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Calendar connection not found',
      });
    }

    // Configurar OAuth2
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
    );

    oauth2Client.setCredentials({
      access_token: connection.accessToken,
      refresh_token: connection.refreshToken,
    });

    const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

    // Gerar UUID para o canal
    const channelId = `flowforge-${tenantId}-${Date.now()}`;
    
    // URL do webhook (deve ser HTTPS público)
    const webhookUrl = `${process.env.API_URL}/api/calendar/webhook`;

    try {
      // Criar watch channel no Google
      const response = await calendar.events.watch({
        calendarId,
        requestBody: {
          id: channelId,
          type: 'web_hook',
          address: webhookUrl,
          // Expira em 7 dias (máximo permitido pelo Google)
          expiration: String(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });

      const resourceId = response.data.resourceId!;
      const expiration = new Date(parseInt(response.data.expiration!));

      this.logger.log(`[createWatchChannel] Channel created: ${channelId}, expires: ${expiration}`);

      // Salvar no banco
      await (this.prisma as any).calendarSyncChannel.create({
        data: {
          tenantId,
          calendarConnectionId: connectionId,
          calendarId,
          resourceId,
          channelId,
          expiration,
          active: true,
        },
      });

      return {
        channelId,
        resourceId,
        expiration,
      };
    } catch (error) {
      this.logger.error('[createWatchChannel] Error creating watch channel:', error);
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Failed to create watch channel',
      });
    }
  }

  /**
   * Processa notificação do webhook do Google Calendar
   */
  async processWebhookNotification(params: {
    channelId: string;
    resourceId: string;
    resourceState: string;
  }): Promise<void> {
    const { channelId, resourceId, resourceState } = params;

    this.logger.log(`[processWebhookNotification] Received notification: ${resourceState} for channel ${channelId}`);

    // Buscar canal
    const channel = await (this.prisma as any).calendarSyncChannel.findFirst({
      where: {
        channelId,
        resourceId,
        active: true,
      },
      include: {
        connection: true,
      },
    });

    if (!channel) {
      this.logger.warn(`[processWebhookNotification] Channel not found: ${channelId}`);
      return;
    }

    // Se for notificação de sync (não apenas exists)
    if (resourceState === 'sync') {
      this.logger.log(`[processWebhookNotification] Initial sync notification, skipping`);
      return;
    }

    // Sincronizar eventos
    await this.syncEventsFromGoogle({
      tenantId: channel.tenantId,
      connectionId: channel.calendarConnectionId,
      calendarId: channel.calendarId,
      syncToken: channel.syncToken,
    });
  }

  /**
   * Sincroniza eventos do Google Calendar usando syncToken
   */
  async syncEventsFromGoogle(params: {
    tenantId: string;
    connectionId: string;
    calendarId: string;
    syncToken?: string | null;
  }): Promise<{
    synced: number;
    conflicts: number;
    newSyncToken: string;
  }> {
    const { tenantId, connectionId, calendarId, syncToken } = params;

    this.logger.log(`[syncEventsFromGoogle] Syncing events for tenant ${tenantId}`);

    // Buscar conexão
    const connection = await (this.prisma as any).calendarConnection.findUnique({
      where: { id: connectionId },
    });

    if (!connection) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Calendar connection not found',
      });
    }

    // Configurar OAuth2
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
    );

    oauth2Client.setCredentials({
      access_token: connection.accessToken,
      refresh_token: connection.refreshToken,
    });

    const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

    try {
      // Buscar eventos usando syncToken (incremental) ou full sync
      const response = await calendar.events.list({
        calendarId,
        syncToken: syncToken || undefined,
        singleEvents: true,
        showDeleted: true, // Importante para detectar exclusões
      });

      const events = response.data.items || [];
      const newSyncToken = response.data.nextSyncToken!;

      this.logger.log(`[syncEventsFromGoogle] Found ${events.length} changed events`);

      let synced = 0;
      let conflicts = 0;

      // Processar cada evento
      for (const event of events) {
        // Filtrar eventos pessoais - apenas sincronizar eventos do Ciberforge
        if (!this.shouldSyncEvent(event)) {
          continue; // Pular evento pessoal
        }

        const result = await this.processEventFromGoogle({
          tenantId,
          event,
        });

        if (result.conflict) {
          conflicts++;
        } else {
          synced++;
        }
      }

      // Atualizar syncToken no canal
      await (this.prisma as any).calendarSyncChannel.updateMany({
        where: {
          calendarConnectionId: connectionId,
          calendarId,
        },
        data: {
          syncToken: newSyncToken,
        },
      });

      this.logger.log(`[syncEventsFromGoogle] Sync complete: ${synced} synced, ${conflicts} conflicts`);

      return {
        synced,
        conflicts,
        newSyncToken,
      };
    } catch (error: any) {
      // Se syncToken inválido, fazer full sync
      if (error.code === 410 || error.message?.includes('Sync token')) {
        this.logger.warn('[syncEventsFromGoogle] Sync token expired, doing full sync');
        return this.syncEventsFromGoogle({
          tenantId,
          connectionId,
          calendarId,
          syncToken: null,
        });
      }

      this.logger.error('[syncEventsFromGoogle] Error syncing events:', error);
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Failed to sync events from Google',
      });
    }
  }

  /**
   * Verifica se um evento deve ser sincronizado
   * Apenas eventos criados pelo Ciberforge são sincronizados
   */
  private shouldSyncEvent(event: any): boolean {
    // Verificar Extended Properties (método principal)
    const source = event.extendedProperties?.private?.source;
    
    if (source === 'flowforge') {
      return true; // Evento criado pelo Ciberforge
    }
    
    // Ignorar eventos pessoais
    this.logger.debug(`[shouldSyncEvent] Ignoring personal event: ${event.summary || event.id}`);
    return false;
  }

  /**
   * PARTE 3: Resolução de Conflitos
   * Processa um evento individual do Google e resolve conflitos
   */
  private async processEventFromGoogle(params: {
    tenantId: string;
    event: any;
  }): Promise<{ conflict: boolean }> {
    const { tenantId, event } = params;

    // Se evento foi deletado no Google
    if (event.status === 'cancelled') {
      return this.handleDeletedEvent({ tenantId, eventId: event.id });
    }

    // Buscar booking existente
    const existingBooking = await (this.prisma as any).calendarBooking.findFirst({
      where: {
        tenantId,
        providerEventId: event.id,
      },
    });

    // Se não existe, criar novo
    if (!existingBooking) {
      return this.createBookingFromGoogleEvent({ tenantId, event });
    }

    // Se existe, verificar conflito
    return this.updateBookingFromGoogleEvent({
      tenantId,
      booking: existingBooking,
      event,
    });
  }

  /**
   * Cria booking a partir de evento criado externamente no Google
   */
  private async createBookingFromGoogleEvent(params: {
    tenantId: string;
    event: any;
  }): Promise<{ conflict: boolean }> {
    const { tenantId, event } = params;

    this.logger.log(`[createBookingFromGoogleEvent] Creating booking from external event: ${event.id}`);

    // Buscar recurso padrão
    const resource = await (this.prisma as any).calendarResource.findFirst({
      where: {
        tenantId,
        active: true,
      },
    });

    if (!resource) {
      this.logger.warn(`[createBookingFromGoogleEvent] No active resource found for tenant ${tenantId}`);
      return { conflict: false };
    }

    const start = new Date(event.start.dateTime || event.start.date);
    const end = new Date(event.end.dateTime || event.end.date);

    const contentHash = this.createContentHash({
      title: event.summary || 'Untitled',
      start,
      end,
      description: event.description,
      location: event.location,
    });

    await (this.prisma as any).calendarBooking.create({
      data: {
        tenantId,
        resourceId: resource.id,
        customerName: event.summary || 'External Event',
        start,
        end,
        status: 'CONFIRMED',
        providerEventId: event.id,
        providerEventEtag: event.etag,
        providerEventSequence: event.sequence,
        providerUpdatedAt: new Date(event.updated),
        contentHash,
        lastSyncedAt: new Date(),
        syncStatus: 'synced',
      },
    });

    return { conflict: false };
  }

  /**
   * Atualiza booking com dados do Google e resolve conflitos
   */
  private async updateBookingFromGoogleEvent(params: {
    tenantId: string;
    booking: any;
    event: any;
  }): Promise<{ conflict: boolean }> {
    const { tenantId, booking, event } = params;

    const remoteUpdated = new Date(event.updated);
    const localUpdated = booking.updatedAt;

    // Calcular hash do conteúdo remoto
    const remoteHash = this.createContentHash({
      title: event.summary || 'Untitled',
      start: new Date(event.start.dateTime || event.start.date),
      end: new Date(event.end.dateTime || event.end.date),
      description: event.description,
      location: event.location,
    });

    // Se hash é igual, não mudou nada
    if (remoteHash === booking.contentHash) {
      this.logger.log(`[updateBookingFromGoogleEvent] No changes detected for booking ${booking.id}`);
      return { conflict: false };
    }

    // Detectar conflito: ambos foram atualizados desde última sync
    const hasLocalChanges = booking.lastSyncedAt && localUpdated > booking.lastSyncedAt;
    const hasRemoteChanges = booking.providerUpdatedAt && remoteUpdated > booking.providerUpdatedAt;

    if (hasLocalChanges && hasRemoteChanges) {
      this.logger.warn(`[updateBookingFromGoogleEvent] Conflict detected for booking ${booking.id}`);
      return this.resolveConflict({
        tenantId,
        booking,
        remoteEvent: event,
      });
    }

    // Sem conflito, atualizar com dados do Google
    this.logger.log(`[updateBookingFromGoogleEvent] Updating booking ${booking.id} from Google`);

    await (this.prisma as any).calendarBooking.update({
      where: { id: booking.id },
      data: {
        customerName: event.summary || 'Untitled',
        start: new Date(event.start.dateTime || event.start.date),
        end: new Date(event.end.dateTime || event.end.date),
        providerEventEtag: event.etag,
        providerEventSequence: event.sequence,
        providerUpdatedAt: remoteUpdated,
        contentHash: remoteHash,
        lastSyncedAt: new Date(),
        syncStatus: 'synced',
      },
    });

    return { conflict: false };
  }

  /**
   * Resolve conflito usando política configurada
   */
  private async resolveConflict(params: {
    tenantId: string;
    booking: any;
    remoteEvent: any;
  }): Promise<{ conflict: boolean }> {
    const { tenantId, booking, remoteEvent } = params;

    const localData = {
      title: booking.customerName,
      start: booking.start,
      end: booking.end,
      updatedAt: booking.updatedAt,
    };

    const remoteData = {
      title: remoteEvent.summary,
      start: new Date(remoteEvent.start.dateTime || remoteEvent.start.date),
      end: new Date(remoteEvent.end.dateTime || remoteEvent.end.date),
      updatedAt: new Date(remoteEvent.updated),
    };

    // Registrar conflito
    await (this.prisma as any).calendarSyncConflict.create({
      data: {
        tenantId,
        bookingId: booking.id,
        conflictType: 'concurrent_update',
        localData,
        remoteData,
      },
    });

    // Aplicar política de resolução
    let resolution: string;
    let winner: 'local' | 'remote';

    if (this.CONFLICT_POLICY === 'last_write_wins') {
      winner = remoteData.updatedAt > localData.updatedAt ? 'remote' : 'local';
      resolution = winner === 'remote' ? 'remote_wins' : 'local_wins';
    } else if (this.CONFLICT_POLICY === 'google_wins') {
      winner = 'remote';
      resolution = 'remote_wins';
    } else {
      winner = 'local';
      resolution = 'local_wins';
    }

    this.logger.log(`[resolveConflict] Conflict resolution: ${resolution} for booking ${booking.id}`);

    if (winner === 'remote') {
      // Google vence, atualizar local
      const remoteHash = this.createContentHash({
        title: remoteEvent.summary || 'Untitled',
        start: remoteData.start,
        end: remoteData.end,
        description: remoteEvent.description,
        location: remoteEvent.location,
      });

      await (this.prisma as any).calendarBooking.update({
        where: { id: booking.id },
        data: {
          customerName: remoteEvent.summary || 'Untitled',
          start: remoteData.start,
          end: remoteData.end,
          providerEventEtag: remoteEvent.etag,
          providerEventSequence: remoteEvent.sequence,
          providerUpdatedAt: remoteData.updatedAt,
          contentHash: remoteHash,
          lastSyncedAt: new Date(),
          syncStatus: 'synced',
        },
      });
    }
    // Se local vence, não faz nada (já está correto)

    // Marcar conflito como resolvido
    await (this.prisma as any).calendarSyncConflict.updateMany({
      where: {
        bookingId: booking.id,
        resolvedAt: null,
      },
      data: {
        resolution,
        resolvedAt: new Date(),
      },
    });

    return { conflict: true };
  }

  /**
   * Trata evento deletado no Google
   */
  private async handleDeletedEvent(params: {
    tenantId: string;
    eventId: string;
  }): Promise<{ conflict: boolean }> {
    const { tenantId, eventId } = params;

    this.logger.log(`[handleDeletedEvent] Event deleted in Google: ${eventId}`);

    const booking = await (this.prisma as any).calendarBooking.findFirst({
      where: {
        tenantId,
        providerEventId: eventId,
      },
    });

    if (!booking) {
      return { conflict: false };
    }

    // Marcar como cancelado
    await (this.prisma as any).calendarBooking.update({
      where: { id: booking.id },
      data: {
        status: 'CANCELED',
        syncStatus: 'synced',
        lastSyncedAt: new Date(),
      },
    });

    return { conflict: false };
  }

  /**
   * PARTE 4: Renovação Automática de Canais
   * Renova canais que estão próximos de expirar
   */
  async renewExpiringChannels(): Promise<{ renewed: number }> {
    this.logger.log('[renewExpiringChannels] Checking for expiring channels');

    // Buscar canais que expiram em menos de 24 horas
    const expiringChannels = await (this.prisma as any).calendarSyncChannel.findMany({
      where: {
        active: true,
        expiration: {
          lt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      },
      include: {
        connection: true,
      },
    });

    this.logger.log(`[renewExpiringChannels] Found ${expiringChannels.length} expiring channels`);

    let renewed = 0;

    for (const channel of expiringChannels) {
      try {
        // Desativar canal antigo
        await (this.prisma as any).calendarSyncChannel.update({
          where: { id: channel.id },
          data: { active: false },
        });

        // Criar novo canal
        await this.createWatchChannel({
          tenantId: channel.tenantId,
          connectionId: channel.calendarConnectionId,
          calendarId: channel.calendarId,
        });

        renewed++;
      } catch (error) {
        this.logger.error(`[renewExpiringChannels] Error renewing channel ${channel.id}:`, error);
      }
    }

    this.logger.log(`[renewExpiringChannels] Renewed ${renewed} channels`);

    return { renewed };
  }
}
