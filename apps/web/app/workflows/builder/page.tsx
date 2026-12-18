'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Code, Eye, AlertCircle, CheckCircle, Save } from 'lucide-react';
import { Button } from '@flowforge/ui';

import { ProtectedRoute } from '@/components/auth/protected-route';
import { WorkflowCanvas } from '@/components/workflow-builder/workflow-canvas';
import { CodeEditor } from '@/components/workflow-builder/code-editor';
import { codeGenerator } from '@/lib/workflow-builder/code-generator';
import { codeParser } from '@/lib/workflow-builder/code-parser';
import { workflowValidator } from '@/lib/workflow-builder/workflow-validator';
import { getNodeDefinition } from '@/lib/workflow-builder/node-definitions';
import { serializeToDsl } from '@/lib/workflow-builder/dsl-serializer';
import { trpc } from '@/lib/trpc';
import type { WorkflowNode, WorkflowEdge } from '@/lib/workflow-builder/types';
import type { ValidationError } from '@/lib/workflow-builder/workflow-validator';

export default function WorkflowBuilderPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const workflowId = searchParams.get('id');
  
  const [mode, setMode] = useState<'visual' | 'code'>('visual');
  const [nodes, setNodes] = useState<WorkflowNode[]>([]);
  const [edges, setEdges] = useState<WorkflowEdge[]>([]);
  const [generatedCode, setGeneratedCode] = useState<string>('');
  const [syncStatus, setSyncStatus] = useState<'synced' | 'pending' | 'error'>('synced');
  const [errors, setErrors] = useState<string[]>([]);
  const [validationErrors, setValidationErrors] = useState<ValidationError[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  // true para workflows novos (sem ID), false para existentes (aguardando dados)
  const [isInitialized, setIsInitialized] = useState(!workflowId);

  const createWorkflowMutation = trpc.workflows.create.useMutation({
    onSuccess: (data) => {
      setSaveMessage('Workflow saved successfully');
      setSyncStatus('synced');
      if (workflowId !== data.id) {
        router.replace(`/workflows/builder?id=${data.id}`);
      }
    },
    onError: (error) => {
      setSaveMessage(`Save failed: ${error.message}`);
      setSyncStatus('error');
    },
  });

  const updateWorkflowMutation = trpc.workflows.update.useMutation({
    onSuccess: () => {
      setSaveMessage('Workflow saved successfully');
      setSyncStatus('synced');
    },
    onError: (error) => {
      setSaveMessage(`Save failed: ${error.message}`);
      setSyncStatus('error');
    },
  });

  // Buscar workflow existente se ID for fornecido
  const { data: workflow, isLoading: isQueryLoading } = trpc.workflows.get.useQuery(
    { id: workflowId! },
    { enabled: !!workflowId }
  );

  // Carregar e transformar dados do workflow quando disponível
  useEffect(() => {
    if (workflow && !isInitialized) {
      try {
        const definition = workflow.definition as any;
        if (definition?.nodes && definition?.edges) {
          // Transformar nós do backend (DSL) para formato ReactFlow
          const mappedNodes = definition.nodes.map((node: any) => {
            const nodeDef = getNodeDefinition(node.type);
            return {
              id: node.id,
              type: node.type,
              position: node.position || { x: 0, y: 0 },
              data: {
                label: node.name || node.data?.label || nodeDef?.label || node.type,
                type: node.type,
                description: node.description || node.data?.description || nodeDef?.description || '',
                config: node.config || node.data?.config || {},
                icon: node.data?.icon || nodeDef?.icon,
              },
            };
          });
          // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional state sync from external data source
          setNodes(mappedNodes);
          setEdges(definition.edges);
        }
      } catch (error) {
        console.error('Error loading workflow:', error);
        const errorMessage = error instanceof Error ? error.message : 'Failed to load workflow';
        setErrors([`Load Error: ${errorMessage}`]);
        setSyncStatus('error');
      }
      setIsInitialized(true);
    }
  }, [workflow, isInitialized]);

  useEffect(() => {
    try {
      // Validar workflow
      const validation = workflowValidator.validate(nodes, edges);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional state sync from external data source
      setValidationErrors([...validation.errors, ...validation.warnings]);

      // Gerar código
      const result = codeGenerator.generate(nodes, edges);
      setGeneratedCode(result.code);
      
      // Combinar erros de validação e geração
      const allErrors = [
        ...validation.errors.map(e => e.message),
        ...result.errors,
      ];
      setErrors(allErrors);
      setSyncStatus(allErrors.length > 0 ? 'error' : 'synced');
    } catch (error) {
      console.error('Error validating/generating workflow:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      setErrors([`Validation Error: ${errorMessage}`]);
      setSyncStatus('error');
      setValidationErrors([{
        type: 'error',
        message: `Critical error: ${errorMessage}`,
      }]);
    }
  }, [nodes, edges]);

  const handleNodesChange = (newNodes: WorkflowNode[]) => {
    setNodes(newNodes);
    setSyncStatus('pending');
  };

  const handleEdgesChange = (newEdges: WorkflowEdge[]) => {
    setEdges(newEdges);
    setSyncStatus('pending');
  };

  const handleCodeChange = (newCode: string) => {
    setGeneratedCode(newCode);
    setSyncStatus('pending');
  };

  const handleSyncCodeToVisual = () => {
    const result = codeParser.parse(generatedCode);
    setNodes(result.nodes);
    setEdges(result.edges);
    setErrors(result.errors);
    setSyncStatus(result.errors.length > 0 ? 'error' : 'synced');
  };

  const handleSave = async () => {
    if (errors.length > 0) {
      setSaveMessage('Cannot save: workflow has validation errors');
      return;
    }

    setIsSaving(true);
    setSaveMessage(null);

    try {
      const definition = serializeToDsl(nodes, edges);

      if (workflowId) {
        await updateWorkflowMutation.mutateAsync({
          id: workflowId,
          definition,
        });
      } else {
        await createWorkflowMutation.mutateAsync({
          name: 'Untitled Workflow',
          description: 'Created in the visual workflow builder',
          definition,
        });
      }
    } catch (error) {
      console.error('Error saving workflow:', error);
      setSaveMessage(`Save failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      setSyncStatus('error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ProtectedRoute>
      <div className="h-screen flex flex-col">
        {/* Header */}
        <div className="h-16 border-b border-brand-border bg-brand-surface flex items-center justify-between px-6">
          <div>
            <h1 className="text-xl font-bold text-brand-foreground">
              Workflow Builder
            </h1>
            <div className="flex items-center gap-3">
              <p className="text-sm text-brand-muted">
                Visual workflow editor with bi-directional sync
              </p>
              {syncStatus === 'synced' && (
                <span className="flex items-center gap-1 text-xs text-green-600">
                  <CheckCircle className="h-3 w-3" />
                  Synced
                </span>
              )}
              {syncStatus === 'error' && (
                <span className="flex items-center gap-1 text-xs text-red-600">
                  <AlertCircle className="h-3 w-3" />
                  {errors.length} error(s)
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {saveMessage && (
              <span className={`text-xs ${syncStatus === 'error' ? 'text-red-600' : 'text-green-600'}`}>
                {saveMessage}
              </span>
            )}
            <Button
              variant="primary"
              size="sm"
              onClick={handleSave}
              disabled={isSaving || errors.length > 0}
              className="gap-2"
            >
              <Save className="h-4 w-4" />
              {isSaving ? 'Saving...' : 'Save'}
            </Button>
            <Button
              variant={mode === 'visual' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setMode('visual')}
              className="gap-2"
            >
              <Eye className="h-4 w-4" />
              Visual
            </Button>
            <Button
              variant={mode === 'code' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setMode('code')}
              className="gap-2"
            >
              <Code className="h-4 w-4" />
              Code
            </Button>
            {mode === 'code' && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleSyncCodeToVisual}
                className="gap-2"
              >
                <Eye className="h-4 w-4" />
                Sync to Visual
              </Button>
            )}
          </div>
        </div>

        {/* Canvas */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 flex flex-col overflow-hidden">
          {mode === 'visual' ? (
            !isInitialized ? (
              <div className="flex-1 flex items-center justify-center text-brand-muted">
                Loading workflow...
              </div>
            ) : (
              <WorkflowCanvas
                key={workflowId || 'new'}
                initialNodes={nodes}
                initialEdges={edges}
                onNodesChange={handleNodesChange}
                onEdgesChange={handleEdgesChange}
              />
            )
          ) : (
            <div className="h-full flex flex-col">
              <CodeEditor
                value={generatedCode}
                onChange={handleCodeChange}
                height="100%"
              />
              {(errors.length > 0 || validationErrors.length > 0) && (
                <div className="border-t border-brand-border bg-red-50 p-4 max-h-48 overflow-y-auto">
                  {validationErrors.filter(e => e.type === 'error').length > 0 && (
                    <div className="mb-4">
                      <h4 className="text-sm font-semibold text-red-900 mb-2">
                        Validation Errors ({validationErrors.filter(e => e.type === 'error').length}):
                      </h4>
                      <ul className="text-xs text-red-700 space-y-1">
                        {validationErrors
                          .filter(e => e.type === 'error')
                          .map((error, index) => (
                            <li key={index}>
                              • {error.nodeId && `[${error.nodeId}] `}{error.message}
                            </li>
                          ))}
                      </ul>
                    </div>
                  )}
                  
                  {validationErrors.filter(e => e.type === 'warning').length > 0 && (
                    <div className="mb-4">
                      <h4 className="text-sm font-semibold text-yellow-900 mb-2">
                        Warnings ({validationErrors.filter(e => e.type === 'warning').length}):
                      </h4>
                      <ul className="text-xs text-yellow-700 space-y-1">
                        {validationErrors
                          .filter(e => e.type === 'warning')
                          .map((error, index) => (
                            <li key={index}>
                              • {error.nodeId && `[${error.nodeId}] `}{error.message}
                            </li>
                          ))}
                      </ul>
                    </div>
                  )}

                  {errors.length > 0 && (
                    <div>
                      <h4 className="text-sm font-semibold text-red-900 mb-2">
                        Code Generation Errors:
                      </h4>
                      <ul className="text-xs text-red-700 space-y-1">
                        {errors.map((error, index) => (
                          <li key={index}>• {error}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
