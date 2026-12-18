'use client';

export const dynamic = 'force-dynamic';

import * as React from 'react';
import { Plus, Trash2, GripVertical, ChevronDown } from 'lucide-react';

import { trpc } from '@/lib/trpc';
import { useI18n } from '@/providers/i18n-provider';
import { PlanGateCard } from '@/components/settings/plan-gate-card';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Button,
  Input,
  Label,
  useToast,
} from '@flowforge/ui';

export default function PipelinesSettingsPage() {
  const { toast } = useToast();
  const utils = trpc.useUtils();
  const { t } = useI18n();

  const { data: tenantData, isLoading: isTenantLoading } = trpc.tenant.getTenant.useQuery();
  const tenantPlan = tenantData?.tenant?.plan as string | undefined;
  const isEssentialPlan = tenantPlan === 'ESSENTIAL';

  const { data: pipelines = [], isLoading: isPipelinesLoading } = trpc.pipelines.listPipelines.useQuery(undefined, {
    enabled: !isEssentialPlan,
  });

  const [selectedPipelineId, setSelectedPipelineId] = React.useState<string | null>(null);

  const currentPipelineId = selectedPipelineId || pipelines[0]?.id || null;

  const { data: stages = [], isLoading: isStagesLoading } = trpc.pipelines.listStages.useQuery(
    { pipelineId: currentPipelineId! },
    { enabled: !!currentPipelineId && !isEssentialPlan }
  );

  const createPipeline = trpc.pipelines.createPipeline.useMutation({
    onSuccess: () => {
      utils.pipelines.listPipelines.invalidate();
      setNewPipelineName('');
      toast({
        variant: 'success',
        title: t('settings.pipelines.toasts.createSuccess'),
        description: t('settings.pipelines.toasts.createDescription'),
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: t('settings.pipelines.toasts.createError'),
        description: error.message,
      });
    },
  });

  const createStage = trpc.pipelines.createStage.useMutation({
    onSuccess: () => {
      utils.pipelines.listStages.invalidate();
      setNewStageName('');
      toast({
        variant: 'success',
        title: t('settings.pipelines.toasts.createSuccess'),
        description: t('settings.pipelines.toasts.createDescription'),
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: t('settings.pipelines.toasts.createError'),
        description: error.message,
      });
    },
  });

  const updateStage = trpc.pipelines.updateStage.useMutation({
    onSuccess: () => {
      utils.pipelines.listStages.invalidate();
      setEditingId(null);
      setEditingName('');
      toast({
        variant: 'success',
        title: t('settings.pipelines.toasts.updateSuccess'),
        description: t('settings.pipelines.toasts.updateDescription'),
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: t('settings.pipelines.toasts.updateError'),
        description: error.message,
      });
    },
  });

  const updateForecastSettings = trpc.analytics.updateStageForecastSettings.useMutation({
    onSuccess: () => {
      utils.pipelines.listStages.invalidate();
      toast({ variant: 'success', title: 'Premissas da etapa atualizadas', description: 'As próximas previsões usarão a nova probabilidade e o novo limite de envelhecimento.' });
    },
    onError: (error) => toast({ variant: 'error', title: 'Não foi possível atualizar a etapa', description: error.message }),
  });

  const removeStage = trpc.pipelines.removeStage.useMutation({
    onSuccess: () => {
      utils.pipelines.listStages.invalidate();
      toast({
        variant: 'success',
        title: t('settings.pipelines.toasts.removeSuccess'),
        description: t('settings.pipelines.toasts.removeDescription'),
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: t('settings.pipelines.toasts.removeError'),
        description: error.message,
      });
    },
  });

  const reorderStages = trpc.pipelines.reorderStages.useMutation({
    onSuccess: () => {
      utils.pipelines.listStages.invalidate();
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: t('settings.pipelines.toasts.updateError'),
        description: error.message,
      });
    },
  });

  const [newPipelineName, setNewPipelineName] = React.useState('');
  const [newStageName, setNewStageName] = React.useState('');
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editingName, setEditingName] = React.useState('');
  const [draggedStageId, setDraggedStageId] = React.useState<string | null>(null);
  const [dragOverStageId, setDragOverStageId] = React.useState<string | null>(null);
  const [expandedStageId, setExpandedStageId] = React.useState<string | null>(null);
  const [probabilityDraft, setProbabilityDraft] = React.useState<Record<string, string>>({});
  const [agingDraft, setAgingDraft] = React.useState<Record<string, string>>({});

  const showNameRequiredToast = () =>
    toast({
      variant: 'error',
      title: t('settings.pipelines.toasts.nameRequiredTitle'),
      description: t('settings.pipelines.toasts.nameRequiredDescription'),
    });

  const handleRemove = async (id: string, name: string) => {
    if (!confirm(t('settings.pipelines.confirmDelete', { name }))) {
      return;
    }

    try {
      await removeStage.mutateAsync({ id });
      utils.pipelines.list.invalidate();

      toast({
        variant: 'success',
        title: t('settings.pipelines.toasts.removeSuccess'),
        description: t('settings.pipelines.toasts.removeDescription'),
      });
    } catch (error) {
      console.error(error);
      toast({
        variant: 'error',
        title: t('settings.pipelines.toasts.removeError'),
        description: t('settings.pipelines.toasts.removeError'),
      });
    }
  };

  if (isTenantLoading) {
    return (
      <div className="p-6">
        <p className="text-brand-muted">{t('settings.pipelines.loading')}</p>
      </div>
    );
  }

  if (isEssentialPlan) {
    return (
      <div className="p-4 md:p-6">
        <PlanGateCard className="w-full max-w-2xl" />
      </div>
    );
  }

  if (isPipelinesLoading) {
    return (
      <div className="p-6">
        <p className="text-brand-muted">{t('settings.pipelines.loading')}</p>
      </div>
    );
  }

  const sortedStages = [...(stages || [])].sort((a, b) => a.order - b.order);

  const handleCreatePipeline = async () => {
    if (!newPipelineName.trim()) {
      showNameRequiredToast();
      return;
    }

    try {
      await createPipeline.mutateAsync({ name: newPipelineName });
    } catch (error) {
      console.error(error);
    }
  };

  const handleCreateStage = async () => {
    if (!newStageName.trim() || !currentPipelineId) {
      showNameRequiredToast();
      return;
    }

    try {
      const maxOrder = stages?.reduce((max, s) => Math.max(max, s.order), 0) ?? 0;
      await createStage.mutateAsync({
        name: newStageName,
        order: maxOrder + 1,
        pipelineId: currentPipelineId,
      });
    } catch (error) {
      console.error(error);
    }
  };

  const handleUpdateStage = async (id: string) => {
    if (!editingName.trim()) {
      showNameRequiredToast();
      return;
    }

    try {
      await updateStage.mutateAsync({
        id,
        data: { name: editingName },
      });
      setEditingId(null);
      setEditingName('');
    } catch (error) {
      console.error(error);
    }
  };

  const handleRemoveStage = async (id: string, name: string) => {
    if (!confirm(t('settings.pipelines.confirmDelete', { name }))) {
      return;
    }

    try {
      await removeStage.mutateAsync({ id });
    } catch (error) {
      console.error(error);
    }
  };

  const handleDragStart = (stageId: string) => {
    setDraggedStageId(stageId);
  };

  const handleDragOver = (stageId: string) => {
    setDragOverStageId(stageId);
  };

  const handleDrop = async () => {
    if (!draggedStageId || !currentPipelineId) return;

    const draggedIndex = sortedStages.findIndex((s) => s.id === draggedStageId);
    const dropIndex = sortedStages.findIndex((s) => s.id === dragOverStageId);

    if (draggedIndex === dropIndex) {
      setDraggedStageId(null);
      setDragOverStageId(null);
      return;
    }

    const newOrder = [...sortedStages];
    const [draggedStage] = newOrder.splice(draggedIndex, 1);
    newOrder.splice(dropIndex, 0, draggedStage);

    try {
      await reorderStages.mutateAsync({
        pipelineId: currentPipelineId,
        stageIds: newOrder.map((s) => s.id),
      });
    } catch (error) {
      console.error(error);
    }

    setDraggedStageId(null);
    setDragOverStageId(null);
  };

  const startEdit = (id: string, name: string) => {
    setEditingId(id);
    setEditingName(name);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingName('');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t('settings.pipelines.title')}</h1>
        <p className="text-sm text-brand-muted">{t('settings.pipelines.description')}</p>
      </div>

      {/* Pipelines Selector */}
      <Card>
        <CardHeader>
          <CardTitle>{t('settings.pipelines.title')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {pipelines.map((pipeline) => (
              <Button
                key={pipeline.id}
                variant={currentPipelineId === pipeline.id ? 'default' : 'outline'}
                onClick={() => setSelectedPipelineId(pipeline.id)}
              >
                {pipeline.name}
              </Button>
            ))}
          </div>

          {pipelines.length === 0 && (
            <div className="rounded-lg border border-dashed p-8 text-center">
              <p className="text-sm text-brand-muted">{t('settings.pipelines.empty')}</p>
            </div>
          )}

          <div className="border-t pt-4">
            <Label htmlFor="new-pipeline">{t('settings.pipelines.addPipeline')}</Label>
            <div className="mt-2 flex gap-2">
              <Input
                id="new-pipeline"
                placeholder={t('settings.pipelines.pipelinePlaceholder')}
                value={newPipelineName}
                onChange={(e) => setNewPipelineName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreatePipeline();
                }}
              />
              <Button onClick={handleCreatePipeline} disabled={createPipeline.isPending || !newPipelineName.trim()}>
                <Plus className="h-4 w-4 mr-2" />
                {t('settings.pipelines.addButton')}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Stages for Selected Pipeline */}
      {currentPipelineId && (
        <Card>
          <CardHeader>
            <CardTitle>{t('settings.pipelines.stagesTitle')}</CardTitle>
            <CardDescription>{t('settings.pipelines.stagesDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              {sortedStages.map((stage, index) => (
                <div
                  key={stage.id}
                  className="flex flex-wrap items-center gap-3 rounded-lg border p-3 bg-card cursor-move hover:bg-brand-surface-muted transition-colors"
                  draggable
                  onDragStart={() => handleDragStart(stage.id)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    handleDragOver(stage.id);
                  }}
                  onDrop={handleDrop}
                  onDragLeave={() => setDragOverStageId(null)}
                  style={{
                    opacity: draggedStageId === stage.id ? 0.5 : 1,
                    backgroundColor: dragOverStageId === stage.id ? 'var(--color-brand-surface-muted)' : '',
                  }}
                >
                  <GripVertical className="h-5 w-5 text-brand-muted" />

                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-sm font-medium text-primary">
                    {index + 1}
                  </div>

                  {editingId === stage.id ? (
                    <div className="flex flex-1 items-center gap-2">
                      <Input
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleUpdateStage(stage.id);
                          if (e.key === 'Escape') cancelEdit();
                        }}
                        className="flex-1"
                        autoFocus
                      />
                      <Button
                        size="sm"
                        onClick={() => handleUpdateStage(stage.id)}
                        disabled={updateStage.isPending}
                      >
                        {t('settings.pipelines.save')}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={cancelEdit}>
                        {t('settings.pipelines.cancel')}
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="flex-1">
                        <p className="font-medium">{stage.name}</p>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setExpandedStageId(expandedStageId === stage.id ? null : stage.id)}
                      >
                        {t('common.actions.manage')}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => startEdit(stage.id, stage.name)}>
                        {t('common.actions.edit')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleRemoveStage(stage.id, stage.name)}
                        disabled={removeStage.isPending}
                      >
                        <Trash2 className="h-4 w-4 text-red-600" />
                      </Button>
                    </>
                  )}
                  {expandedStageId === stage.id && (
                    <div className="basis-full grid gap-3 border-t pt-3 md:grid-cols-[1fr_1fr_auto]" onClick={(event) => event.stopPropagation()}>
                      <div className="space-y-1">
                        <Label htmlFor={`probability-${stage.id}`}>Probabilidade de ganho (%)</Label>
                        <Input
                          id={`probability-${stage.id}`}
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={probabilityDraft[stage.id] ?? (stage.winProbabilityConfigured ? String(Number(stage.winProbability) * 100) : '')}
                          onChange={(event) => setProbabilityDraft((current) => ({ ...current, [stage.id]: event.target.value }))}
                        />
                        {!stage.winProbabilityConfigured && <p className="text-xs text-amber-700">Sem configuração: previsões ponderadas ignoram esta etapa.</p>}
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`aging-${stage.id}`}>Alerta de envelhecimento (dias)</Label>
                        <Input
                          id={`aging-${stage.id}`}
                          type="number"
                          min="1"
                          step="1"
                          value={agingDraft[stage.id] ?? (stage.agingThresholdDays == null ? '' : String(stage.agingThresholdDays))}
                          onChange={(event) => setAgingDraft((current) => ({ ...current, [stage.id]: event.target.value }))}
                          placeholder="Sem limite"
                        />
                      </div>
                      <div className="flex items-end">
                        <Button
                          size="sm"
                          disabled={updateForecastSettings.isPending}
                          onClick={() => updateForecastSettings.mutate({
                            stageId: stage.id,
                            winProbability: Number(probabilityDraft[stage.id] ?? Number(stage.winProbability) * 100) / 100,
                            agingThresholdDays: (agingDraft[stage.id] ?? (stage.agingThresholdDays == null ? '' : String(stage.agingThresholdDays))) === ''
                              ? null
                              : Number(agingDraft[stage.id] ?? stage.agingThresholdDays),
                          })}
                        >
                          Salvar premissas
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {sortedStages.length === 0 && (
                <div className="rounded-lg border border-dashed p-8 text-center">
                  <p className="text-sm text-brand-muted">{t('settings.pipelines.empty')}</p>
                </div>
              )}
            </div>

            <div className="border-t pt-4">
              <Label htmlFor="new-stage">{t('settings.pipelines.addStage')}</Label>
              <div className="mt-2 flex gap-2">
                <Input
                  id="new-stage"
                  placeholder={t('settings.pipelines.placeholder')}
                  value={newStageName}
                  onChange={(e) => setNewStageName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreateStage();
                  }}
                />
                <Button onClick={handleCreateStage} disabled={createStage.isPending || !newStageName.trim()}>
                  <Plus className="h-4 w-4 mr-2" />
                  {t('settings.pipelines.addButton')}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.pipelines.helpTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-brand-muted">
          <p>{t('settings.pipelines.helpDescription')}</p>
        </CardContent>
      </Card>
    </div>
  );
}
