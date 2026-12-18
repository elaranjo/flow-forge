import { z } from 'zod';
import { Logger } from '@nestjs/common';
import { BaseTool, toolRegistry } from '../base';
import { Resend } from 'resend';

const emailLogger = new Logger('EmailTools');

// Interface para o cliente de email
interface EmailClient {
  sendEmail(to: string | string[], subject: string, html: string, text?: string): Promise<any>;
  sendTemplate(to: string | string[], templateId: string, data: any): Promise<any>;
  getDeliveryStatus(emailId: string): Promise<any>;
}

// Cliente Resend
class ResendClient implements EmailClient {
  private resend: Resend;
  private readonly logger = new Logger(ResendClient.name);

  constructor(apiKey: string) {
    this.resend = new Resend(apiKey);
  }

  async sendEmail(to: string | string[], subject: string, html: string, text?: string): Promise<any> {
    try {
      const recipients = Array.isArray(to) ? to : [to];

      const response = await this.resend.emails.send({
        from: process.env.EMAIL_FROM || 'onboarding@resend.dev',
        to: recipients,
        subject,
        html,
        text,
      });

      if (response.error) {
        throw new Error(response.error.message);
      }

      this.logger.log(`Email enviado com sucesso para ${recipients.join(', ')}: ${response.data?.id}`);
      return response.data;
    } catch (error) {
      this.logger.error(`Erro ao enviar email: ${error.message}`);
      throw error;
    }
  }

  async sendTemplate(to: string | string[], templateId: string, data: any): Promise<any> {
    // Em uma implementação real, isso usaria templates armazenados no Resend
    // Por simplicidade, vamos usar o HTML diretamente
    const html = this.renderTemplate(templateId, data);
    return this.sendEmail(to, `Template: ${templateId}`, html);
  }

  async getDeliveryStatus(emailId: string): Promise<any> {
    // A API do Resend não fornece diretamente o status de entrega
    // Isso geralmente é obtido via webhook ou eventos
    this.logger.log(`Status de entrega não disponível diretamente para ${emailId}`);
    return { emailId, status: 'pending_webhook' };
  }

  private renderTemplate(templateId: string, data: any): string {
    // Esta é uma implementação simplificada
    // Em produção, usaria um sistema de templates real
    switch (templateId) {
      case 'follow-up':
        return `
          <html>
            <body>
              <h1>Obrigado pelo seu interesse!</h1>
              <p>Olá ${data.name || 'Cliente'},</p>
              <p>Esperamos que nossa informação tenha sido útil.</p>
              <p>Se tiver alguma dúvida, estamos à disposição.</p>
              <p>Atenciosamente,<br>Equipe ${data.company || 'da Empresa'}</p>
            </body>
          </html>
        `;
      case 'welcome':
        return `
          <html>
            <body>
              <h1>Bem-vindo(a)!</h1>
              <p>Olá ${data.name || 'Cliente'},</p>
              <p>É um prazer tê-lo(a) conosco!</p>
              <p>${data.message || 'Estamos ansiosos para trabalhar juntos.'}</p>
            </body>
          </html>
        `;
      default:
        return `<html><body><p>${data.body || 'Mensagem padrão'}</p></body></html>`;
    }
  }
}

// Ferramenta para enviar email
export class EmailSendTool extends BaseTool {
  name = 'email_send';
  description = 'Envia um email para um ou mais destinatários';
  
  parameters = z.object({
    to: z.union([z.string().email(), z.array(z.string().email())]),
    subject: z.string().min(1).max(255, 'Assunto muito longo'),
    html: z.string().min(1, 'HTML do email é obrigatório'),
    text: z.string().optional(),
  });

  private client: ResendClient;

  constructor(apiKey: string) {
    super();
    this.client = new ResendClient(apiKey);
  }

  protected async run(params: any): Promise<any> {
    return this.client.sendEmail(params.to, params.subject, params.html, params.text);
  }
}

// Ferramenta para enviar email com template
export class EmailSendTemplateTool extends BaseTool {
  name = 'email_send_template';
  description = 'Envia um email usando um template pré-definido';
  
  parameters = z.object({
    to: z.union([z.string().email(), z.array(z.string().email())]),
    templateId: z.enum(['follow-up', 'welcome', 'notification', 'custom']),
    data: z.record(z.string(), z.any()),
  });

  private client: ResendClient;

  constructor(apiKey: string) {
    super();
    this.client = new ResendClient(apiKey);
  }

  protected async run(params: any): Promise<any> {
    return this.client.sendTemplate(params.to, params.templateId, params.data);
  }

  // Sobrescrever o método execute para adicionar validação específica de template
  override async execute(params: any): Promise<any> {
    // Validar parâmetros
    const validatedParams = this.parameters.parse(params);
    
    // Validar dados específicos do template
    this.validateTemplateData(validatedParams.templateId, validatedParams.data);
    
    // Executar a lógica da ferramenta
    const result = await this.run(validatedParams);
    
    this.logger.log(`Template ${validatedParams.templateId} enviado com sucesso`);
    return result;
  }

  private validateTemplateData(templateId: string, data: any): void {
    switch (templateId) {
      case 'follow-up':
        if (!data.name && !data.email) {
          throw new Error('Template "follow-up" requer "name" ou "email" no objeto de dados');
        }
        break;
      case 'welcome':
        if (!data.name) {
          throw new Error('Template "welcome" requer "name" no objeto de dados');
        }
        break;
      case 'notification':
        if (!data.title || !data.message) {
          throw new Error('Template "notification" requer "title" e "message" no objeto de dados');
        }
        break;
    }
  }
}

// Ferramenta para verificar status de entrega de email
export class EmailGetDeliveryStatusTool extends BaseTool {
  name = 'email_get_delivery_status';
  description = 'Obtém o status de entrega de um email enviado';
  
  parameters = z.object({
    emailId: z.string().min(1, 'ID do email é obrigatório'),
  });

  private client: ResendClient;

  constructor(apiKey: string) {
    super();
    this.client = new ResendClient(apiKey);
  }

  protected async run(params: any): Promise<any> {
    return this.client.getDeliveryStatus(params.emailId);
  }
}

// Função para inicializar e registrar as ferramentas de email
export function initializeEmailTools(apiKey: string): void {
  const sendEmailTool = new EmailSendTool(apiKey);
  const sendTemplateTool = new EmailSendTemplateTool(apiKey);
  const getDeliveryStatusTool = new EmailGetDeliveryStatusTool(apiKey);

  toolRegistry.register(sendEmailTool);
  toolRegistry.register(sendTemplateTool);
  toolRegistry.register(getDeliveryStatusTool);

  emailLogger.log('Ferramentas de email registradas com sucesso');
}
