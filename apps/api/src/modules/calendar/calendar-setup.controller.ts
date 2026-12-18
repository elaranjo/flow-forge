import { Controller, Post, Body, Logger } from '@nestjs/common';
import { CalendarSyncService } from './calendar-sync.service';

/**
 * Controller temporário para setup inicial do two-way sync
 * REMOVER EM PRODUÇÃO - usar apenas para desenvolvimento/setup
 */
@Controller('api/calendar-setup')
export class CalendarSetupController {
  private readonly logger = new Logger(CalendarSetupController.name);

  constructor(private readonly syncService: CalendarSyncService) {}

  @Post('create-channel')
  async createChannel(
    @Body()
    body: {
      tenantId: string;
      connectionId: string;
      calendarId?: string;
    },
  ) {
    this.logger.log(`Creating watch channel for tenant ${body.tenantId}`);

    try {
      const result = await this.syncService.createWatchChannel({
        tenantId: body.tenantId,
        connectionId: body.connectionId,
        calendarId: body.calendarId || 'primary',
      });

      this.logger.log(`Watch channel created successfully: ${result.channelId}`);

      return {
        success: true,
        ...result,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Failed to create watch channel: ${message}`);
      throw error;
    }
  }
}
