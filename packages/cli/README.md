# @flowforge/cli

FlowForge CLI - Workflow automation made simple.

## Installation

```bash
npm install -g @flowforge/cli
# or
npx @flowforge/cli
```

## Quick Start

### 1. Initialize a Project

```bash
npx @flowforge/cli init
```

This will:
- Create project structure
- Generate configuration files
- Set up example workflows (optional)

### 2. Create a Workflow

```bash
npx @flowforge/cli workflow:create lead-nurture --template lead-nurture
```

Available templates:
- `basic` - Simple workflow with trigger and action
- `lead-nurture` - Automated lead nurturing workflow
- `deal-won` - Workflow triggered when deal is won
- `scheduled` - Workflow that runs on a schedule

### 3. Test Your Workflow

```bash
npx @flowforge/cli workflow:test lead-nurture --input '{"lead": {"email": "test@example.com", "name": "John"}}'
```

### 4. Deploy to FlowForge

```bash
# Deploy single workflow
npx @flowforge/cli workflow:deploy --file workflows/lead-nurture.ts

# Deploy all workflows
npx @flowforge/cli workflow:deploy --all
```

## Commands

### `init`

Initialize a new FlowForge project.

```bash
flowforge init [options]
```

**Options:**
- `-d, --dir <directory>` - Project directory (default: current directory)

**Example:**
```bash
flowforge init -d my-project
```

### `workflow:create`

Create a new workflow from a template.

```bash
flowforge workflow:create <name> [options]
```

**Arguments:**
- `<name>` - Workflow name (kebab-case recommended)

**Options:**
- `-t, --template <template>` - Template to use (default: basic)

**Example:**
```bash
flowforge workflow:create welcome-email --template lead-nurture
```

### `workflow:deploy`

Deploy workflows to FlowForge.

```bash
flowforge workflow:deploy [options]
```

**Options:**
- `-f, --file <file>` - Workflow file to deploy
- `-a, --all` - Deploy all workflows

**Examples:**
```bash
# Deploy single workflow
flowforge workflow:deploy --file workflows/welcome-email.ts

# Deploy all workflows
flowforge workflow:deploy --all
```

### `workflow:test`

Test a workflow locally.

```bash
flowforge workflow:test <name> [options]
```

**Arguments:**
- `<name>` - Workflow name

**Options:**
- `-i, --input <json>` - Input data as JSON string
- `-f, --file <file>` - Input data from JSON file

**Examples:**
```bash
# Test with inline JSON
flowforge workflow:test welcome-email --input '{"lead": {"email": "test@example.com"}}'

# Test with file
flowforge workflow:test welcome-email --file test-data.json
```

## Configuration

FlowForge CLI uses a configuration file at `.flowforge/config.json`:

```json
{
  "name": "my-project",
  "apiUrl": "http://localhost:3000",
  "apiKey": "your-api-key",
  "version": "1.0.0"
}
```

You can also use environment variables:

```bash
FLOWFORGE_API_URL=https://api.flowforge.io
FLOWFORGE_API_KEY=your-api-key
```

## Project Structure

```
my-project/
├── workflows/          # Your workflow files
│   ├── welcome-email.ts
│   └── lead-nurture.ts
├── .flowforge/        # FlowForge configuration
│   └── config.json
├── .env               # Environment variables
├── .gitignore
├── package.json
├── tsconfig.json
└── README.md
```

## Workflow Example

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

    await step.sendEmail('welcome', {
      to: lead.email,
      subject: 'Welcome!',
      body: `Hi ${lead.name}, welcome to our platform!`,
    });

    await step.waitFor('3 days');

    await step.sendEmail('follow-up', {
      to: lead.email,
      subject: 'How are you doing?',
      body: `Hi ${lead.name}, just checking in!`,
    });

    return { success: true };
  },
});
```

## Best Practices

1. **Use TypeScript** - Get type safety and autocomplete
2. **Test locally** - Always test workflows before deploying
3. **Version control** - Commit your workflows to git
4. **Environment variables** - Keep API keys in `.env`
5. **Descriptive names** - Use clear, descriptive workflow names

## Troubleshooting

### "FlowForge config not found"

Run `flowforge init` to initialize your project.

### "API key not configured"

Set your API key in `.env` or `.flowforge/config.json`:

```bash
FLOWFORGE_API_KEY=your-api-key
```

### "Workflow not found"

Make sure your workflow file exists in the `workflows/` directory.

## Support

- Documentation: https://docs.flowforge.io
- GitHub: https://github.com/flowforge/flowforge
- Discord: https://discord.gg/flowforge

## License

MIT
