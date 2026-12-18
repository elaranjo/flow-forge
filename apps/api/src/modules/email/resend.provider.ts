import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

@Injectable()
export class ResendProvider {
  private readonly logger = new Logger(ResendProvider.name);
  private readonly resend: Resend;
  private readonly fromAddress: string;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('RESEND_API_KEY');
    this.fromAddress = this.configService.get<string>('EMAIL_FROM') || 'noreply@flowforge.com';

    if (!apiKey) {
      this.logger.warn('RESEND_API_KEY not configured — email sending will be disabled');
    }

    this.resend = new Resend(apiKey || 're_placeholder');
  }

  async send(params: {
    to: string | string[];
    subject: string;
    html: string;
    text?: string;
    cc?: string[];
    bcc?: string[];
    idempotencyKey?: string;
  }): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const apiKey = this.configService.get<string>('RESEND_API_KEY');
    if (!apiKey) {
      this.logger.warn('Email not sent — RESEND_API_KEY not configured');
      return { success: false, error: 'RESEND_API_KEY not configured' };
    }

    try {
      const recipients = Array.isArray(params.to) ? params.to : [params.to];

      const response = await this.resend.emails.send({
        from: this.fromAddress,
        to: recipients,
        subject: params.subject,
        html: params.html,
        text: params.text,
        cc: params.cc,
        bcc: params.bcc,
      }, params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : undefined);

      if (response.error) {
        this.logger.error('Resend API error', response.error);
        return { success: false, error: response.error.message };
      }

      const messageId = response.data?.id;
      this.logger.log(`Email sent via Resend to ${recipients.join(', ')}: ${messageId}`);
      return { success: true, messageId };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error('Failed to send email via Resend', { error: message });
      return { success: false, error: message };
    }
  }

  renderTemplate(
    subject: string,
    htmlBody: string,
    variables: Record<string, string>,
  ): { subject: string; html: string } {
    let renderedSubject = subject;
    let renderedHtml = htmlBody;

    for (const [key, value] of Object.entries(variables)) {
      const regex = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'g');
      renderedSubject = renderedSubject.replace(regex, value);
      renderedHtml = renderedHtml.replace(regex, this.escapeHtml(value));
    }

    return { subject: renderedSubject, html: renderedHtml };
  }

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}
