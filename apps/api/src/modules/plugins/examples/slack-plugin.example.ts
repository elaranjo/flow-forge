/**
 * Example Plugin: Slack Integration
 * Demonstrates how to create a custom plugin for workflow actions
 */

import type { Plugin, PluginExecutionContext, PluginExecutionResult } from '../plugin.types';
import { PluginCategory } from '../plugin.types';

export const slackPlugin: Plugin = {
  metadata: {
    id: 'slack-notification',
    name: 'Slack Notification',
    version: '1.0.0',
    description: 'Send notifications to Slack channels',
    author: 'FlowForge Team',
    category: PluginCategory.NOTIFICATION,
    icon: '💬',
    tags: ['notification', 'slack', 'messaging'],
  },

  config: {
    schema: {
      webhookUrl: {
        type: 'string',
        label: 'Webhook URL',
        description: 'Slack incoming webhook URL',
        validation: {
          pattern: '^https://hooks\\.slack\\.com/services/.*',
        },
      },
      channel: {
        type: 'string',
        label: 'Default Channel',
        description: 'Default channel to post messages (optional)',
      },
      username: {
        type: 'string',
        label: 'Bot Username',
        description: 'Username for the bot',
        default: 'FlowForge Bot',
      },
      iconEmoji: {
        type: 'string',
        label: 'Icon Emoji',
        description: 'Emoji icon for the bot',
        default: ':robot_face:',
      },
    },
    required: ['webhookUrl'],
  },

  validate: (config) => {
    if (!config.webhookUrl) {
      return 'Webhook URL is required';
    }
    if (!config.webhookUrl.startsWith('https://hooks.example.com/')) {
      return 'Invalid Slack webhook URL';
    }
    return true;
  },

  execute: async (context: PluginExecutionContext): Promise<PluginExecutionResult> => {
    const { config, input } = context;

    try {
      const message = {
        text: input.message || input.text || 'No message provided',
        channel: input.channel || config.channel,
        username: config.username || 'FlowForge Bot',
        icon_emoji: config.iconEmoji || ':robot_face:',
        attachments: input.attachments,
      };

      const response = await fetch(config.webhookUrl as string, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(message),
      });

      if (!response.ok) {
        throw new Error(`Slack API error: ${response.status}`);
      }

      return {
        success: true,
        output: {
          sent: true,
          channel: message.channel,
          timestamp: new Date().toISOString(),
        },
        logs: [`Message sent to Slack channel: ${message.channel || 'default'}`],
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return {
        success: false,
        error: `Failed to send Slack message: ${message}`,
      };
    }
  },

  onInstall: async () => {
    // eslint-disable-next-line no-console -- plugin lifecycle logging by design
    console.log('Slack plugin installed');
  },

  onUninstall: async () => {
    // eslint-disable-next-line no-console -- plugin lifecycle logging by design
    console.log('Slack plugin uninstalled');
  },
};
