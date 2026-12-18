import chalk from 'chalk';
import ora from 'ora';
import fs from 'fs-extra';
import path from 'path';
import axios from 'axios';
import dotenv from 'dotenv';

interface TestWorkflowOptions {
  input?: string;
  file?: string;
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

export async function testWorkflowCommand(
  name: string,
  options: TestWorkflowOptions
): Promise<void> {
  console.log(chalk.blue.bold('\n🧪 FlowForge CLI - Test Workflow\n'));

  try {
    const config = await loadConfig();

    if (!config.apiKey || !config.apiUrl) {
      console.log(chalk.red('❌ Missing API configuration.'));
      console.log(
        chalk.white('Set FLOWFORGE_API_KEY and FLOWFORGE_API_URL in .env or run "flowforge init"\n')
      );
      process.exit(1);
    }

    const workflowPath = path.resolve(process.cwd(), 'workflows', `${name}.ts`);

    if (!fs.existsSync(workflowPath)) {
      console.log(chalk.red(`❌ Workflow not found: ${name}`));
      return;
    }

    let inputData: any = {};

    if (options.input) {
      try {
        inputData = JSON.parse(options.input);
      } catch (error) {
        console.log(chalk.red('❌ Invalid JSON input'));
        return;
      }
    } else if (options.file) {
      const inputPath = path.resolve(process.cwd(), options.file);
      if (!fs.existsSync(inputPath)) {
        console.log(chalk.red(`❌ Input file not found: ${options.file}`));
        return;
      }
      inputData = await fs.readJSON(inputPath);
    } else {
      console.log(chalk.cyan('ℹ️  No input provided, using empty input'));
    }

    console.log(chalk.cyan('📋 Test Configuration:'));
    console.log(chalk.gray(`  Workflow: ${name}`));
    console.log(chalk.gray(`  Input: ${JSON.stringify(inputData, null, 2)}\n`));

    const spinner = ora('Running workflow test...').start();

    try {
      const code = await fs.readFile(workflowPath, 'utf-8');

      const response = await axios.post(
        `${config.apiUrl}/api/workflows/test`,
        {
          name,
          code,
          input: inputData,
        },
        {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.apiKey}`,
          },
          timeout: 60000,
        }
      );

      spinner.succeed(chalk.green('Test completed successfully!'));

      console.log(chalk.cyan('\n📊 Test Results:'));
      console.log(chalk.white('  Status:'), chalk.green(response.data.status));
      console.log(chalk.white('  Duration:'), chalk.gray(`${response.data.duration}ms`));

      if (response.data.output) {
        console.log(chalk.white('\n  Output:'));
        console.log(chalk.gray(JSON.stringify(response.data.output, null, 2)));
      }

      if (response.data.logs && response.data.logs.length > 0) {
        console.log(chalk.cyan('\n📝 Execution Logs:'));
        response.data.logs.forEach((log: any) => {
          const icon = log.level === 'ERROR' ? '✗' : log.level === 'WARN' ? '⚠' : '✓';
          const color =
            log.level === 'ERROR' ? chalk.red : log.level === 'WARN' ? chalk.yellow : chalk.gray;
          console.log(color(`  ${icon} [${log.nodeId}] ${log.message}`));
        });
      }

      console.log();
    } catch (error) {
      spinner.fail(chalk.red('Test failed'));

      if (axios.isAxiosError(error)) {
        const errorData = error.response?.data;
        console.log(chalk.red('\n❌ Error:'));
        console.log(chalk.red(`  ${errorData?.message || error.message}`));

        if (errorData?.error) {
          console.log(chalk.red('\n  Details:'));
          console.log(chalk.gray(`  ${errorData.error}`));
        }
      } else {
        console.error(chalk.red(error instanceof Error ? error.message : 'Unknown error'));
      }

      console.log();
      process.exit(1);
    }
  } catch (error) {
    console.error(chalk.red('❌ Test setup failed:'));
    console.error(chalk.red(error instanceof Error ? error.message : 'Unknown error'));
    process.exit(1);
  }
}
