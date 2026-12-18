import { Controller, Post, Headers, Body, HttpCode, Logger } from '@nestjs/common';
import { CalendarSyncService } from './calendar-sync.service';

/**
 * Controller para receber webhooks do Google Calendar
 * 
 * O Google envia notificações para esta rota quando eventos mudam
 */
@Controller('api/calendar')
export class CalendarWebhookController {
  private readonly logger = new Logger(CalendarWebhookController.name);

  constructor(private readonly calendarSyncService: CalendarSyncService) {}

  /**
   * Endpoint que recebe notificações do Google Calendar
   * 
   * Headers importantes:
   * - X-Goog-Channel-ID: ID do canal
   * - X-Goog-Resource-ID: ID do recurso
   * - X-Goog-Resource-State: Estado (sync, exists, not_exists)
   * - X-Goog-Message-Number: Número sequencial da mensagem
   */
  @Post('webhook')
  @HttpCode(200)
  async handleWebhook(
    @Headers('x-goog-channel-id') channelId: string,
    @Headers('x-goog-resource-id') resourceId: string,
    @Headers('x-goog-resource-state') resourceState: string,
    @Headers('x-goog-message-number') messageNumber: string,
    @Body() body: any,
  ): Promise<{ success: boolean }> {
    this.logger.log(`[handleWebhook] Received notification from Google Calendar`);
    this.logger.log(`  Channel ID: ${channelId}`);
    this.logger.log(`  Resource ID: ${resourceId}`);
    this.logger.log(`  State: ${resourceState}`);
    this.logger.log(`  Message #: ${messageNumber}`);

    // Validar headers obrigatórios
    if (!channelId || !resourceId || !resourceState) {
      this.logger.warn('[handleWebhook] Missing required headers');
      return { success: false };
    }

    try {
      // Processar notificação de forma assíncrona
      // Não bloqueamos a resposta ao Google
      this.calendarSyncService
        .processWebhookNotification({
          channelId,
          resourceId,
          resourceState,
        })
        .catch((error) => {
          this.logger.error('[handleWebhook] Error processing notification:', error);
        });

      // Responder imediatamente ao Google
      return { success: true };
    } catch (error) {
      this.logger.error('[handleWebhook] Error handling webhook:', error);
      return { success: false };
    }
  }
}
