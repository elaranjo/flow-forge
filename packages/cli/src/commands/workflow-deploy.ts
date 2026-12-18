import chalk from 'chalk';
import ora from 'ora';
import fs from 'fs-extra';
import path from 'path';
import axios from 'axios';
import dotenv from 'dotenv';

interface DeployWorkflowOptions {
  file?: string;
  all?: boolean;
}

interface FlowForgeConfig {
  apiUrl: string;
  apiKey: string;
}

async function loadConfig(): Promise<FlowForgeConfig> {
  dotenv.config();

  const configPath = path.resolve(process.cwd(), '.flowforge', 'config.json');

  if (!fs.existsSync(configPath)) {
    throw new Error('FlowForge config not found. Run "flowforge init" first.');
  }

  const config = await fs.readJSON(configPath);

  return {
    apiUrl: process.env.FLOWFORGE_API_URL || config.apiUrl,
    apiKey: process.env.FLOWFORGE_API_KEY || config.apiKey,
  };
}

async function deployWorkflow(
  filePath: string,
  config: FlowForgeConfig
): Promise<{ success: boolean; workflowId?: string; error?: string }> {
  try {
    const code = await fs.readFile(filePath, 'utf-8');
    const fileName = path.basename(filePath, '.ts');

    const response = await axios.post(
      `${config.apiUrl}/api/workflows/deploy`,
      {
        name: fileName,
        code,
      },
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
      }
    );

    return {
      success: true,
      workflowId: response.data.id,
    };
  } catch (error) {
    if (axios.isAxiosError(error)) {
      return {
        success: false,
        error: error.response?.data?.message || error.message,
      };
    }
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

export async function deployWorkflowCommand(options: DeployWorkflowOptions): Promise<void> {
  console.log(chalk.blue.bold('\n🚀 FlowForge CLI - Deploy Workflows\n'));

  try {
    const config = await loadConfig();

    if (!config.apiKey || !config.apiUrl) {
      console.log(chalk.red('❌ Missing API configuration.'));
      console.log(
        chalk.white('Set FLOWFORGE_API_KEY and FLOWFORGE_API_URL in .env or run "flowforge init"\n')
      );
      process.exit(1);
    }

    const workflowsDir = path.resolve(process.cwd(), 'workflows');

    if (!fs.existsSync(workflowsDir)) {
      console.log(chalk.red('❌ Workflows directory not found.'));
      return;
    }

    let filesToDeploy: string[] = [];

    if (options.file) {
      const filePath = path.resolve(process.cwd(), options.file);
      if (!fs.existsSync(filePath)) {
        console.log(chalk.red(`❌ File not found: ${options.file}`));
        return;
      }
      filesToDeploy = [filePath];
    } else if (options.all) {
      const files = await fs.readdir(workflowsDir);
      filesToDeploy = files
        .filter((f) => f.endsWith('.ts'))
        .map((f) => path.join(workflowsDir, f));
    } else {
      console.log(chalk.yellow('⚠️  Specify --file or --all'));
      console.log(chalk.white('Examples:'));
      console.log(chalk.gray('  flowforge workflow:deploy --file workflows/my-workflow.ts'));
      console.log(chalk.gray('  flowforge workflow:deploy --all\n'));
      return;
    }

    if (filesToDeploy.length === 0) {
      console.log(chalk.yellow('⚠️  No workflows found to deploy'));
      return;
    }

    console.log(chalk.cyan(`📦 Deploying ${filesToDeploy.length} workflow(s)...\n`));

    const results: Array<{ file: string; success: boolean; workflowId?: string; error?: string }> =
      [];

    for (const file of filesToDeploy) {
      const fileName = path.basename(file);
      const spinner = ora(`Deploying ${fileName}...`).start();

      const result = await deployWorkflow(file, config);

      if (result.success) {
        spinner.succeed(chalk.green(`${fileName} deployed (ID: ${result.workflowId})`));
      } else {
        spinner.fail(chalk.red(`${fileName} failed: ${result.error}`));
      }

      results.push({ file: fileName, ...result });
    }

    const successful = results.filter((r) => r.success).length;
    const failed = results.filter((r) => !r.success).length;

    console.log(chalk.cyan('\n📊 Deployment Summary:'));
    console.log(chalk.green(`  ✓ Successful: ${successful}`));
    if (failed > 0) {
      console.log(chalk.red(`  ✗ Failed: ${failed}`));
    }
    console.log();

    if (failed > 0) {
      process.exit(1);
    }
  } catch (error) {
    console.error(chalk.red('❌ Deployment failed:'));
    console.error(chalk.red(error instanceof Error ? error.message : 'Unknown error'));
    process.exit(1);
  }
}
