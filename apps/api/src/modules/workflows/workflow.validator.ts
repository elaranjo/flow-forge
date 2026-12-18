import { Injectable } from '@nestjs/common';
import { WorkflowDefinitionSchema, type WorkflowDefinition } from './workflow-dsl.schema';

export interface ValidationError {
  field: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

@Injectable()
export class WorkflowValidator {
  /**
   * Validates a workflow definition against the DSL schema
   */
  validate(definition: unknown): ValidationResult {
    const errors: ValidationError[] = [];

    // 1. Schema validation
    const schemaResult = WorkflowDefinitionSchema.safeParse(definition);
    if (!schemaResult.success) {
      schemaResult.error.issues.forEach((err) => {
        errors.push({
          field: err.path.join('.'),
          message: err.message,
        });
      });
      return { valid: false, errors };
    }

    const workflow = schemaResult.data;

    // 2. Structural validation
    const structuralErrors = this.validateStructure(workflow);
    errors.push(...structuralErrors);

    // 3. Logic validation
    const logicErrors = this.validateLogic(workflow);
    errors.push(...logicErrors);

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Validates the structural integrity of the workflow
   */
  private validateStructure(workflow: WorkflowDefinition): ValidationError[] {
    const errors: ValidationError[] = [];

    // Check for at least one trigger node
    const triggerNodes = workflow.nodes.filter((n) => n.type === 'TRIGGER');
    if (triggerNodes.length === 0) {
      errors.push({
        field: 'nodes',
        message: 'Workflow must have at least one TRIGGER node',
      });
    }

    // Check for duplicate node IDs
    const nodeIds = workflow.nodes.map((n) => n.id);
    const duplicateIds = nodeIds.filter((id, index) => nodeIds.indexOf(id) !== index);
    if (duplicateIds.length > 0) {
      errors.push({
        field: 'nodes',
        message: `Duplicate node IDs found: ${duplicateIds.join(', ')}`,
      });
    }

    // Check for duplicate edge IDs
    const edgeIds = workflow.edges.map((e) => e.id);
    const duplicateEdgeIds = edgeIds.filter((id, index) => edgeIds.indexOf(id) !== index);
    if (duplicateEdgeIds.length > 0) {
      errors.push({
        field: 'edges',
        message: `Duplicate edge IDs found: ${duplicateEdgeIds.join(', ')}`,
      });
    }

    // Validate edge references
    const nodeIdSet = new Set(nodeIds);
    workflow.edges.forEach((edge) => {
      if (!nodeIdSet.has(edge.source)) {
        errors.push({
          field: `edges.${edge.id}`,
          message: `Edge references non-existent source node: ${edge.source}`,
        });
      }
      if (!nodeIdSet.has(edge.target)) {
        errors.push({
          field: `edges.${edge.id}`,
          message: `Edge references non-existent target node: ${edge.target}`,
        });
      }
    });

    return errors;
  }

  /**
   * Validates the logical flow of the workflow
   */
  private validateLogic(workflow: WorkflowDefinition): ValidationError[] {
    const errors: ValidationError[] = [];

    // Build adjacency list
    const adjacencyList = new Map<string, string[]>();
    workflow.nodes.forEach((node) => {
      adjacencyList.set(node.id, []);
    });
    workflow.edges.forEach((edge) => {
      const targets = adjacencyList.get(edge.source) || [];
      targets.push(edge.target);
      adjacencyList.set(edge.source, targets);
    });

    // Check for cycles (workflows should be DAGs)
    const cycleResult = this.detectCycles(adjacencyList);
    if (cycleResult.hasCycle) {
      errors.push({
        field: 'edges',
        message: `Workflow contains a cycle: ${cycleResult.cycle?.join(' -> ')}`,
      });
    }

    // Check for orphaned nodes (nodes with no incoming or outgoing edges)
    const nodesWithIncoming = new Set<string>();
    const nodesWithOutgoing = new Set<string>();

    workflow.edges.forEach((edge) => {
      nodesWithIncoming.add(edge.target);
      nodesWithOutgoing.add(edge.source);
    });

    workflow.nodes.forEach((node) => {
      // Trigger nodes don't need incoming edges
      if (node.type !== 'TRIGGER' && !nodesWithIncoming.has(node.id)) {
        errors.push({
          field: `nodes.${node.id}`,
          message: `Node "${node.name}" has no incoming edges`,
        });
      }
      // All nodes should have outgoing edges (except terminal nodes)
      if (!nodesWithOutgoing.has(node.id)) {
        // This is a warning, not an error - terminal nodes are allowed
        // But we'll flag it for review
      }
    });

    // Validate condition nodes have exactly 2 outgoing edges (true/false)
    workflow.nodes.forEach((node) => {
      if (node.type === 'CONDITION') {
        const outgoingEdges = workflow.edges.filter((e) => e.source === node.id);
        if (outgoingEdges.length !== 2) {
          errors.push({
            field: `nodes.${node.id}`,
            message: `Condition node "${node.name}" must have exactly 2 outgoing edges (true/false paths)`,
          });
        }
      }
    });

    return errors;
  }

  /**
   * Detects cycles in the workflow graph using DFS
   */
  private detectCycles(adjacencyList: Map<string, string[]>): {
    hasCycle: boolean;
    cycle?: string[];
  } {
    const visited = new Set<string>();
    const recursionStack = new Set<string>();
    const path: string[] = [];

    const dfs = (nodeId: string): boolean => {
      visited.add(nodeId);
      recursionStack.add(nodeId);
      path.push(nodeId);

      const neighbors = adjacencyList.get(nodeId) || [];
      for (const neighbor of neighbors) {
        if (!visited.has(neighbor)) {
          if (dfs(neighbor)) {
            return true;
          }
        } else if (recursionStack.has(neighbor)) {
          // Cycle detected
          const cycleStart = path.indexOf(neighbor);
          path.splice(0, cycleStart);
          return true;
        }
      }

      recursionStack.delete(nodeId);
      path.pop();
      return false;
    };

    for (const nodeId of adjacencyList.keys()) {
      if (!visited.has(nodeId)) {
        if (dfs(nodeId)) {
          return { hasCycle: true, cycle: [...path] };
        }
      }
    }

    return { hasCycle: false };
  }
}
