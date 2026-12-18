// Lightweight Telegram connector used by the agent layer.
// This module is intentionally free of business logic and only
// knows how to call the official Telegram Bot API.

import { Logger } from '@nestjs/common';

/**
 * Simple Telegram Bot API connector.
 */
export class TelegramConnector {
  private readonly logger = new Logger(TelegramConnector.name);

  constructor(private readonly token: string) {}

  private get baseUrl(): string {
    return `https://api.telegram.org/bot${this.token}`;
  }

  /**
   * Call a Telegram Bot API method using JSON body.
   */
  async callTelegramAPI(method: string, body: any): Promise<any> {
    const url = `${this.baseUrl}/${method}`;

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body ?? {}),
      });

      const data = await response
        .json()
        .catch(() => null as unknown as { ok?: boolean });

      if (!response.ok || (data && data.ok === false)) {
        this.logger.error('[TelegramConnector] API error', {
          status: response.status,
          statusText: response.statusText,
          data,
        });
      }

      return data;
    } catch (error) {
      this.logger.error('[TelegramConnector] Network error', error);
      return null;
    }
  }

  /**
   * Send a basic text message to a Telegram chat.
   */
  async sendMessage(chatId: string, text: string): Promise<void> {
    await this.callTelegramAPI('sendMessage', {
      chat_id: chatId,
      text,
    });
  }
}

/**
 * Factory helper for creating a TelegramConnector with a given token.
 *
 * The bot token must be resolved per-tenant from the database (see
 * `TelegramConnection.botToken`) and passed here — never hardcoded.
 */
export function createTelegramConnector(token: string): TelegramConnector {
  return new TelegramConnector(token);
}
