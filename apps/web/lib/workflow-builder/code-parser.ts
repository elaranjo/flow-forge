import type { WorkflowNode, WorkflowEdge, WorkflowNodeType } from './types';

interface ParseResult {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  errors: string[];
}

export class CodeParser {
  private errors: string[] = [];
  private nodeCounter = 0;

  parse(code: string): ParseResult {
    this.errors = [];
    this.nodeCounter = 0;

    try {
      const nodes = this.extractNodes(code);
      const edges = this.generateEdges(nodes);

      return {
        nodes,
        edges,
        errors: this.errors,
      };
    } catch (error) {
      this.errors.push(`Parse error: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return {
        nodes: [],
        edges: [],
        errors: this.errors,
      };
    }
  }

  private extractNodes(code: string): WorkflowNode[] {
    const nodes: WorkflowNode[] = [];
    const lines = code.split('\n');

    let yPosition = 100;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();

      if (line.includes('createLead')) {
        nodes.push(this.createNode('createLead', 'Create Lead', yPosition));
        yPosition += 120;
      } else if (line.includes('updateLead')) {
        nodes.push(this.createNode('updateLead', 'Update Lead', yPosition));
        yPosition += 120;
      } else if (line.includes('createDeal')) {
        nodes.push(this.createNode('createDeal', 'Create Deal', yPosition));
        yPosition += 120;
      } else if (line.includes('updateDeal')) {
        nodes.push(this.createNode('updateDeal', 'Update Deal', yPosition));
        yPosition += 120;
      } else if (line.includes('createTask')) {
        nodes.push(this.createNode('createTask', 'Create Task', yPosition));
        yPosition += 120;
      } else if (line.includes('sendEmail')) {
        nodes.push(this.createNode('sendEmail', 'Send Email', yPosition));
        yPosition += 120;
      } else if (line.includes('sendNotification')) {
        nodes.push(this.createNode('sendNotification', 'Send Notification', yPosition));
        yPosition += 120;
      } else if (line.includes('if (') || line.includes('if(')) {
        nodes.push(this.createNode('ifElse', 'If/Else', yPosition));
        yPosition += 120;
      } else if (line.includes('switch (') || line.includes('switch(')) {
        nodes.push(this.createNode('switch', 'Switch', yPosition));
        yPosition += 120;
      } else if (line.includes('for (') || line.includes('for(')) {
        nodes.push(this.createNode('loop', 'Loop', yPosition));
        yPosition += 120;
      } else if (line.includes('waitFor')) {
        nodes.push(this.createNode('delay', 'Delay', yPosition));
        yPosition += 120;
      } else if (line.includes('waitForEvent')) {
        nodes.push(this.createNode('waitForEvent', 'Wait for Event', yPosition));
        yPosition += 120;
      } else if (line.includes('webhook')) {
        nodes.push(this.createNode('webhook', 'Webhook', yPosition));
        yPosition += 120;
      } else if (line.includes('sendSlackMessage')) {
        nodes.push(this.createNode('slack', 'Slack Message', yPosition));
        yPosition += 120;
      }
    }

    return nodes;
  }

  private createNode(type: WorkflowNodeType, label: string, yPosition: number): WorkflowNode {
    const id = `${type}-${this.nodeCounter++}`;
    
    const iconMap: Record<string, string> = {
      createLead: '➕',
      updateLead: '✏️',
      createDeal: '💰',
      updateDeal: '📝',
      createTask: '✅',
      sendEmail: '📧',
      sendNotification: '🔔',
      ifElse: '❓',
      switch: '🔀',
      loop: '🔁',
      delay: '⏰',
      waitForEvent: '⏳',
      webhook: '🌐',
      slack: '💬',
    };

    return {
      id,
      type,
      position: { x: 250, y: yPosition },
      data: {
        label,
        type,
        icon: iconMap[type] || '📦',
        description: `Auto-generated from code`,
        config: {},
      },
    };
  }

  private generateEdges(nodes: WorkflowNode[]): WorkflowEdge[] {
    const edges: WorkflowEdge[] = [];

    for (let i = 0; i < nodes.length - 1; i++) {
      edges.push({
        id: `e${nodes[i].id}-${nodes[i + 1].id}`,
        source: nodes[i].id,
        target: nodes[i + 1].id,
        type: 'smoothstep',
      });
    }

    return edges;
  }
}

export const codeParser = new CodeParser();
