import type { NodeCategory, NodeDefinition } from './types';

export const nodeCategories: NodeCategory[] = [
  {
    id: 'crm',
    label: 'CRM Actions',
    icon: '👥',
    nodes: [
      {
        type: 'createLead',
        label: 'Create Lead',
        description: 'Create a new lead in the CRM',
        icon: '➕',
        category: 'crm',
        configSchema: [
          { name: 'name', label: 'Lead Name', type: 'text', required: true },
          { name: 'email', label: 'Email', type: 'text', required: true },
          { name: 'phone', label: 'Phone', type: 'text' },
          { name: 'source', label: 'Source', type: 'select', options: [
            { label: 'Website', value: 'WEBSITE' },
            { label: 'Referral', value: 'REFERRAL' },
            { label: 'Social Media', value: 'SOCIAL' },
          ]},
        ],
      },
      {
        type: 'updateLead',
        label: 'Update Lead',
        description: 'Update an existing lead',
        icon: '✏️',
        category: 'crm',
        configSchema: [
          { name: 'leadId', label: 'Lead ID', type: 'text', required: true },
          { name: 'status', label: 'Status', type: 'select', options: [
            { label: 'New', value: 'NEW' },
            { label: 'In Progress', value: 'IN_PROGRESS' },
            { label: 'Converted', value: 'CONVERTED' },
            { label: 'Rejected', value: 'REJECTED' },
          ]},
          { name: 'notes', label: 'Notes', type: 'textarea' },
        ],
      },
      {
        type: 'createDeal',
        label: 'Create Deal',
        description: 'Create a new deal',
        icon: '💰',
        category: 'crm',
        configSchema: [
          { name: 'title', label: 'Deal Title', type: 'text', required: true },
          { name: 'value', label: 'Value (decimal string)', type: 'text', required: true },
          { name: 'contactId', label: 'Contact ID', type: 'text', required: true },
          { name: 'pipelineStageId', label: 'Pipeline Stage', type: 'text' },
        ],
      },
      {
        type: 'updateDeal',
        label: 'Update Deal',
        description: 'Update an existing deal',
        icon: '📝',
        category: 'crm',
        configSchema: [
          { name: 'dealId', label: 'Deal ID', type: 'text', required: true },
          { name: 'status', label: 'Status', type: 'select', options: [
            { label: 'Open', value: 'OPEN' },
            { label: 'Won', value: 'WON' },
            { label: 'Lost', value: 'LOST' },
          ]},
          { name: 'value', label: 'Value (decimal string)', type: 'text' },
        ],
      },
      {
        type: 'createTask',
        label: 'Create Task',
        description: 'Create a task for follow-up',
        icon: '✅',
        category: 'crm',
        configSchema: [
          { name: 'title', label: 'Task Title', type: 'text', required: true },
          { name: 'description', label: 'Description', type: 'textarea' },
          { name: 'priority', label: 'Priority', type: 'select', options: [
            { label: 'Low', value: 'LOW' },
            { label: 'Medium', value: 'MEDIUM' },
            { label: 'High', value: 'HIGH' },
          ]},
          { name: 'dueDate', label: 'Due Date', type: 'text', placeholder: '2024-12-31' },
        ],
      },
      {
        type: 'sendEmail',
        label: 'Send Email',
        description: 'Send an email',
        icon: '📧',
        category: 'crm',
        configSchema: [
          { name: 'to', label: 'To', type: 'text', required: true },
          { name: 'subject', label: 'Subject', type: 'text', required: true },
          { name: 'body', label: 'Body', type: 'textarea', required: true },
          { name: 'cc', label: 'CC', type: 'text' },
        ],
      },
      {
        type: 'sendNotification',
        label: 'Send Notification',
        description: 'Send a notification',
        icon: '🔔',
        category: 'crm',
        configSchema: [
          { name: 'message', label: 'Message', type: 'text', required: true },
          { name: 'channel', label: 'Channel', type: 'text', required: true },
          { name: 'priority', label: 'Priority', type: 'select', options: [
            { label: 'Low', value: 'LOW' },
            { label: 'Medium', value: 'MEDIUM' },
            { label: 'High', value: 'HIGH' },
          ]},
        ],
      },
    ],
  },
  {
    id: 'logic',
    label: 'Logic',
    icon: '🔀',
    nodes: [
      {
        type: 'ifElse',
        label: 'If/Else',
        description: 'Conditional branching',
        icon: '❓',
        category: 'logic',
        configSchema: [
          { name: 'condition', label: 'Condition', type: 'text', required: true, placeholder: 'lead.score > 70' },
        ],
      },
      {
        type: 'switch',
        label: 'Switch',
        description: 'Multiple condition branches',
        icon: '🔀',
        category: 'logic',
        configSchema: [
          { name: 'expression', label: 'Expression', type: 'text', required: true, placeholder: 'lead.source' },
          { name: 'cases', label: 'Cases (JSON)', type: 'json', required: true, placeholder: '{"WEBSITE": "path1", "REFERRAL": "path2"}' },
        ],
      },
      {
        type: 'loop',
        label: 'Loop',
        description: 'Iterate over items',
        icon: '🔁',
        category: 'logic',
        configSchema: [
          { name: 'items', label: 'Items', type: 'text', required: true, placeholder: 'leads' },
          { name: 'maxIterations', label: 'Max Iterations', type: 'number', defaultValue: 100 },
        ],
      },
    ],
  },
  {
    id: 'wait',
    label: 'Wait',
    icon: '⏱️',
    nodes: [
      {
        type: 'delay',
        label: 'Delay',
        description: 'Wait for a duration',
        icon: '⏰',
        category: 'wait',
        configSchema: [
          { name: 'duration', label: 'Duration', type: 'text', required: true, placeholder: '3 days' },
        ],
      },
      {
        type: 'waitForEvent',
        label: 'Wait for Event',
        description: 'Wait for an event to occur',
        icon: '⏳',
        category: 'wait',
        configSchema: [
          { name: 'event', label: 'Event Name', type: 'text', required: true, placeholder: 'lead.converted' },
          { name: 'timeout', label: 'Timeout', type: 'text', placeholder: '7 days' },
        ],
      },
    ],
  },
  {
    id: 'integrations',
    label: 'Integrations',
    icon: '🔌',
    nodes: [
      {
        type: 'webhook',
        label: 'Webhook',
        description: 'Call external API',
        icon: '🌐',
        category: 'integrations',
        configSchema: [
          { name: 'url', label: 'URL', type: 'text', required: true },
          { name: 'method', label: 'Method', type: 'select', required: true, options: [
            { label: 'GET', value: 'GET' },
            { label: 'POST', value: 'POST' },
            { label: 'PUT', value: 'PUT' },
            { label: 'DELETE', value: 'DELETE' },
          ]},
          { name: 'headers', label: 'Headers (JSON)', type: 'json', placeholder: '{"Authorization": "Bearer token"}' },
          { name: 'body', label: 'Body (JSON)', type: 'json' },
        ],
      },
      {
        type: 'slack',
        label: 'Slack Message',
        description: 'Send message to Slack',
        icon: '💬',
        category: 'integrations',
        configSchema: [
          { name: 'channel', label: 'Channel', type: 'text', required: true, placeholder: '#sales' },
          { name: 'message', label: 'Message', type: 'textarea', required: true },
        ],
      },
      {
        type: 'whatsappMessage',
        label: 'WhatsApp',
        description: 'Send message via WhatsApp',
        icon: '💬',
        category: 'integrations',
        configSchema: [
          { name: 'action', label: 'Action', type: 'select', required: true, options: [
            { label: 'Send Message', value: 'sendMessage' },
          ]},
          { name: 'to', label: 'Recipient Phone', type: 'text', required: true, placeholder: '+5511999999999' },
          { name: 'message', label: 'Message', type: 'textarea', required: true },
        ],
      },
      {
        type: 'telegramMessage',
        label: 'Telegram',
        description: 'Send message via Telegram bot',
        icon: '✈️',
        category: 'integrations',
        configSchema: [
          { name: 'action', label: 'Action', type: 'select', required: true, options: [
            { label: 'Send Message', value: 'sendMessage' },
          ]},
          { name: 'chatId', label: 'Chat ID', type: 'text', required: true, placeholder: '123456789' },
          { name: 'message', label: 'Message', type: 'textarea', required: true },
          { name: 'parseMode', label: 'Parse Mode', type: 'select', options: [
            { label: 'Plain Text', value: '' },
            { label: 'Markdown', value: 'Markdown' },
            { label: 'HTML', value: 'HTML' },
          ]},
        ],
      },
      {
        type: 'googleCalendar',
        label: 'Google Calendar',
        description: 'Create bookings and check availability',
        icon: '📅',
        category: 'integrations',
        configSchema: [
          { name: 'action', label: 'Action', type: 'select', required: true, options: [
            { label: 'Check Availability', value: 'checkAvailability' },
            { label: 'Create Booking', value: 'createBooking' },
            { label: 'Cancel Booking', value: 'cancelBooking' },
          ]},
          { name: 'serviceId', label: 'Service', type: 'dynamic-select', dataSource: 'services.list', labelField: 'name', valueField: 'id', emptyMessage: 'No services configured. Go to Settings > Services.' },
          { name: 'resourceId', label: 'Resource', type: 'dynamic-select', dataSource: 'calendar.listResources', labelField: 'name', valueField: 'id', emptyMessage: 'No calendar resources configured.' },
          { name: 'customerName', label: 'Customer Name', type: 'text', placeholder: '{{lead.name}}' },
          { name: 'customerEmail', label: 'Customer Email', type: 'text', placeholder: '{{lead.email}}' },
          { name: 'date', label: 'Date', type: 'text', placeholder: '{{input.date}} or 2024-12-31' },
        ],
      },
      {
        type: 'platformEmail',
        label: 'Email (Platform)',
        description: 'Send email via platform service',
        icon: '📨',
        category: 'integrations',
        configSchema: [
          { name: 'to', label: 'To', type: 'text', required: true, placeholder: '{{lead.email}}' },
          { name: 'subject', label: 'Subject', type: 'text', required: true },
          { name: 'body', label: 'Body', type: 'textarea', required: true },
          { name: 'cc', label: 'CC', type: 'text' },
        ],
      },
      {
        type: 'instagramMessage',
        label: 'Instagram',
        description: 'Send message via Instagram',
        icon: '📸',
        category: 'integrations',
        configSchema: [
          { name: 'recipientId', label: 'Recipient ID', type: 'text', required: true },
          { name: 'message', label: 'Message', type: 'textarea', required: true },
        ],
      },
    ],
  },
  {
    id: 'ai',
    label: 'AI',
    icon: '🤖',
    nodes: [
      {
        type: 'aiDecision',
        label: 'AI Decision',
        description: 'AI-powered classification and scoring',
        icon: '🎯',
        category: 'ai',
        configSchema: [
          { name: 'data', label: 'Data (JSON)', type: 'json', required: true, placeholder: '{"leadScore": 85, "industry": "SaaS"}' },
          { name: 'criteria', label: 'Decision Criteria', type: 'textarea', required: true, placeholder: 'Classify lead quality based on score and industry fit' },
          { name: 'options', label: 'Options (comma-separated)', type: 'text', required: true, placeholder: 'hot, warm, cold' },
        ],
      },
      {
        type: 'aiWriter',
        label: 'AI Writer',
        description: 'Generate content with AI',
        icon: '✍️',
        category: 'ai',
        configSchema: [
          { name: 'type', label: 'Content Type', type: 'select', required: true, options: [
            { label: 'Email', value: 'email' },
            { label: 'Summary', value: 'summary' },
            { label: 'Description', value: 'description' },
          ]},
          { name: 'context', label: 'Context (JSON)', type: 'json', required: true, placeholder: '{"leadName": "João", "company": "TechCorp"}' },
          { name: 'tone', label: 'Tone', type: 'select', options: [
            { label: 'Professional', value: 'professional' },
            { label: 'Casual', value: 'casual' },
            { label: 'Formal', value: 'formal' },
          ]},
          { name: 'language', label: 'Language', type: 'select', options: [
            { label: 'English', value: 'en' },
            { label: 'Portuguese', value: 'pt' },
          ]},
        ],
      },
      {
        type: 'aiDataExtractor',
        label: 'AI Data Extractor',
        description: 'Extract structured data from text',
        icon: '🔍',
        category: 'ai',
        configSchema: [
          { name: 'text', label: 'Text to Extract From', type: 'textarea', required: true, placeholder: 'Olá, sou Maria da XYZ Corp...' },
          { name: 'schema', label: 'Schema (JSON)', type: 'json', required: true, placeholder: '{"name": {"type": "string", "description": "Person name"}}' },
        ],
      },
      {
        type: 'knowledgeBase',
        label: 'Knowledge Base',
        description: 'Define knowledge content for the AI agent',
        icon: '📚',
        category: 'ai',
        configSchema: [
          { name: 'name', label: 'Knowledge Name', type: 'text', placeholder: 'E.g., Service Descriptions' },
          { name: 'category', label: 'Category', type: 'select', options: [
            { label: 'Service Description', value: 'service' },
            { label: 'Business Rules', value: 'rules' },
            { label: 'FAQ', value: 'faq' },
            { label: 'AI Prompt', value: 'prompt' },
            { label: 'General', value: 'general' },
          ]},
          { name: 'content', label: 'Knowledge Content', type: 'textarea', required: true, placeholder: 'Enter service descriptions, business rules, FAQ answers, or AI prompts...' },
        ],
      },
    ],
  },
];

export const allNodeDefinitions: NodeDefinition[] = nodeCategories.flatMap(
  (category) => category.nodes
);

export function getNodeDefinition(type: string): NodeDefinition | undefined {
  return allNodeDefinitions.find((node) => node.type === type);
}
