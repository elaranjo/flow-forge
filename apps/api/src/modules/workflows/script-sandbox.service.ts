import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import * as vm from 'vm';

export interface ScriptExecutionOptions {
  timeoutMs?: number;
  maxLogs?: number;
}

export interface ScriptExecutionResult {
  success: boolean;
  result?: any;
  logs: string[];
  error?: string;
  executionTimeMs: number;
}

const FORBIDDEN_PATTERNS = [
  /\bprocess\b/,
  /\brequire\b/,
  /\bimport\b/,
  /\bglobal\b/,
  /\bglobalThis\b/,
  /\b__dirname\b/,
  /\b__filename\b/,
  /\bchild_process\b/,
  /\bfs\b/,
  /\bnet\b/,
  /\bhttp\b/,
  /\bhttps\b/,
  /\bconstructor\s*\.\s*constructor\b/,
  /\beval\s*\(/,
  /\bFunction\s*\(/,
];

@Injectable()
export class ScriptSandboxService {
  private readonly logger = new Logger(ScriptSandboxService.name);
  private readonly defaultTimeoutMs = 1500;
  private readonly maxLogsCount = 50;

  /**
   * Validates script code for potentially dangerous tokens
   */
  private validateScriptSecurity(code: string): void {
    for (const pattern of FORBIDDEN_PATTERNS) {
      if (pattern.test(code)) {
        throw new BadRequestException(
          `Security violation: Script contains forbidden keyword or pattern '${pattern.source}'`,
        );
      }
    }
  }

  /**
   * Executes user code in a secure sandboxed VM context
   */
  async runScript(
    code: string,
    inputs: Record<string, any> = {},
    variables: Record<string, any> = {},
    options: ScriptExecutionOptions = {},
  ): Promise<ScriptExecutionResult> {
    const startTime = Date.now();
    const timeout = options.timeoutMs || this.defaultTimeoutMs;
    const logs: string[] = [];

    this.validateScriptSecurity(code);

    // Deep clone inputs and variables to prevent prototype pollution and host object mutation
    const safeInputs = JSON.parse(JSON.stringify(inputs || {}));
    const safeVariables = JSON.parse(JSON.stringify(variables || {}));

    const sandbox = {
      input: Object.freeze(safeInputs),
      variables: safeVariables,
      output: {},
      console: {
        log: (...args: any[]) => {
          if (logs.length < (options.maxLogs || this.maxLogsCount)) {
            logs.push(args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' '));
          }
        },
        warn: (...args: any[]) => {
          if (logs.length < (options.maxLogs || this.maxLogsCount)) {
            logs.push(`[WARN] ${args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ')}`);
          }
        },
        error: (...args: any[]) => {
          if (logs.length < (options.maxLogs || this.maxLogsCount)) {
            logs.push(`[ERROR] ${args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ')}`);
          }
        },
      },
      Math,
      Date,
      JSON,
      String,
      Number,
      Boolean,
      Array,
      Object,
      parseInt,
      parseFloat,
      encodeURIComponent,
      decodeURIComponent,
      isNaN,
      isFinite,
    };

    const context = vm.createContext(sandbox);

    try {
      // Wrap in an IIFE returning output or final expression
      const wrappedCode = `
        "use strict";
        (function() {
          ${code}
          return typeof output !== "undefined" && Object.keys(output).length > 0 ? output : variables;
        })();
      `;

      const script = new vm.Script(wrappedCode);
      const executionResult = script.runInContext(context, {
        timeout,
        displayErrors: true,
      });

      const duration = Date.now() - startTime;
      return {
        success: true,
        result: executionResult,
        logs,
        executionTimeMs: duration,
      };
    } catch (error: any) {
      const duration = Date.now() - startTime;
      const errorMessage =
        error.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT'
          ? `Script execution timed out after ${timeout}ms`
          : error.message || 'Script execution error';

      this.logger.warn(`Script execution failed: ${errorMessage}`);

      return {
        success: false,
        error: errorMessage,
        logs,
        executionTimeMs: duration,
      };
    }
  }
}
