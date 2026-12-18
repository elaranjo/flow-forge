'use client';

import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { WorkflowNode, WorkflowNodeData } from '@/lib/workflow-builder/types';

export const CustomNode = memo(({ data, selected }: NodeProps<WorkflowNode>) => {
  const nodeData = data as WorkflowNodeData;
  return (
    <div
      className={`px-4 py-3 rounded-lg border-2 bg-brand-surface min-w-[180px] ${
        selected
          ? 'border-brand-primary shadow-lg'
          : 'border-brand-border hover:border-brand-primary/50'
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="w-3 h-3 !bg-brand-primary"
      />
      
      <div className="flex items-center gap-2">
        <span className="text-xl">{nodeData.icon}</span>
        <div className="flex-1">
          <div className="text-sm font-medium text-brand-foreground">
            {nodeData.label}
          </div>
          {nodeData.description && (
            <div className="text-xs text-brand-muted mt-1 line-clamp-2">
              {nodeData.description}
            </div>
          )}
        </div>
      </div>
      
      <Handle
        type="source"
        position={Position.Bottom}
        className="w-3 h-3 !bg-brand-primary"
      />
    </div>
  );
});

CustomNode.displayName = 'CustomNode';
