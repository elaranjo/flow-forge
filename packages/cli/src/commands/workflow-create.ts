import chalk from 'chalk';
import ora from 'ora';
import prompts from 'prompts';
import fs from 'fs-extra';
import path from 'path';

interface CreateWorkflowOptions {
  template: string;
}

const templates = {
  basic: {
    name: 'Basic Workflow',
    description: 'Simple workflow with trigger and action',
    code: (name: string) => `import { createWorkflow } from '@flowforge/sdk';

export const ${toCamelCase(name)} = createWorkflow({
  id: '${name}',
  name: '${toTitleCase(name)}',
  trigger: {
    event: 'custom.event',
  },
  steps: async ({ event, step }) => {
    console.log('Workflow triggered:', event);

    await step.run('process', async () => {
      // Your workflow logic here
      return { processed: true };
    });

    return { success: true };
  },
});
`,
  },
  'lead-nurture': {
    name: 'Lead Nurture',
    description: 'Automated lead nurturing workflow',
    code: (name: string) => `import { createWorkflow } from '@flowforge/sdk';

export const ${toCamelCase(name)} = createWorkflow({
  id: '${name}',
  name: '${toTitleCase(name)}',
  trigger: {
    event: 'lead.created',
  },
  steps: async ({ event, step }) => {
    const lead = event.lead;

    await step.sendEmail('welcome', {
      to: lead.email,
      subject: 'Welcome!',
      body: \`Hi \${lead.name}, welcome to our platform!\`,
    });

    await step.waitFor('3 days');

    await step.sendEmail('follow-up', {
      to: lead.email,
      subject: 'How are you doing?',
      body: \`Hi \${lead.name}, just checking in!\`,
    });

    await step.waitFor('7 days');

    const score = await step.run('calculate-score', async () => {
      return Math.random() * 100;
    });

    if (score > 70) {
      await step.sendNotification('high-score', {
        message: \`Lead \${lead.name} has high engagement score: \${score}\`,
        channel: 'sales',
      });
    }

    return { success: true, score };
  },
});
`,
  },
  'deal-won': {
    name: 'Deal Won',
    description: 'Workflow triggered when deal is won',
    code: (name: string) => `import { createWorkflow } from '@flowforge/sdk';

export const ${toCamelCase(name)} = createWorkflow({
  id: '${name}',
  name: '${toTitleCase(name)}',
  trigger: {
    event: 'deal.status.changed',
    filter: { status: 'WON' },
  },
  steps: async ({ event, step }) => {
    const deal = event.deal;

    await step.createTask('onboarding', {
      title: \`Onboard \${deal.title}\`,
      description: 'Schedule kickoff call and send contract',
      priority: 'HIGH',
      dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
    });

    await step.sendEmail('congratulations', {
      to: deal.contact.email,
      subject: 'Welcome aboard!',
      body: \`Congratulations on choosing us! We're excited to work with you.\`,
    });

    await step.webhook('crm-sync', {
      url: process.env.CRM_WEBHOOK_URL,
      method: 'POST',
      body: { dealId: deal.id, status: 'WON' },
    });

    return { success: true };
  },
});
`,
  },
  scheduled: {
    name: 'Scheduled Report',
    description: 'Workflow that runs on a schedule',
    code: (name: string) => `import { createWorkflow } from '@flowforge/sdk';

export const ${toCamelCase(name)} = createWorkflow({
  id: '${name}',
  name: '${toTitleCase(name)}',
  trigger: {
    schedule: '0 9 * * 1', // Every Monday at 9 AM
  },
  steps: async ({ step }) => {
    const report = await step.run('generate-report', async () => {
      // Generate your report here
      return {
        totalDeals: 42,
        revenue: 150000,
        conversionRate: 23.5,
      };
    });

    await step.sendEmail('weekly-report', {
      to: 'team@company.com',
      subject: 'Weekly Sales Report',
      body: \`
        Weekly Report:
        - Total Deals: \${report.totalDeals}
        - Revenue: $\${report.revenue}
        - Conversion Rate: \${report.conversionRate}%
      \`,
    });

    return { success: true, report };
  },
});
`,
  },
};

function toCamelCase(str: string): string {
  return str
    .replace(/[-_\s]+(.)?/g, (_, c) => (c ? c.toUpperCase() : ''))
    .replace(/^(.)/, (c) => c.toLowerCase());
}

function toTitleCase(str: string): string {
  return str
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export async function createWorkflowCommand(
  name: string,
  options: CreateWorkflowOptions
): Promise<void> {
  console.log(chalk.blue.bold('\n⚡ FlowForge CLI - Create Workflow\n'));

  const workflowsDir = path.resolve(process.cwd(), 'workflows');

  if (!fs.existsSync(workflowsDir)) {
    console.log(chalk.red('❌ Workflows directory not found. Run "flowforge init" first.'));
    return;
  }

  const template = templates[options.template as keyof typeof templates];

  if (!template) {
    console.log(chalk.red(`❌ Template "${options.template}" not found.`));
    console.log(chalk.cyan('\nAvailable templates:'));
    Object.entries(templates).forEach(([key, value]) => {
      console.log(chalk.white(`  - ${key}: ${value.description}`));
    });
    return;
  }

  const response = await prompts([
    {
      type: 'confirm',
      name: 'confirm',
      message: `Create workflow "${name}" using template "${options.template}"?`,
      initial: true,
    },
  ]);

  if (!response.confirm) {
    console.log(chalk.yellow('\n⚠️  Workflow creation cancelled'));
    return;
  }

  const spinner = ora('Creating workflow...').start();

  try {
    const fileName = `${name}.ts`;
    const filePath = path.join(workflowsDir, fileName);

    if (fs.existsSync(filePath)) {
      spinner.fail(chalk.red(`Workflow "${name}" already exists`));
      return;
    }

    const code = template.code(name);
    await fs.writeFile(filePath, code);

    spinner.succeed(chalk.green('Workflow created successfully!'));

    console.log(chalk.cyan('\n📄 Workflow file:'));
    console.log(chalk.gray(`  workflows/${fileName}`));

    console.log(chalk.cyan('\n✨ Next steps:'));
    console.log(chalk.white('  1. Edit the workflow file'));
    console.log(chalk.white(`  2. Test: flowforge workflow:test ${name}`));
    console.log(chalk.white(`  3. Deploy: flowforge workflow:deploy -f workflows/${fileName}\n`));
  } catch (error) {
    spinner.fail(chalk.red('Failed to create workflow'));
    console.error(chalk.red(error instanceof Error ? error.message : 'Unknown error'));
    process.exit(1);
  }
}
