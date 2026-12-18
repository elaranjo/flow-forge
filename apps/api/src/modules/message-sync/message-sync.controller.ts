import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Headers,
  Req,
  Res,
  UnauthorizedException,
  BadRequestException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { MessageSyncService } from './message-sync.service';
import { InstagramConnector } from '../instagram/instagram.connector';
import { PrismaService } from '../../prisma/prisma.service';

class IncomingMessageDto {
  tenantId!: string;
  channel!: 'WHATSAPP' | 'TELEGRAM' | 'WEB' | 'INSTAGRAM';
  customerNumber!: string;
  text!: string;
  metadata?: Record<string, any>;
}

@Controller('api/v1/webhooks/messages')
export class MessageSyncController {
  private readonly logger = new Logger(MessageSyncController.name);

  constructor(
    private readonly messageSyncService: MessageSyncService,
    private readonly instagramConnector: InstagramConnector,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * General endpoint for incoming connector messages
   */
  @Post('incoming')
  async handleIncomingMessage(
    @Body() body: IncomingMessageDto,
    @Headers('x-api-key') apiKey: string,
  ) {
    if (!apiKey || apiKey !== process.env.EXTERNAL_WEBHOOK_API_KEY) {
      throw new UnauthorizedException('Invalid API key');
    }

    if (!body.tenantId || !body.channel || !body.customerNumber || !body.text) {
      throw new BadRequestException('Missing required fields');
    }

    try {
      const result = await this.messageSyncService.handleIncomingMessage({
        tenantId: body.tenantId,
        channel: body.channel,
        customerNumber: body.customerNumber,
        text: body.text,
        metadata: body.metadata,
      });

      return {
        success: true,
        data: result,
      };
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'An error occurred while processing the message';
      return {
        success: false,
        error: errorMessage,
      };
    }
  }

  /**
   * Meta / Instagram Webhook verification handshake
   */
  @Get('instagram')
  verifyInstagramWebhook(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
    @Res() res: Response,
  ) {
    const verifiedChallenge = this.instagramConnector.verifyWebhookChallenge(mode, token, challenge);
    if (verifiedChallenge) {
      return res.status(HttpStatus.OK).send(verifiedChallenge);
    }
    return res.status(HttpStatus.FORBIDDEN).send('Verification failed');
  }

  /**
   * Meta / Instagram Webhook event receiver
   */
  @Post('instagram')
  async handleInstagramWebhook(
    @Body() payload: any,
    @Headers('x-hub-signature-256') signature: string,
    @Req() req: Request,
  ) {
    const rawBody = (req as any).rawBody || JSON.stringify(payload);
    const isValid = this.instagramConnector.validateSignature(rawBody, signature);

    if (!isValid) {
      throw new UnauthorizedException('Invalid Meta webhook signature');
    }

    const parsed = this.instagramConnector.parseWebhook(payload);
    if (parsed.type !== 'message' || parsed.messages.length === 0) {
      return { success: true, received: 0 };
    }

    // Resolve tenant from connected Instagram Business Account ID
    let tenantId: string | null = null;
    if (parsed.businessAccountId) {
      const connection = await this.prisma.instagramConnection.findFirst({
        where: {
          instagramBusinessAccountId: parsed.businessAccountId,
          active: true,
        },
      });
      tenantId = connection?.tenantId ?? null;
    }

    if (!tenantId) {
      this.logger.warn(
        `[MessageSyncController] No tenant found for Instagram business account ${parsed.businessAccountId}`,
      );
      return { success: false, reason: 'Tenant connection not found' };
    }

    const results = [];
    for (const msg of parsed.messages) {
      if (!msg.text && (!msg.attachments || msg.attachments.length === 0)) {
        continue;
      }

      const text = msg.text || `[Attachment: ${msg.attachments?.[0]?.type || 'media'}]`;
      const result = await this.messageSyncService.handleIncomingMessage({
        tenantId,
        channel: 'INSTAGRAM',
        customerNumber: msg.senderId,
        text,
        metadata: {
          messageId: msg.messageId,
          recipientId: msg.recipientId,
          attachments: msg.attachments,
          timestamp: msg.timestamp,
        },
      });
      results.push(result);
    }

    return {
      success: true,
      processed: results.length,
      data: results,
    };
  }
}
