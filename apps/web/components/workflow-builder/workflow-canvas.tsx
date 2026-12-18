'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  type Connection,
  type Edge,
  Panel,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import type { WorkflowNode, WorkflowEdge } from '@/lib/workflow-builder/types';
import { CustomNode } from './custom-node';
import { NodePalette } from './node-palette';
import { NodeConfigPanel } from './node-config-panel';

const nodeTypes = {
  // Backend types (UPPERCASE - como vêm do banco via workflow-dsl.schema.ts)
  TRIGGER: CustomNode,
  ACTION: CustomNode,
  CONDITION: CustomNode,
  DELAY: CustomNode,
  WEBHOOK: CustomNode,
  EMAIL: CustomNode,
  NOTIFICATION: CustomNode,
  END: CustomNode,
  ERROR_END: CustomNode,
  TERMINATE_END: CustomNode,
  USER_TASK: CustomNode,
  SCRIPT_TASK: CustomNode,
  BUSINESS_RULE_TASK: CustomNode,
  MANUAL_TASK: CustomNode,
  RECEIVE_TASK: CustomNode,
  EXCLUSIVE_GATEWAY: CustomNode,
  PARALLEL_GATEWAY: CustomNode,
  INCLUSIVE_GATEWAY: CustomNode,
  EVENT_BASED_GATEWAY: CustomNode,
  TIMER_INTERMEDIATE: CustomNode,
  MESSAGE_INTERMEDIATE: CustomNode,
  ERROR_INTERMEDIATE: CustomNode,
  SUB_PROCESS: CustomNode,
  DATA_OBJECT: CustomNode,
  DATA_STORE: CustomNode,
  ANNOTATION: CustomNode,
  PLUGIN: CustomNode,
  // Frontend types (camelCase - para nós criados no canvas via paleta)
  createLead: CustomNode,
  updateLead: CustomNode,
  createDeal: CustomNode,
  updateDeal: CustomNode,
  createTask: CustomNode,
  sendEmail: CustomNode,
  sendNotification: CustomNode,
  ifElse: CustomNode,
  switch: CustomNode,
  loop: CustomNode,
  delay: CustomNode,
  waitForEvent: CustomNode,
  webhook: CustomNode,
  slack: CustomNode,
  trigger: CustomNode,
  end: CustomNode,
  aiDecision: CustomNode,
  aiWriter: CustomNode,
  aiDataExtractor: CustomNode,
  knowledgeBase: CustomNode,
  // Platform integrations
  whatsappMessage: CustomNode,
  telegramMessage: CustomNode,
  googleCalendar: CustomNode,
  platformEmail: CustomNode,
  instagramMessage: CustomNode,
};

interface WorkflowCanvasProps {
  initialNodes?: WorkflowNode[];
  initialEdges?: WorkflowEdge[];
  onNodesChange?: (nodes: WorkflowNode[]) => void;
  onEdgesChange?: (edges: WorkflowEdge[]) => void;
}

export function WorkflowCanvas({
  initialNodes = [],
  initialEdges = [],
  onNodesChange,
  onEdgesChange,
}: WorkflowCanvasProps) {
  const [nodes, setNodes, onNodesChangeInternal] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChangeInternal] = useEdgesState(initialEdges);
  const [selectedNode, setSelectedNode] = useState<WorkflowNode | null>(null);

  // Sincronizar state interno quando props mudam (ex: Sync Code to Visual)
  useEffect(() => {
    if (initialNodes.length > 0) {
      setNodes(initialNodes);
    }
  }, [initialNodes, setNodes]);

  useEffect(() => {
    if (initialEdges.length > 0) {
      setEdges(initialEdges);
    }
  }, [initialEdges, setEdges]);

  const onConnect = useCallback(
    (connection: Connection) => {
      const newEdge = {
        ...connection,
        id: `e${connection.source}-${connection.target}`,
        type: 'smoothstep',
      } as Edge;
      
      setEdges((eds) => addEdge(newEdge, eds));
      
      if (onEdgesChange) {
        onEdgesChange([...edges, newEdge]);
      }
    },
    [edges, setEdges, onEdgesChange]
  );

  const onNodeClick = useCallback((_event: React.MouseEvent, node: WorkflowNode) => {
    setSelectedNode(node);
  }, []);

  const onPaneClick = useCallback(() => {
    setSelectedNode(null);
  }, []);

  const handleAddNode = useCallback(
    (nodeType: string, nodeDefinition: any) => {
      const newNode: WorkflowNode = {
        id: `${nodeType}-${Date.now()}`,
        type: nodeType,
        position: { x: 250, y: 100 + nodes.length * 100 },
        data: {
          label: nodeDefinition.label,
          type: nodeType as any,
          icon: nodeDefinition.icon,
          description: nodeDefinition.description,
          config: {},
        },
      };

      setNodes((nds) => [...nds, newNode]);

      if (onNodesChange) {
        onNodesChange([...nodes, newNode]);
      }
    },
    [nodes, setNodes, onNodesChange]
  );

  const handleUpdateNodeConfig = useCallback(
    (nodeId: string, config: Record<string, any>) => {
      setNodes((nds) =>
        nds.map((node) =>
          node.id === nodeId
            ? { ...node, data: { ...node.data, config } }
            : node
        )
      );

      if (onNodesChange) {
        const updatedNodes = nodes.map((node) =>
          node.id === nodeId
            ? { ...node, data: { ...node.data, config } }
            : node
        );
        onNodesChange(updatedNodes);
      }
    },
    [nodes, setNodes, onNodesChange]
  );

  const handleNodesChange = useCallback(
    (changes: any) => {
      onNodesChangeInternal(changes);
      if (onNodesChange) {
        onNodesChange(nodes);
      }
    },
    [nodes, onNodesChangeInternal, onNodesChange]
  );

  const handleEdgesChange = useCallback(
    (changes: any) => {
      onEdgesChangeInternal(changes);
      if (onEdgesChange) {
        onEdgesChange(edges);
      }
    },
    [edges, onEdgesChangeInternal, onEdgesChange]
  );

  return (
    <div className="h-full w-full flex">
      <NodePalette onAddNode={handleAddNode} />
      
      <div className="flex-1 relative">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={handleNodesChange}
          onEdgesChange={handleEdgesChange}
          onConnect={onConnect}
          onNodeClick={onNodeClick}
          onPaneClick={onPaneClick}
          nodeTypes={nodeTypes as any}
          fitView
          className="bg-brand-surface"
        >
          <Background />
          <Controls />
          <MiniMap
            nodeColor={(node) => {
              const t = node.type?.toLowerCase();
              if (t === 'trigger') return '#10b981';
              if (t === 'end' || t === 'error_end' || t === 'terminate_end') return '#ef4444';
              return '#6366f1';
            }}
          />
          
          <Panel position="top-right" className="bg-brand-surface-muted border border-brand-border rounded-lg p-2">
            <div className="text-xs text-brand-muted">
              {nodes.length} nodes • {edges.length} connections
            </div>
          </Panel>
        </ReactFlow>
      </div>

      <NodeConfigPanel
        key={selectedNode?.id}
        node={selectedNode}
        onClose={() => setSelectedNode(null)}
        onUpdate={handleUpdateNodeConfig}
      />
    </div>
  );
}
