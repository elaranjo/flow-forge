# Quick Start Guide

Get started with FlowForge in 5 minutes.

## Prerequisites

- Node.js 18+ installed
- npm or pnpm package manager

## Step 1: Initialize Project (1 min)

```bash
npx @flowforge/cli init
```

Follow the prompts:
- **Project name**: my-workflows
- **API URL**: http://localhost:3000 (or your FlowForge instance)
- **API Key**: (optional for now)
- **Create examples**: Yes

This creates:
```
my-workflows/
├── workflows/
│   └── welcome-email.ts    # Example workflow
├── .flowforge/
│   └── config.json         # Configuration
├── .env                    # Environment variables
└── package.json
```

## Step 2: Install Dependencies (1 min)

```bash
cd my-workflows
npm install
```

## Step 3: Create Your First Workflow (2 min)

Create a new workflow:

```bash
npm run workflow:create lead-nurture -- --template lead-nurture
```

This generates `workflows/lead-nurture.ts`:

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
      subject: 'Welcome!',
      body: `Hi ${lead.name}, welcome to our platform!`,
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

## Step 4: Test Locally (1 min)

Test your workflow with sample data:

```bash
npm run workflow:test lead-nurture -- --input '{
  "lead": {
    "email": "john@example.com",
    "name": "John Doe"
  }
}'
```

You'll see:
```
🧪 FlowForge CLI - Test Workflow

📋 Test Configuration:
  Workflow: lead-nurture
  Input: { "lead": { "email": "john@example.com", "name": "John Doe" } }

✓ Running workflow test...
✓ Test completed successfully!

📊 Test Results:
  Status: COMPLETED
  Duration: 1234ms

  Output:
  { "success": true }

📝 Execution Logs:
  ✓ [welcome] Send Welcome Email
  ✓ [follow-up] Send follow-up
```

## Step 5: Deploy (Optional)

When ready to deploy to production:

```bash
# Set your API key
export FLOWFORGE_API_KEY=your-api-key

# Deploy
npm run workflow:deploy
```

## 🎉 You're Done!

You've created, tested, and deployed your first workflow in 5 minutes!

## Next Steps

### Learn More
- [SDK Documentation](./sdk-reference.md) - Full API reference
- [Workflow Recipes](./recipes.md) - 10 ready-to-use examples
- [Best Practices](./best-practices.md) - Production tips

### Build Common Workflows
- [Lead Nurture Campaign](./recipes.md#lead-nurture-campaign)
- [Deal Won Automation](./recipes.md#deal-won-automation)
- [Scheduled Reports](./recipes.md#scheduled-reports)
- [Webhook Integrations](./recipes.md#webhook-integrations)

### Advanced Features
- [Error Handling](./advanced/error-handling.md)
- [Testing Strategies](./advanced/testing.md)
- [Monitoring & Observability](./advanced/monitoring.md)
- [Performance Optimization](./advanced/performance.md)

## Need Help?

- 📚 [Full Documentation](https://docs.flowforge.io)
- 💬 [Discord Community](https://discord.gg/flowforge)
- 🐛 [GitHub Issues](https://github.com/flowforge/flowforge/issues)
- 📧 [Email Support](mailto:support@flowforge.io)

## Common Issues

### "FlowForge config not found"
Run `flowforge init` to initialize your project.

### "API key not configured"
Set `FLOWFORGE_API_KEY` in your `.env` file or environment.

### "Workflow not found"
Make sure your workflow file exists in the `workflows/` directory.

### TypeScript errors
Run `npm install` to ensure all dependencies are installed.
