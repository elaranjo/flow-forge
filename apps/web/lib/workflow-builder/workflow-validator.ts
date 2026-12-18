import type { WorkflowNode, WorkflowEdge } from './types';
import { getNodeDefinition } from './node-definitions';

export interface ValidationError {
  type: 'error' | 'warning';
  nodeId?: string;
  message: string;
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
}

export class WorkflowValidator {
  validate(nodes: WorkflowNode[], edges: WorkflowEdge[]): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationError[] = [];

    // 1. Verificar se há pelo menos um node
    if (nodes.length === 0) {
      errors.push({
        type: 'error',
        message: 'Workflow must have at least one node',
      });
      return { isValid: false, errors, warnings };
    }

    // 2. Verificar nodes desconectados
    const connectedNodeIds = new Set<string>();
    edges.forEach((edge) => {
      if (edge.source) connectedNodeIds.add(edge.source);
      if (edge.target) connectedNodeIds.add(edge.target);
    });

    nodes.forEach((node) => {
      if (!node || !node.data) return;
      
      if (!connectedNodeIds.has(node.id) && nodes.length > 1) {
        warnings.push({
          type: 'warning',
          nodeId: node.id,
          message: `Node "${node.data.label || node.id}" is not connected`,
        });
      }
    });

    // 3. Verificar configurações obrigatórias
    nodes.forEach((node) => {
      if (!node || !node.data || !node.data.type) return;
      
      const definition = getNodeDefinition(node.data.type);
      if (!definition) {
        // Tipos UPPERCASE legados do backend são válidos mas não têm definição na paleta
        const knownBackendTypes = [
          'TRIGGER', 'ACTION', 'CONDITION', 'DELAY', 'WEBHOOK', 'EMAIL',
          'NOTIFICATION', 'END', 'ERROR_END', 'TERMINATE_END',
        ];
        if (knownBackendTypes.includes(node.data.type)) {
          warnings.push({
            type: 'warning',
            nodeId: node.id,
            message: `Node "${node.data.label || node.id}" uses legacy type "${node.data.type}"`,
          });
        } else {
          errors.push({
            type: 'error',
            nodeId: node.id,
            message: `Unknown node type: ${node.data.type}`,
          });
        }
        return;
      }

      // Verificar campos obrigatórios
      definition.configSchema?.forEach((field) => {
        if (field.required) {
          const value = node.data.config?.[field.name];
          if (value === undefined || value === null || value === '') {
            errors.push({
              type: 'error',
              nodeId: node.id,
              message: `Node "${node.data.label}": Required field "${field.label}" is missing`,
            });
          }
        }
      });
    });

    // 4. Verificar ciclos (circular dependencies)
    const hasCycle = this.detectCycle(nodes, edges);
    if (hasCycle) {
      errors.push({
        type: 'error',
        message: 'Workflow contains circular dependencies',
      });
    }

    // 5. Verificar edges inválidos
    edges.forEach((edge) => {
      const sourceExists = nodes.some((n) => n.id === edge.source);
      const targetExists = nodes.some((n) => n.id === edge.target);

      if (!sourceExists) {
        errors.push({
          type: 'error',
          message: `Edge references non-existent source node: ${edge.source}`,
        });
      }

      if (!targetExists) {
        errors.push({
          type: 'error',
          message: `Edge references non-existent target node: ${edge.target}`,
        });
      }
    });

    // 6. Verificar múltiplas conexões de saída (para nodes que não suportam)
    const outgoingEdges = new Map<string, number>();
    edges.forEach((edge) => {
      if (edge.source) {
        outgoingEdges.set(edge.source, (outgoingEdges.get(edge.source) || 0) + 1);
      }
    });

    nodes.forEach((node) => {
      if (!node || !node.data || !node.data.type) return;
      
      const count = outgoingEdges.get(node.id) || 0;
      // Nodes de lógica (if/else, switch) podem ter múltiplas saídas
      const allowsMultipleOutputs = ['ifElse', 'switch', 'CONDITION', 'EXCLUSIVE_GATEWAY'].includes(node.data.type);
      
      if (count > 1 && !allowsMultipleOutputs) {
        warnings.push({
          type: 'warning',
          nodeId: node.id,
          message: `Node "${node.data.label || node.id}" has multiple outgoing connections`,
        });
      }
    });

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  }

  private detectCycle(nodes: WorkflowNode[], edges: WorkflowEdge[]): boolean {
    const adjacencyList = new Map<string, string[]>();
    const visited = new Set<string>();
    const recursionStack = new Set<string>();

    // Build adjacency list
    nodes.forEach((node) => {
      adjacencyList.set(node.id, []);
    });

    edges.forEach((edge) => {
      if (edge.source && edge.target) {
        adjacencyList.get(edge.source)?.push(edge.target);
      }
    });

    // DFS to detect cycle
    const hasCycleDFS = (nodeId: string): boolean => {
      visited.add(nodeId);
      recursionStack.add(nodeId);

      const neighbors = adjacencyList.get(nodeId) || [];
      for (const neighbor of neighbors) {
        if (!visited.has(neighbor)) {
          if (hasCycleDFS(neighbor)) {
            return true;
          }
        } else if (recursionStack.has(neighbor)) {
          return true;
        }
      }

      recursionStack.delete(nodeId);
      return false;
    };

    // Check all nodes
    for (const node of nodes) {
      if (!visited.has(node.id)) {
        if (hasCycleDFS(node.id)) {
          return true;
        }
      }
    }

    return false;
  }

  validateBeforeSave(nodes: WorkflowNode[], edges: WorkflowEdge[]): ValidationResult {
    const result = this.validate(nodes, edges);

    // Adicionar validações extras para save
    if (nodes.length === 0) {
      result.errors.push({
        type: 'error',
        message: 'Cannot save empty workflow',
      });
    }

    return result;
  }
}

export const workflowValidator = new WorkflowValidator();
