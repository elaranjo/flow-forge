import { Injectable, Logger } from '@nestjs/common';
import { ResendProvider } from '../email/resend.provider';

interface EmailOptions {
  to: string[];
  subject: string;
  html: string;
  text?: string;
}

@Injectable()
export class NotificationEmailService {
  private readonly logger = new Logger(NotificationEmailService.name);

  constructor(private readonly resendProvider: ResendProvider) {
    this.logger.log('NotificationEmailService initialized with Resend');
  }

  async sendEmail(options: EmailOptions): Promise<boolean> {
    const result = await this.resendProvider.send({
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text,
    });

    if (result.success) {
      this.logger.log(`Email sent to ${options.to.join(', ')}: ${options.subject}`);
      return true;
    }

    this.logger.error(`Failed to send email to ${options.to.join(', ')}: ${result.error}`);
    return false;
  }

  async sendAlertEmail(alert: {
    name: string;
    severity: string;
    type: string;
    threshold: number;
    timeWindow: number;
    workflowName: string;
  }, recipients: string[]): Promise<boolean> {
    const severityColors: Record<string, string> = {
      INFO: '#3b82f6',
      WARNING: '#f59e0b',
      CRITICAL: '#ef4444',
    };

    const severityEmojis: Record<string, string> = {
      INFO: 'ℹ️',
      WARNING: '⚠️',
      CRITICAL: '🚨',
    };

    const color = severityColors[alert.severity] || '#6b7280';
    const emoji = severityEmojis[alert.severity] || '🔔';

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: ${color}; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
            .content { background: #f9fafb; padding: 20px; border: 1px solid #e5e7eb; }
            .footer { background: #f3f4f6; padding: 15px; border-radius: 0 0 8px 8px; text-align: center; font-size: 12px; color: #6b7280; }
            .detail { margin: 10px 0; padding: 10px; background: white; border-left: 3px solid ${color}; }
            .detail strong { color: ${color}; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1 style="margin: 0;">${emoji} Workflow Alert: ${alert.name}</h1>
            </div>
            <div class="content">
              <p>A workflow alert has been triggered for <strong>${alert.workflowName}</strong>.</p>
              
              <div class="detail">
                <strong>Severity:</strong> ${alert.severity}
              </div>
              
              <div class="detail">
                <strong>Alert Type:</strong> ${alert.type}
              </div>
              
              <div class="detail">
                <strong>Threshold:</strong> ${alert.threshold}${alert.type.includes('RATE') ? '%' : alert.type === 'EXECUTION_DURATION' ? 'ms' : ''}
              </div>
              
              <div class="detail">
                <strong>Time Window:</strong> ${alert.timeWindow} minutes
              </div>
              
              <p style="margin-top: 20px;">
                Please review your workflow and take appropriate action if necessary.
              </p>
            </div>
            <div class="footer">
              <p>This is an automated alert from FlowForge Workflows</p>
            </div>
          </div>
        </body>
      </html>
    `;

    return this.sendEmail({
      to: recipients,
      subject: `${emoji} Workflow Alert: ${alert.name} [${alert.severity}]`,
      html,
    });
  }

  async sendTaskAssignedEmail(task: {
    title: string;
    description?: string;
    workflowName: string;
    dueDate?: Date;
    taskUrl: string;
  }, recipient: string): Promise<boolean> {
    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: #3b82f6; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
            .content { background: #f9fafb; padding: 20px; border: 1px solid #e5e7eb; }
            .footer { background: #f3f4f6; padding: 15px; border-radius: 0 0 8px 8px; text-align: center; font-size: 12px; color: #6b7280; }
            .button { display: inline-block; padding: 12px 24px; background: #3b82f6; color: white; text-decoration: none; border-radius: 6px; margin: 20px 0; }
            .detail { margin: 10px 0; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1 style="margin: 0;">📋 New Task Assigned</h1>
            </div>
            <div class="content">
              <p>You have been assigned a new task in the workflow <strong>${task.workflowName}</strong>.</p>
              
              <div class="detail">
                <strong>Task:</strong> ${task.title}
              </div>
              
              ${task.description ? `
              <div class="detail">
                <strong>Description:</strong><br/>
                ${task.description}
              </div>
              ` : ''}
              
              ${task.dueDate ? `
              <div class="detail">
                <strong>Due Date:</strong> ${new Date(task.dueDate).toLocaleString()}
              </div>
              ` : ''}
              
              <a href="${task.taskUrl}" class="button">View Task</a>
              
              <p style="margin-top: 20px; font-size: 14px; color: #6b7280;">
                Please complete this task to allow the workflow to continue.
              </p>
            </div>
            <div class="footer">
              <p>FlowForge Workflows</p>
            </div>
          </div>
        </body>
      </html>
    `;

    return this.sendEmail({
      to: [recipient],
      subject: `📋 New Task Assigned: ${task.title}`,
      html,
    });
  }
}
