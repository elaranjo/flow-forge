/**
 * Plugin System Types
 * Defines the contract for creating custom workflow plugins
 */

export interface PluginMetadata {
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  category: PluginCategory;
  icon?: string;
  tags?: string[];
}

export enum PluginCategory {
  INTEGRATION = 'INTEGRATION',
  TRANSFORMATION = 'TRANSFORMATION',
  NOTIFICATION = 'NOTIFICATION',
  AI = 'AI',
  DATABASE = 'DATABASE',
  UTILITY = 'UTILITY',
}

export interface PluginConfig {
  schema: Record<string, PluginConfigField>;
  required?: string[];
}

export interface PluginConfigField {
  type: 'string' | 'number' | 'boolean' | 'select' | 'multiselect' | 'json';
  label: string;
  description?: string;
  default?: any;
  options?: Array<{ label: string; value: string }>;
  validation?: {
    min?: number;
    max?: number;
    pattern?: string;
    custom?: (value: any) => boolean | string;
  };
}

export interface PluginExecutionContext {
  nodeId: string;
  executionId: string;
  workflowId: string;
  tenantId: string;
  userId?: string;
  input: Record<string, any>;
  variables: Record<string, any>;
  config: Record<string, any>;
}

export interface PluginExecutionResult {
  success: boolean;
  output?: any;
  error?: string;
  logs?: string[];
}

export interface Plugin {
  metadata: PluginMetadata;
  config: PluginConfig;
  execute: (context: PluginExecutionContext) => Promise<PluginExecutionResult>;
  validate?: (config: Record<string, any>) => boolean | string;
  onInstall?: () => Promise<void>;
  onUninstall?: () => Promise<void>;
}

export interface InstalledPlugin {
  id: string;
  pluginId: string;
  tenantId: string;
  config: Record<string, any>;
  enabled: boolean;
  installedAt: Date;
  updatedAt: Date;
}
