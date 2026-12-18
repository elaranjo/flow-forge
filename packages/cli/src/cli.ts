#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { initCommand } from './commands/init';
import { createWorkflowCommand } from './commands/workflow-create';
import { deployWorkflowCommand } from './commands/workflow-deploy';
import { testWorkflowCommand } from './commands/workflow-test';

const program = new Command();

program
  .name('flowforge')
  .description('FlowForge CLI - Workflow automation made simple')
  .version('0.1.0');

program
  .command('init')
  .description('Initialize a new FlowForge project')
  .option('-d, --dir <directory>', 'Project directory', '.')
  .action(initCommand);

program
  .command('workflow:create')
  .description('Create a new workflow')
  .argument('<name>', 'Workflow name')
  .option('-t, --template <template>', 'Template to use', 'basic')
  .action(createWorkflowCommand);

program
  .command('workflow:deploy')
  .description('Deploy workflows to FlowForge')
  .option('-f, --file <file>', 'Workflow file to deploy')
  .option('-a, --all', 'Deploy all workflows')
  .action(deployWorkflowCommand);

program
  .command('workflow:test')
  .description('Test a workflow locally')
  .argument('<name>', 'Workflow name')
  .option('-i, --input <json>', 'Input data as JSON')
  .option('-f, --file <file>', 'Input data from file')
  .action(testWorkflowCommand);

program.parse();
