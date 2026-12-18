'use client';

import { useState } from 'react';
import { Plus, Trash2, Edit } from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
} from '@flowforge/ui';
import { useI18n } from '@/providers/i18n-provider';
import { WorkflowEditor } from './workflow-editor';
import { NodeEditorModal } from './node-editor-modal-simple';

type NodeType = 'TRIGGER' | 'ACTION' | 'CONDITION' | 'DELAY' | 'WEBHOOK' | 'EMAIL' | 'NOTIFICATION';

interface WorkflowFormProps {
  initialName?: string;
  initialDescription?: string;
  initialNodes?: any[];
  initialEdges?: any[];
  initialVariables?: Record<string, any>;
  onSubmit: (data: {
    name: string;
    description: string;
    nodes: any[];
    edges: any[];
    variables: Record<string, any>;
  }) => void;
  submitLabel: string;
  isSubmitting?: boolean;
}

export function WorkflowForm({
  initialName = '',
  initialDescription = '',
  initialNodes = [],
  initialEdges = [],
  initialVariables = {},
  onSubmit,
  submitLabel,
  isSubmitting = false,
}: WorkflowFormProps) {
  const { t } = useI18n();

  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [nodes, setNodes] = useState<any[]>(initialNodes);
  const [edges, setEdges] = useState<any[]>(initialEdges);
  const [workflowVariables, setWorkflowVariables] = useState<Record<string, any>>(initialVariables);
  const [editingNode, setEditingNode] = useState<any>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const getNodeTypeLabel = (type: string) => {
    const key = `workflows.form.nodeTypes.${type}`;
    const label = t(key);
    return label === key ? type : label;
  };

  const getDefaultConfig = (type: NodeType) => {
    switch (type) {
      case 'TRIGGER':
        return { triggerType: 'MANUAL' };
      case 'ACTION':
        return { actionType: 'CREATE_TASK', fields: {} };
      case 'CONDITION':
        return { conditions: [], logic: 'AND' };
      case 'DELAY':
        return { delayType: 'FIXED', duration: 1000, unit: 'SECONDS' };
      case 'WEBHOOK':
        return { url: '', method: 'POST' };
      case 'EMAIL':
        return { to: '', subject: '', body: '' };
      case 'NOTIFICATION':
        return { notificationType: 'IN_APP', recipientType: 'USER', message: '' };
      default:
        return {};
    }
  };

  const handleAddNode = (type: NodeType) => {
    const label = getNodeTypeLabel(type);
    const newNode = {
      id: `${type.toLowerCase()}-${Date.now()}`,
      type,
      name: t('workflows.form.defaultNodeName', { type: label }),
      description: '',
      position: { x: 100 + nodes.length * 50, y: 100 + nodes.length * 50 },
      config: getDefaultConfig(type),
    };
    setNodes((prev) => [...prev, newNode]);
  };

  const handleRemoveNode = (nodeId: string) => {
    setNodes((prev) => prev.filter((n) => n.id !== nodeId));
    setEdges((prev) => prev.filter((e) => e.source !== nodeId && e.target !== nodeId));
  };

  const handleEditNode = (node: any) => {
    const reactFlowNode = {
      id: node.id,
      type: node.type,
      position: node.position,
      data: {
        label: node.name,
        type: node.type,
        description: node.description,
        config: node.config,
      },
    };
    setEditingNode(reactFlowNode);
    setIsModalOpen(true);
  };

  const handleNodeSave = (nodeId: string, updates: any) => {
    setNodes((prev) =>
      prev.map((node) => {
        if (node.id === nodeId) {
          return {
            ...node,
            name: updates.label || node.name,
            description: updates.description || node.description,
            config: updates.config || node.config,
          };
        }
        return node;
      })
    );
    setIsModalOpen(false);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onSubmit({
      name,
      description,
      nodes,
      edges,
      variables: workflowVariables,
    });
  };

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-6">
        <Card className="border-brand-border">
          <CardHeader>
            <CardTitle>{t('workflows.form.basicInfoTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="name">
                {t('workflows.form.fields.name')} *
              </Label>
              <Input
                id="name"
                value={name}
                onChange={(e: any) => setName(e.target.value)}
                placeholder={t('workflows.form.placeholders.name')}
                required
              />
            </div>
            <div>
              <Label htmlFor="description">{t('workflows.form.fields.description')}</Label>
              <Input
                id="description"
                value={description}
                onChange={(e: any) => setDescription(e.target.value)}
                placeholder={t('workflows.form.placeholders.description')}
              />
            </div>
          </CardContent>
        </Card>

        {/* Visual Editor */}
        <Card className="border-brand-border">
          <CardHeader>
            <CardTitle>{t('workflows.form.visualEditorTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            <WorkflowEditor
              initialNodes={nodes}
              initialEdges={edges}
              onNodesChange={setNodes}
              onEdgesChange={setEdges}
              initialVariables={workflowVariables}
              onVariablesChange={setWorkflowVariables}
            />
          </CardContent>
        </Card>

        <Card className="border-brand-border">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t('workflows.form.nodesTitle')} ({nodes.length})</CardTitle>
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => handleAddNode('ACTION')}>
                  <Plus className="h-4 w-4 mr-1" />
                  {t('workflows.form.nodesAdd.action')}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => handleAddNode('CONDITION')}>
                  <Plus className="h-4 w-4 mr-1" />
                  {t('workflows.form.nodesAdd.condition')}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => handleAddNode('DELAY')}>
                  <Plus className="h-4 w-4 mr-1" />
                  {t('workflows.form.nodesAdd.delay')}
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {nodes.length === 0 ? (
              <div className="text-center py-8 text-brand-muted">{t('workflows.form.nodesEmpty')}</div>
            ) : (
              <div className="space-y-3">
                {nodes.map((node, index) => (
                  <div
                    key={node.id}
                    className="border border-brand-border rounded-lg p-4 flex items-center justify-between"
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-brand-muted">{index + 1}</span>
                        <h4 className="font-medium text-brand-foreground">{node.name}</h4>
                        <span className="text-xs px-2 py-1 rounded bg-brand-surface-muted text-brand-muted">
                          {getNodeTypeLabel(node.type)}
                        </span>
                      </div>
                      <p className="text-sm text-brand-muted mt-1">
                        {t('workflows.view.info.id')} {node.id}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleEditNode(node)}
                        className="gap-1"
                      >
                        <Edit className="h-4 w-4" />
                        {t('common.actions.edit')}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRemoveNode(node.id)}
                        disabled={node.type === 'TRIGGER' && nodes.length === 1}
                      >
                        <Trash2 className="h-4 w-4 text-brand-danger" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-brand-border">
          <CardHeader>
            <CardTitle>{t('workflows.form.edgesTitle')} ({edges.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {edges.length === 0 ? (
              <div className="text-center py-8 text-brand-muted">{t('workflows.form.edgesEmpty')}</div>
            ) : (
              <div className="space-y-2">
                {edges.map((edge) => {
                  const sourceNode = nodes.find((n) => n.id === edge.source);
                  const targetNode = nodes.find((n) => n.id === edge.target);
                  return (
                    <div
                      key={edge.id}
                      className="border border-brand-border rounded-lg p-3 flex items-center justify-between"
                    >
                      <div className="text-sm">
                        <span className="text-brand-foreground">{sourceNode?.name}</span>
                        <span className="text-brand-muted mx-2">→</span>
                        <span className="text-brand-foreground">{targetNode?.name}</span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setEdges((prev) => prev.filter((e) => e.id !== edge.id))}
                      >
                        <Trash2 className="h-4 w-4 text-brand-danger" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" disabled={isSubmitting}>
            {submitLabel}
          </Button>
        </div>
      </form>

      <NodeEditorModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        node={editingNode}
        onSave={handleNodeSave}
        availableVariables={workflowVariables}
      />
    </>
  );
}
