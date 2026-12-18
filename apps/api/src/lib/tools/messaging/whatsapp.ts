import axios from 'axios';
import { z } from 'zod';
import { BaseTool, toolRegistry } from '../base';

// Interface para o cliente WhatsApp
interface WhatsAppClient {
  sendMessage(phone: string, message: string, templateId?: string): Promise<any>;
  sendTemplateMessage(phone: string, templateName: string, parameters: any[]): Promise<any>;
  getDeliveryStatus(messageId: string): Promise<any>;
}

// Cliente WhatsApp Business API
class WhatsAppAPIClient implements WhatsAppClient {
  private accessToken: string;
  private phoneNumberId: string;
  private baseUrl = 'https://graph.facebook.com/v18.0';
  private readonly logger = new (require('@nestjs/common').Logger)(WhatsAppAPIClient.name);

  constructor(accessToken: string, phoneNumberId: string) {
    this.accessToken = accessToken;
    this.phoneNumberId = phoneNumberId;
  }

  async sendMessage(phone: string, message: string, templateId?: string): Promise<any> {
    try {
      // Normalizar número de telefone (remover caracteres especiais)
      const normalizedPhone = phone.replace(/[^\d+]/g, '');

      const response = await axios.post(
        `${this.baseUrl}/${this.phoneNumberId}/messages`,
        {
          messaging_product: 'whatsapp',
          to: normalizedPhone,
          type: 'text',
          text: {
            body: message,
          },
        },
        {
          headers: {
            'Authorization': `Bearer ${this.accessToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      this.logger.log(`Mensagem enviada para ${normalizedPhone}: ${response.data.messages[0].id}`);
      return response.data;
    } catch (error) {
      this.logger.error(`Erro ao enviar mensagem para ${phone}: ${error.response?.data?.error?.message || error.message}`);
      throw error;
    }
  }

  async sendTemplateMessage(phone: string, templateName: string, parameters: any[]): Promise<any> {
    try {
      // Normalizar número de telefone
      const normalizedPhone = phone.replace(/[^\d+]/g, '');

      const response = await axios.post(
        `${this.baseUrl}/${this.phoneNumberId}/messages`,
        {
          messaging_product: 'whatsapp',
          to: normalizedPhone,
          type: 'template',
          template: {
            name: templateName,
            language: { code: 'pt_BR' },
            components: [
              {
                type: 'body',
                parameters: parameters.map(param => ({
                  type: 'text',
                  text: param.text || param,
                })),
              },
            ],
          },
        },
        {
          headers: {
            'Authorization': `Bearer ${this.accessToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      this.logger.log(`Template enviado para ${normalizedPhone}: ${response.data.messages[0].id}`);
      return response.data;
    } catch (error) {
      this.logger.error(`Erro ao enviar template para ${phone}: ${error.response?.data?.error?.message || error.message}`);
      throw error;
    }
  }

  async getDeliveryStatus(messageId: string): Promise<any> {
    try {
      // A API do WhatsApp não fornece diretamente o status de entrega
      // Isso geralmente é obtido via webhook
      this.logger.log(`Status de entrega não disponível diretamente para ${messageId}`);
      return { messageId, status: 'pending_webhook' };
    } catch (error) {
      this.logger.error(`Erro ao obter status de entrega para ${messageId}: ${error.message}`);
      throw error;
    }
  }
}

// Ferramenta para enviar mensagem via WhatsApp
export class WhatsAppSendMessageTool extends BaseTool {
  name = 'whatsapp_send_message';
  description = 'Envia uma mensagem de texto para um número de WhatsApp';
  
  parameters = z.object({
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/, 'Formato de telefone inválido (formato internacional necessário)'),
    message: z.string().min(1).max(4096, 'Mensagem muito longa (máximo 4096 caracteres)'),
    templateId: z.string().optional(),
  });

  private client: WhatsAppAPIClient;

  constructor(accessToken: string, phoneNumberId: string) {
    super();
    this.client = new WhatsAppAPIClient(accessToken, phoneNumberId);
  }

  protected async run(params: any): Promise<any> {
    if (params.templateId) {
      // Enviar como template message
      return this.client.sendTemplateMessage(params.phone, params.templateId, [{ text: params.message }]);
    } else {
      // Enviar como mensagem de texto
      return this.client.sendMessage(params.phone, params.message);
    }
  }
}

// Ferramenta para enviar mensagem de template via WhatsApp
export class WhatsAppSendTemplateTool extends BaseTool {
  name = 'whatsapp_send_template';
  description = 'Envia uma mensagem de template pré-aprovada para um número de WhatsApp';
  
  parameters = z.object({
    phone: z.string().regex(/^\+?[1-9]\d{1,14}$/, 'Formato de telefone inválido (formato internacional necessário)'),
    templateName: z.string().min(1, 'Nome do template é obrigatório'),
    parameters: z.array(z.union([z.string(), z.object({ text: z.string() })])).optional(),
  });

  private client: WhatsAppAPIClient;

  constructor(accessToken: string, phoneNumberId: string) {
    super();
    this.client = new WhatsAppAPIClient(accessToken, phoneNumberId);
  }

  protected async run(params: any): Promise<any> {
    return this.client.sendTemplateMessage(params.phone, params.templateName, params.parameters || []);
  }
}

// Ferramenta para verificar status de entrega de mensagem
export class WhatsAppGetDeliveryStatusTool extends BaseTool {
  name = 'whatsapp_get_delivery_status';
  description = 'Obtém o status de entrega de uma mensagem enviada via WhatsApp';
  
  parameters = z.object({
    messageId: z.string().min(1, 'ID da mensagem é obrigatório'),
  });

  private client: WhatsAppAPIClient;

  constructor(accessToken: string, phoneNumberId: string) {
    super();
    this.client = new WhatsAppAPIClient(accessToken, phoneNumberId);
  }

  protected async run(params: any): Promise<any> {
    return this.client.getDeliveryStatus(params.messageId);
  }
}

// Função para inicializar e registrar as ferramentas do WhatsApp
export function initializeWhatsAppTools(accessToken: string, phoneNumberId: string): void {
  const sendMessageTool = new WhatsAppSendMessageTool(accessToken, phoneNumberId);
  const sendTemplateTool = new WhatsAppSendTemplateTool(accessToken, phoneNumberId);
  const getDeliveryStatusTool = new WhatsAppGetDeliveryStatusTool(accessToken, phoneNumberId);

  toolRegistry.register(sendMessageTool);
  toolRegistry.register(sendTemplateTool);
  toolRegistry.register(getDeliveryStatusTool);

  const logger = new (require('@nestjs/common').Logger)('WhatsAppTools');
  logger.log('Ferramentas do WhatsApp registradas com sucesso');
}