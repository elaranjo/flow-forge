# @flowforge/sdk

FlowForge SDK - Type-safe workflow automation with Inngest-level simplicity.

## Installation

```bash
npm install @flowforge/sdk
```

## Quick Start

```typescript
import { createWorkflow } from '@flowforge/sdk';

export const leadNurture = createWorkflow({
  id: 'lead-nurture',
  name: 'Lead Nurture Workflow',
  trigger: {
    event: 'lead.created',
  },
  steps: async ({ event, step }) => {
    const lead = event.lead;

    // Send welcome email
    await step.sendEmail('welcome', {
      to: lead.email,
      subject: 'Welcome to FlowForge!',
      body: `Hi ${lead.name}, welcome aboard!`,
    });

    // Wait 3 days
    await step.waitFor('3 days');

    // Send follow-up
    await step.sendEmail('follow-up', {
      to: lead.email,
      subject: 'How are you doing?',
      body: `Hi ${lead.name}, just checking in!`,
    });

    return { success: true };
  },
});
```

## Core Concepts

### Workflows

Workflows are defined using the `createWorkflow` function:

```typescript
const workflow = createWorkflow({
  id: 'unique-workflow-id',
  name: 'Human Readable Name',
  trigger: { /* trigger config */ },
  steps: async ({ event, step }) => {
    // Your workflow logic
  },
});
```

### Triggers

#### Event Trigger

Trigger workflow when an event occurs:

```typescript
trigger: {
  event: 'lead.created',
  filter: { status: 'NEW' }, // Optional filter
}
```

#### Schedule Trigger

Trigger workflow on a schedule (cron format):

```typescript
trigger: {
  schedule: '0 9 * * 1', // Every Monday at 9 AM
}
```

### Steps

Steps are the building blocks of your workflow. Each step is automatically retried on failure and logged for observability.

#### `step.run()`

Execute custom logic:

```typescript
const result = await step.run('calculate-score', async () => {
  const score = await calculateLeadScore(lead);
  return score;
});
```

#### `step.sendEmail()`

Send an email:

```typescript
await step.sendEmail('welcome-email', {
  to: 'user@example.com',
  subject: 'Welcome!',
  body: 'Welcome to our platform!',
  cc: ['team@example.com'],
  attachments: [
    {
      filename: 'guide.pdf',
      content: pdfBuffer,
    },
  ],
});
```

#### `step.sendNotification()`

Send a notification:

```typescript
await step.sendNotification('alert', {
  message: 'High-value lead detected!',
  channel: 'sales',
  priority: 'HIGH',
  recipients: ['sales@company.com'],
});
```

#### `step.createTask()`

Create a task:

```typescript
await step.createTask('follow-up', {
  title: 'Follow up with lead',
  description: 'Schedule a call',
  priority: 'HIGH',
  dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
  assignee: 'john@company.com',
  dealId: deal.id,
});
```

#### `step.webhook()`

Call an external webhook:

```typescript
const response = await step.webhook('sync-crm', {
  url: 'https://api.external-crm.com/sync',
  method: 'POST',
  headers: {
    'Authorization': 'Bearer token',
  },
  body: {
    leadId: lead.id,
    data: lead,
  },
  timeout: 5000,
});
```

#### `step.waitFor()`

Wait for a duration:

```typescript
await step.waitFor('3 days');
await step.waitFor('2 hours');
await step.waitFor('30 minutes');
await step.waitFor(5000); // milliseconds
```

#### `step.condition()`

Conditional logic:

```typescript
const shouldContinue = await step.condition(score > 70);

if (shouldContinue) {
  await step.sendNotification('high-score', {
    message: 'Lead has high engagement!',
  });
}
```

`condition()` also accepts a string expression that is evaluated against the
workflow's event data. Event fields are exposed both at the top level and under
`ctx`:

```typescript
// Both of these evaluate the same event field
const a = await step.condition('ctx.deal.value > 1000');
const b = await step.condition('deal.value > 1000');
```

Expressions support literals, event-property access, comparisons, arithmetic,
`&&`, `||`, `!`, and ternaries. Function calls and prototype properties are
rejected; values are interpreted from a parsed syntax tree without `eval` or
`Function`. Invalid or unsupported expressions throw a descriptive error.

## Runtime execution

Workflows are executed with `workflow.execute(context, options)`. Remote steps
(`sendEmail`, `sendNotification`, `createTask`) call the FlowForge API, so they
require `apiUrl` and `apiKey` credentials:

```typescript
const result = await workflow.execute(
  {
    event: { lead: { id: '123', name: 'Ada' } },
    workflowId: 'wf-1',
    executionId: 'exec-1',
    tenantId: 'tenant-1',
  },
  {
    apiUrl: 'https://api.flowforge.io',
    apiKey: 'your-api-key',
  }
);
```

### Environment variable fallback

When `apiUrl`/`apiKey` are not passed to `execute()`, the SDK falls back to the
`FLOWFORGE_API_URL` and `FLOWFORGE_API_KEY` environment variables. Explicit
options always take precedence over the environment:

```bash
export FLOWFORGE_API_URL=https://api.flowforge.io
export FLOWFORGE_API_KEY=your-api-key
```

### Missing credentials

If a remote step runs without credentials (no options and no environment
variables), it throws an error identifying the missing credential. This is
intentional — remote steps never silently fall back to a mock.

## Examples

### Lead Nurture Campaign

```typescript
import { createWorkflow } from '@flowforge/sdk';

export const leadNurture = createWorkflow({
  id: 'lead-nurture',
  trigger: { event: 'lead.created' },
  steps: async ({ event, step }) => {
    const lead = event.lead;

    await step.sendEmail('day-0', {
      to: lead.email,
      subject: 'Welcome!',
      body: `Hi ${lead.name}, welcome!`,
    });

    await step.waitFor('3 days');

    await step.sendEmail('day-3', {
      to: lead.email,
      subject: 'Getting started guide',
      body: 'Here are some tips...',
    });

    await step.waitFor('4 days');

    const score = await step.run('calculate-score', async () => {
      return Math.random() * 100;
    });

    if (score > 70) {
      await step.sendNotification('hot-lead', {
        message: `${lead.name} is highly engaged!`,
        channel: 'sales',
      });
    }

    return { success: true, score };
  },
});
```

### Deal Won Automation

```typescript
export const dealWon = createWorkflow({
  id: 'deal-won',
  trigger: {
    event: 'deal.status.changed',
    filter: { status: 'WON' },
  },
  steps: async ({ event, step }) => {
    const deal = event.deal;

    await step.createTask('onboarding', {
      title: `Onboard ${deal.title}`,
      description: 'Schedule kickoff call',
      priority: 'HIGH',
      dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
    });

    await step.sendEmail('congratulations', {
      to: deal.contact.email,
      subject: 'Welcome aboard!',
      body: `Congratulations! We're excited to work with you.`,
    });

    await step.webhook('sync-crm', {
      url: process.env.CRM_WEBHOOK_URL!,
      method: 'POST',
      body: { dealId: deal.id, status: 'WON' },
    });

    return { success: true };
  },
});
```

### Scheduled Report

```typescript
export const weeklyReport = createWorkflow({
  id: 'weekly-report',
  trigger: {
    schedule: '0 9 * * 1', // Every Monday at 9 AM
  },
  steps: async ({ step }) => {
    const report = await step.run('generate-report', async () => {
      // Generate your report
      return {
        totalDeals: 42,
        revenue: 150000,
        conversionRate: 23.5,
      };
    });

    await step.sendEmail('report', {
      to: 'team@company.com',
      subject: 'Weekly Sales Report',
      body: `
        Total Deals: ${report.totalDeals}
        Revenue: $${report.revenue}
        Conversion Rate: ${report.conversionRate}%
      `,
    });

    return { success: true, report };
  },
});
```

## Type Safety

The SDK is fully typed with TypeScript:

```typescript
import { createWorkflow, type WorkflowContext } from '@flowforge/sdk';

interface LeadCreatedEvent {
  lead: {
    id: string;
    name: string;
    email: string;
    score: number;
  };
}

export const workflow = createWorkflow<LeadCreatedEvent>({
  id: 'typed-workflow',
  trigger: { event: 'lead.created' },
  steps: async ({ event, step }) => {
    // event.lead is fully typed!
    const leadName = event.lead.name;
    
    return { success: true };
  },
});
```

## Best Practices

1. **Use descriptive step IDs** - Makes debugging easier
2. **Keep steps idempotent** - Steps may be retried
3. **Handle errors gracefully** - Use try-catch for critical operations
4. **Use type safety** - Define event types for better DX
5. **Test locally** - Use the CLI to test before deploying

## API Reference

### `createWorkflow<TEvent>(config)`

Creates a new workflow.

**Parameters:**
- `config.id` (string, required) - Unique workflow identifier
- `config.name` (string, optional) - Human-readable name
- `config.trigger` (object, required) - Trigger configuration
- `config.steps` (function, required) - Workflow steps function

**Returns:** `Workflow<TEvent>`

### Workflow Context

The context object passed to your steps function:

```typescript
interface WorkflowContext<TEvent> {
  event: TEvent;              // Trigger event data
  step: StepHelpers;          // Step helper functions
  workflowId: string;         // Workflow ID
  executionId: string;        // Execution ID
  tenantId: string;           // Tenant ID
  userId?: string;            // User ID (if available)
}
```

## Support

- Documentation: https://docs.flowforge.io
- GitHub: https://github.com/flowforge/flowforge
- Discord: https://discord.gg/flowforge

## License

MIT
