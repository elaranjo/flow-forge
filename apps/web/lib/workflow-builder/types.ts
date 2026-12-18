import type { Node, Edge } from '@xyflow/react';

export type WorkflowNodeType =
  // CRM Actions
  | 'createLead'
  | 'updateLead'
  | 'createDeal'
  | 'updateDeal'
  | 'createTask'
  | 'sendEmail'
  | 'sendNotification'
  // Logic
  | 'ifElse'
  | 'switch'
  | 'loop'
  // Wait
  | 'delay'
  | 'waitForEvent'
  // Integrations
  | 'webhook'
  | 'slack'
  | 'whatsappMessage'
  | 'telegramMessage'
  | 'googleCalendar'
  | 'platformEmail'
  | 'instagramMessage'
  // AI
  | 'aiDecision'
  | 'aiWriter'
  | 'aiDataExtractor'
  | 'knowledgeBase'
  // Special
  | 'trigger'
  | 'end';

export interface WorkflowNodeData extends Record<string, unknown> {
  label: string;
  type: WorkflowNodeType;
  config?: Record<string, any>;
  description?: string;
  icon?: string;
}

export type WorkflowNode = Node<WorkflowNodeData>;
export type WorkflowEdge = Edge;

export interface WorkflowCanvas {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export interface NodeCategory {
  id: string;
  label: string;
  icon: string;
  nodes: NodeDefinition[];
}

export interface NodeDefinition {
  type: WorkflowNodeType;
  label: string;
  description: string;
  icon: string;
  category: string;
  defaultConfig?: Record<string, any>;
  configSchema?: ConfigField[];
}

export interface ConfigField {
  name: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'textarea' | 'boolean' | 'json' | 'dynamic-select';
  required?: boolean;
  placeholder?: string;
  options?: Array<{ label: string; value: string }>;
  defaultValue?: any;
  dataSource?: string;
  labelField?: string;
  valueField?: string;
  emptyMessage?: string;
}

export interface WorkflowBuilderState {
  canvas: WorkflowCanvas;
  selectedNode: WorkflowNode | null;
  selectedEdge: WorkflowEdge | null;
  mode: 'visual' | 'code';
  isDirty: boolean;
}
