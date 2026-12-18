import type { WorkflowNode, WorkflowEdge } from './types';

interface GeneratedCode {
  code: string;
  imports: string[];
  errors: string[];
}

export class CodeGenerator {
  private imports = new Set<string>();
  private errors: string[] = [];

  generate(nodes: WorkflowNode[], edges: WorkflowEdge[]): GeneratedCode {
    this.imports.clear();
    this.errors = [];

    if (nodes.length === 0) {
      return {
        code: this.generateEmptyWorkflow(),
        imports: Array.from(this.imports),
        errors: [],
      };
    }

    const sortedNodes = this.topologicalSort(nodes, edges);
    const workflowCode = this.generateWorkflowCode(sortedNodes);

    return {
      code: workflowCode,
      imports: Array.from(this.imports),
      errors: this.errors,
    };
  }

  private generateEmptyWorkflow(): string {
    this.imports.add("import { createWorkflow } from '@flowforge/sdk';");
    
    return `import { createWorkflow } from '@flowforge/sdk';

export const myWorkflow = createWorkflow({
  id: 'my-workflow',
  name: 'My Workflow',
  trigger: {
    type: 'manual',
  },
  execute: async (context, step) => {
    // Add your workflow steps here
    return { success: true };
  },
});
`;
  }

  private topologicalSort(nodes: WorkflowNode[], edges: WorkflowEdge[]): WorkflowNode[] {
    const adjacencyList = new Map<string, string[]>();
    const inDegree = new Map<string, number>();

    nodes.forEach((node) => {
      adjacencyList.set(node.id, []);
      inDegree.set(node.id, 0);
    });

    edges.forEach((edge) => {
      if (edge.source && edge.target) {
        adjacencyList.get(edge.source)?.push(edge.target);
        inDegree.set(edge.target, (inDegree.get(edge.target) || 0) + 1);
      }
    });

    const queue: string[] = [];
    inDegree.forEach((degree, nodeId) => {
      if (degree === 0) queue.push(nodeId);
    });

    const sorted: WorkflowNode[] = [];
    while (queue.length > 0) {
      const nodeId = queue.shift()!;
      const node = nodes.find((n) => n.id === nodeId);
      if (node) sorted.push(node);

      adjacencyList.get(nodeId)?.forEach((neighborId) => {
        const newDegree = (inDegree.get(neighborId) || 0) - 1;
        inDegree.set(neighborId, newDegree);
        if (newDegree === 0) queue.push(neighborId);
      });
    }

    if (sorted.length !== nodes.length) {
      this.errors.push('Circular dependency detected in workflow');
      return nodes;
    }

    return sorted;
  }

  private generateWorkflowCode(nodes: WorkflowNode[]): string {
    this.imports.add("import { createWorkflow } from '@flowforge/sdk';");

    // Filtrar nodes válidos antes de gerar código
    const validNodes = nodes.filter((node) => node && node.data && node.data.type);
    
    if (validNodes.length < nodes.length) {
      this.errors.push(`${nodes.length - validNodes.length} invalid node(s) were skipped`);
    }

    const stepsCode = validNodes.map((node, index) => this.generateNodeCode(node, index)).join('\n\n');

    return `import { createWorkflow } from '@flowforge/sdk';

export const myWorkflow = createWorkflow({
  id: 'my-workflow',
  name: 'My Workflow',
  trigger: {
    type: 'manual',
  },
  execute: async (context, step) => {
${this.indent(stepsCode, 4)}

    return { success: true };
  },
});
`;
  }

  private generateNodeCode(node: WorkflowNode, index: number): string {
    if (!node || !node.data) {
      this.errors.push(`Node at index ${index} has no data`);
      return `// Error: Node ${index} has no data`;
    }

    const { type, config = {} } = node.data;

    if (!type) {
      this.errors.push(`Node at index ${index} has no type`);
      return `// Error: Node ${index} has no type`;
    }

    switch (type) {
      case 'createLead':
        return this.generateCreateLead(config, index);
      case 'updateLead':
        return this.generateUpdateLead(config, index);
      case 'createDeal':
        return this.generateCreateDeal(config, index);
      case 'updateDeal':
        return this.generateUpdateDeal(config, index);
      case 'createTask':
        return this.generateCreateTask(config, index);
      case 'sendEmail':
        return this.generateSendEmail(config, index);
      case 'sendNotification':
        return this.generateSendNotification(config, index);
      case 'ifElse':
        return this.generateIfElse(config, index);
      case 'switch':
        return this.generateSwitch(config, index);
      case 'loop':
        return this.generateLoop(config, index);
      case 'delay':
        return this.generateDelay(config, index);
      case 'waitForEvent':
        return this.generateWaitForEvent(config, index);
      case 'webhook':
        return this.generateWebhook(config, index);
      case 'slack':
        return this.generateSlack(config, index);
      default:
        this.errors.push(`Unknown node type: ${type}`);
        return `// Unknown node type: ${type}`;
    }
  }

  private generateCreateLead(config: Record<string, any>, index: number): string {
    const name = config.name || 'context.input.name';
    const email = config.email || 'context.input.email';
    const phone = config.phone ? `'${config.phone}'` : 'undefined';
    const source = config.source ? `'${config.source}'` : "'WEBSITE'";

    return `// Step ${index + 1}: Create Lead
const lead${index} = await step.run('create-lead-${index}', async () => {
  return await createLead({
    name: ${name},
    email: ${email},
    phone: ${phone},
    source: ${source},
    tenantId: context.tenantId,
  });
});`;
  }

  private generateUpdateLead(config: Record<string, any>, index: number): string {
    const leadId = config.leadId || 'lead0.id';
    const status = config.status ? `'${config.status}'` : 'undefined';
    const notes = config.notes ? `'${config.notes}'` : 'undefined';

    return `// Step ${index + 1}: Update Lead
await step.run('update-lead-${index}', async () => {
  return await updateLead(${leadId}, {
    status: ${status},
    notes: ${notes},
  });
});`;
  }

  private generateCreateDeal(config: Record<string, any>, index: number): string {
    const title = config.title || 'context.input.title';
    const configuredValue = config.value ?? 'context.input.value ?? "0"';
    const value = /^\d{1,16}(?:\.\d{1,4})?$/.test(String(configuredValue))
      ? JSON.stringify(String(configuredValue))
      : typeof configuredValue === 'number'
        ? JSON.stringify(String(configuredValue))
        : String(configuredValue);
    const contactId = config.contactId || 'context.input.contactId';

    return `// Step ${index + 1}: Create Deal
const deal${index} = await step.run('create-deal-${index}', async () => {
  return await createDeal({
    title: ${title},
    value: ${value},
    contactId: ${contactId},
    tenantId: context.tenantId,
  });
});`;
  }

  private generateUpdateDeal(config: Record<string, any>, index: number): string {
    const dealId = config.dealId || 'deal0.id';
    const status = config.status ? `'${config.status}'` : 'undefined';
    const configuredValue = config.value;
    const value = configuredValue == null
      ? 'undefined'
      : /^\d{1,16}(?:\.\d{1,4})?$/.test(String(configuredValue)) || typeof configuredValue === 'number'
        ? JSON.stringify(String(configuredValue))
        : String(configuredValue);

    return `// Step ${index + 1}: Update Deal
await step.run('update-deal-${index}', async () => {
  return await updateDeal(${dealId}, {
    status: ${status},
    value: ${value},
  });
});`;
  }

  private generateCreateTask(config: Record<string, any>, index: number): string {
    const title = config.title || 'context.input.title';
    const description = config.description ? `'${config.description}'` : 'undefined';
    const priority = config.priority ? `'${config.priority}'` : "'MEDIUM'";

    return `// Step ${index + 1}: Create Task
const task${index} = await step.createTask({
  title: ${title},
  description: ${description},
  priority: ${priority},
  tenantId: context.tenantId,
});`;
  }

  private generateSendEmail(config: Record<string, any>, index: number): string {
    const to = config.to || 'context.input.email';
    const subject = config.subject || 'context.input.subject';
    const body = config.body || 'context.input.body';

    return `// Step ${index + 1}: Send Email
await step.sendEmail({
  to: ${to},
  subject: ${subject},
  body: ${body},
});`;
  }

  private generateSendNotification(config: Record<string, any>, index: number): string {
    const message = config.message || 'context.input.message';
    const channel = config.channel || 'context.input.channel';
    const priority = config.priority ? `'${config.priority}'` : "'MEDIUM'";

    return `// Step ${index + 1}: Send Notification
await step.sendNotification({
  message: ${message},
  channel: ${channel},
  priority: ${priority},
});`;
  }

  private generateIfElse(config: Record<string, any>, index: number): string {
    const condition = config.condition || 'true';

    return `// Step ${index + 1}: If/Else
if (${condition}) {
  // True branch
  // Add steps here
} else {
  // False branch
  // Add steps here
}`;
  }

  private generateSwitch(config: Record<string, any>, index: number): string {
    const expression = config.expression || 'context.input.type';
    const cases = config.cases || '{}';

    return `// Step ${index + 1}: Switch
switch (${expression}) {
  case 'option1':
    // Handle option 1
    break;
  case 'option2':
    // Handle option 2
    break;
  default:
    // Handle default case
    break;
}`;
  }

  private generateLoop(config: Record<string, any>, index: number): string {
    const items = config.items || 'context.input.items';
    const maxIterations = config.maxIterations || '100';

    return `// Step ${index + 1}: Loop
for (const item of ${items}.slice(0, ${maxIterations})) {
  // Process each item
  await step.run(\`process-item-\${item.id}\`, async () => {
    // Add processing logic here
    return item;
  });
}`;
  }

  private generateDelay(config: Record<string, any>, index: number): string {
    const duration = config.duration || '1 hour';

    return `// Step ${index + 1}: Delay
await step.waitFor('${duration}');`;
  }

  private generateWaitForEvent(config: Record<string, any>, index: number): string {
    const event = config.event || 'event.name';
    const timeout = config.timeout || '7 days';

    return `// Step ${index + 1}: Wait for Event
await step.waitForEvent('${event}', { timeout: '${timeout}' });`;
  }

  private generateWebhook(config: Record<string, any>, index: number): string {
    const url = config.url || 'https://api.example.com/webhook';
    const method = config.method || 'POST';
    const headers = config.headers || '{}';
    const body = config.body || '{}';

    return `// Step ${index + 1}: Webhook
const response${index} = await step.webhook({
  url: '${url}',
  method: '${method}',
  headers: ${headers},
  body: ${body},
});`;
  }

  private generateSlack(config: Record<string, any>, index: number): string {
    const channel = config.channel || '#general';
    const message = config.message || 'context.input.message';

    return `// Step ${index + 1}: Slack Message
await step.run('slack-message-${index}', async () => {
  return await sendSlackMessage({
    channel: '${channel}',
    message: ${message},
  });
});`;
  }

  private indent(code: string, spaces: number): string {
    const indentation = ' '.repeat(spaces);
    return code
      .split('\n')
      .map((line) => (line.trim() ? indentation + line : line))
      .join('\n');
  }
}

export const codeGenerator = new CodeGenerator();
