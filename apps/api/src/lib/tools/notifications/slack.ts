import axios from 'axios';
import { z } from 'zod';
import { BaseTool, toolRegistry } from '../base';

// Interface para o cliente Slack
interface SlackClient {
  sendMessage(channel: string, message: string, blocks?: any[]): Promise<any>;
  sendNotification(channel: string, title: string, message: string, type?: 'info' | 'warning' | 'error'): Promise<any>;
  postToWebhook(webhookUrl: string, message: string, blocks?: any[]): Promise<any>;
}

// Cliente Slack
class SlackAPIClient implements SlackClient {
  private token: string;
  private baseUrl = 'https://slack.com/api';
  private readonly logger = new (require('@nestjs/common').Logger)(SlackAPIClient.name);

  constructor(token: string) {
    this.token = token;
  }

  async sendMessage(channel: string, message: string, blocks?: any[]): Promise<any> {
    try {
      const response = await axios.post(
        `${this.baseUrl}/chat.postMessage`,
        {
          channel,
          text: message,
          blocks: blocks || undefined,
        },
        {
          headers: {
            'Authorization': `Bearer ${this.token}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (!response.data.ok) {
        throw new Error(`Erro na API do Slack: ${response.data.error}`);
      }

      this.logger.log(`Mensagem enviada para o canal ${channel}: ${response.data.ts}`);
      return response.data;
    } catch (error) {
      this.logger.error(`Erro ao enviar mensagem para o Slack: ${error.response?.data?.error || error.message}`);
      throw error;
    }
  }

  async sendNotification(channel: string, title: string, message: string, type: 'info' | 'warning' | 'error' = 'info'): Promise<any> {
    // Criar blocos para uma mensagem formatada
    const color = type === 'error' ? '#FF0000' : type === 'warning' ? '#FFA500' : '#00FF00';
    
    const blocks = [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: title,
          emoji: true,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: message,
        },
      },
      {
        type: 'context',
        elements: [
          {
            type: 'mrkdwn',
            text: `*${type.toUpperCase()}* • ${new Date().toLocaleString('pt-BR')}`,
          },
        ],
      },
    ];

    return this.sendMessage(channel, message, blocks);
  }

  async postToWebhook(webhookUrl: string, message: string, blocks?: any[]): Promise<any> {
    try {
      const payload = {
        text: message,
        blocks: blocks || undefined,
      };

      const response = await axios.post(webhookUrl, payload, {
        headers: {
          'Content-Type': 'application/json',
        },
      });

      this.logger.log(`Mensagem enviada via webhook: ${response.status}`);
      return response.data;
    } catch (error) {
      this.logger.error(`Erro ao enviar mensagem via webhook: ${error.message}`);
      throw error;
    }
  }
}

// Ferramenta para enviar mensagem para canal do Slack
export class SlackSendMessageTool extends BaseTool {
  name = 'slack_send_message';
  description = 'Envia uma mensagem para um canal ou usuário do Slack';
  
  parameters = z.object({
    channel: z.string().min(1, 'Canal é obrigatório (ex: #geral ou @usuario)'),
    message: z.string().min(1).max(40000, 'Mensagem muito longa'),
    blocks: z.array(z.record(z.string(), z.any())).optional(),
  });

  private client: SlackAPIClient;

  constructor(token: string) {
    super();
    this.client = new SlackAPIClient(token);
  }

  protected async run(params: any): Promise<any> {
    return this.client.sendMessage(params.channel, params.message, params.blocks);
  }
}

// Ferramenta para enviar notificação formatada para Slack
export class SlackSendNotificationTool extends BaseTool {
  name = 'slack_send_notification';
  description = 'Envia uma notificação formatada para um canal do Slack';
  
  parameters = z.object({
    channel: z.string().min(1, 'Canal é obrigatório (ex: #geral ou @usuario)'),
    title: z.string().min(1).max(150, 'Título muito longo'),
    message: z.string().min(1).max(40000, 'Mensagem muito longa'),
    type: z.enum(['info', 'warning', 'error']).default('info'),
  });

  private client: SlackAPIClient;

  constructor(token: string) {
    super();
    this.client = new SlackAPIClient(token);
  }

  protected async run(params: any): Promise<any> {
    return this.client.sendNotification(params.channel, params.title, params.message, params.type);
  }
}

// Ferramenta para postar mensagem via webhook do Slack
export class SlackPostToWebhookTool extends BaseTool {
  name = 'slack_post_to_webhook';
  description = 'Envia uma mensagem para o Slack usando uma URL de webhook';
  
  parameters = z.object({
    webhookUrl: z.string().url('URL do webhook inválida'),
    message: z.string().min(1).max(40000, 'Mensagem muito longa'),
    blocks: z.array(z.record(z.string(), z.any())).optional(),
  });

  private client: SlackAPIClient;

  constructor(token: string) {
    super();
    this.client = new SlackAPIClient(token);
  }

  protected async run(params: any): Promise<any> {
    return this.client.postToWebhook(params.webhookUrl, params.message, params.blocks);
  }
}

// Função para inicializar e registrar as ferramentas do Slack
export function initializeSlackTools(token: string): void {
  const sendMessageTool = new SlackSendMessageTool(token);
  const sendNotificationTool = new SlackSendNotificationTool(token);
  const postToWebhookTool = new SlackPostToWebhookTool(token);

  toolRegistry.register(sendMessageTool);
  toolRegistry.register(sendNotificationTool);
  toolRegistry.register(postToWebhookTool);

  const logger = new (require('@nestjs/common').Logger)('SlackTools');
  logger.log('Ferramentas do Slack registradas com sucesso');
}
