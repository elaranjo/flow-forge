import chalk from 'chalk';
import ora from 'ora';
import prompts from 'prompts';
import fs from 'fs-extra';
import path from 'path';

interface InitOptions {
  dir: string;
}

export async function initCommand(options: InitOptions): Promise<void> {
  console.log(chalk.blue.bold('\n🚀 FlowForge CLI - Initialize Project\n'));

  const response = await prompts([
    {
      type: 'text',
      name: 'projectName',
      message: 'Project name:',
      initial: 'my-flowforge-project',
    },
    {
      type: 'text',
      name: 'apiUrl',
      message: 'FlowForge API URL:',
      initial: 'http://localhost:3000',
    },
    {
      type: 'password',
      name: 'apiKey',
      message: 'API Key (optional):',
    },
    {
      type: 'confirm',
      name: 'createWorkflows',
      message: 'Create example workflows?',
      initial: true,
    },
  ]);

  if (!response.projectName) {
    console.log(chalk.red('\n❌ Project initialization cancelled'));
    return;
  }

  const spinner = ora('Creating project structure...').start();

  try {
    const projectDir = path.resolve(options.dir, response.projectName);

    await fs.ensureDir(projectDir);
    await fs.ensureDir(path.join(projectDir, 'workflows'));
    await fs.ensureDir(path.join(projectDir, '.flowforge'));

    const config = {
      name: response.projectName,
      apiUrl: response.apiUrl,
      apiKey: response.apiKey || '',
      version: '1.0.0',
    };

    await fs.writeJSON(path.join(projectDir, '.flowforge', 'config.json'), config, {
      spaces: 2,
    });

    const envContent = `FLOWFORGE_API_URL=${response.apiUrl}
FLOWFORGE_API_KEY=${response.apiKey || ''}
`;
    await fs.writeFile(path.join(projectDir, '.env'), envContent);

    const gitignore = `.flowforge/
.env
node_modules/
dist/
*.log
`;
    await fs.writeFile(path.join(projectDir, '.gitignore'), gitignore);

    const packageJson = {
      name: response.projectName,
      version: '1.0.0',
      description: 'FlowForge workflows',
      scripts: {
        'workflow:create': 'flowforge workflow:create',
        'workflow:deploy': 'flowforge workflow:deploy --all',
        'workflow:test': 'flowforge workflow:test',
      },
      dependencies: {
        '@flowforge/sdk': '^0.1.0',
      },
      devDependencies: {
        '@flowforge/cli': '^0.1.0',
        typescript: '^5.3.3',
        '@types/node': '^20.10.6',
      },
    };

    await fs.writeJSON(path.join(projectDir, 'package.json'), packageJson, {
      spaces: 2,
    });

    const tsconfig = {
      compilerOptions: {
        target: 'ES2020',
        module: 'commonjs',
        lib: ['ES2020'],
        outDir: './dist',
        rootDir: './workflows',
        strict: true,
        esModuleInterop: true,
        skipLibCheck: true,
        forceConsistentCasingInFileNames: true,
        resolveJsonModule: true,
      },
      include: ['workflows/**/*'],
      exclude: ['node_modules', 'dist'],
    };

    await fs.writeJSON(path.join(projectDir, 'tsconfig.json'), tsconfig, {
      spaces: 2,
    });

    const readme = `# ${response.projectName}

FlowForge workflow automation project.

## Getting Started

1. Install dependencies:
   \`\`\`bash
   npm install
   \`\`\`

2. Create a workflow:
   \`\`\`bash
   npm run workflow:create my-workflow
   \`\`\`

3. Deploy workflows:
   \`\`\`bash
   npm run workflow:deploy
   \`\`\`

4. Test a workflow:
   \`\`\`bash
   npm run workflow:test my-workflow
   \`\`\`

## Documentation

Visit [docs.flowforge.io](https://docs.flowforge.io) for full documentation.
`;
    await fs.writeFile(path.join(projectDir, 'README.md'), readme);

    if (response.createWorkflows) {
      const exampleWorkflow = `import { createWorkflow } from '@flowforge/sdk';

export const welcomeEmail = createWorkflow({
  id: 'welcome-email',
  name: 'Welcome Email Workflow',
  trigger: {
    event: 'lead.created',
  },
  steps: async ({ event, step }) => {
    const lead = event.lead;

    await step.sendEmail('welcome', {
      to: lead.email,
      subject: 'Welcome to FlowForge!',
      body: \`Hi \${lead.name}, welcome aboard!\`,
    });

    await step.waitFor('3 days');

    await step.sendEmail('follow-up', {
      to: lead.email,
      subject: 'How are you doing?',
      body: \`Hi \${lead.name}, just checking in!\`,
    });

    return { success: true };
  },
});
`;
      await fs.writeFile(
        path.join(projectDir, 'workflows', 'welcome-email.ts'),
        exampleWorkflow
      );
    }

    spinner.succeed(chalk.green('Project created successfully!'));

    console.log(chalk.cyan('\n📁 Project structure:'));
    console.log(chalk.gray(`  ${response.projectName}/`));
    console.log(chalk.gray('  ├── workflows/'));
    if (response.createWorkflows) {
      console.log(chalk.gray('  │   └── welcome-email.ts'));
    }
    console.log(chalk.gray('  ├── .flowforge/'));
    console.log(chalk.gray('  │   └── config.json'));
    console.log(chalk.gray('  ├── .env'));
    console.log(chalk.gray('  ├── .gitignore'));
    console.log(chalk.gray('  ├── package.json'));
    console.log(chalk.gray('  ├── tsconfig.json'));
    console.log(chalk.gray('  └── README.md'));

    console.log(chalk.cyan('\n✨ Next steps:'));
    console.log(chalk.white(`  cd ${response.projectName}`));
    console.log(chalk.white('  npm install'));
    console.log(chalk.white('  npm run workflow:create my-workflow'));
    console.log(chalk.white('  npm run workflow:deploy\n'));
  } catch (error) {
    spinner.fail(chalk.red('Failed to create project'));
    console.error(chalk.red(error instanceof Error ? error.message : 'Unknown error'));
    process.exit(1);
  }
}
