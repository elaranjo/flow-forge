"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { trpc } from "@/lib/trpc";
import { formatCurrencyDecimal } from "@/lib/format-currency";
import { CreateDealDialog } from "@/components/crm/create-deal-dialog";
import { DealsFilter, type DealsFilterState } from "@/components/crm/deals-filter";
import {
  KanbanBoard,
  KanbanColumn,
  KanbanCard,
  KanbanEmptyState,
  useToast,
  Button,
  Badge,
  Skeleton,
} from "@flowforge/ui";
import { Building2, User } from "lucide-react";
import { useI18n } from "@/providers/i18n-provider";

const getStageColor = (_stageId: string, index: number): string => {
  const stageColorPalette = [
    "bg-brand-primary/10 text-brand-primary border-brand-primary/30",
    "bg-brand-secondary/15 text-brand-secondary border-brand-secondary/30",
    "bg-brand-accent-surface text-brand-accent-foreground border-brand-accent/30",
    "bg-brand-warning-surface text-brand-warning-foreground border-brand-warning/30",
    "bg-brand-success-surface text-brand-success-foreground border-brand-success/30",
    "bg-brand-danger-surface text-brand-danger-foreground border-brand-danger/30",
    "bg-brand-surface-muted text-brand-foreground border-brand-border",
  ];
  return stageColorPalette[index % stageColorPalette.length];
};

export default function DealsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [draggedDealId, setDraggedDealId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOverColumn, setDragOverColumn] = useState<string | null>(null);
  const [filters, setFilters] = useState<DealsFilterState>({});
  const [selectedPipelineId, setSelectedPipelineId] = useState<string | null>(null);
  const { t } = useI18n();

  const { data: pipelines = [] } = trpc.pipelines.listPipelines.useQuery();
  
  const currentPipelineId = selectedPipelineId || pipelines[0]?.id || null;

  const { data: pipelineStages = [] } = trpc.pipelines.listStages.useQuery(
    { pipelineId: currentPipelineId! },
    { enabled: !!currentPipelineId }
  );
  
  const stages = useMemo(
    () =>
      pipelineStages.map((stage, index) => ({
        id: stage.id,
        name: stage.name,
        order: stage.order,
        color: getStageColor(stage.id, index),
      })),
    [pipelineStages],
  );
  
  const { data: filterResult, isLoading, error } = trpc.deals.filter.useQuery({
    status: filters.status as any,
    ownerId: filters.ownerId,
    minValue: filters.minValue,
    maxValue: filters.maxValue,
    search: filters.search,
    limit: 1000,
    offset: 0,
  });
  const deals = filterResult?.data || [];
  const utils = trpc.useUtils();
  
  const updateDeal = trpc.deals.update.useMutation({
    onSuccess: () => {
      utils.deals.filter.invalidate();
      toast({
        variant: "success",
        title: t("crm.deals.board.updateSuccess"),
        description: t("crm.deals.board.updateDescription"),
      });
    },
    onError: (error: any) => {
      toast({
        variant: "error",
        title: t("crm.deals.board.updateError"),
        description: error.message,
      });
    },
  });

  const handleDragStart = (dealId: string) => {
    setDraggedDealId(dealId);
    setIsDragging(true);
  };

  const handleDragEnd = () => {
    setDraggedDealId(null);
    setIsDragging(false);
    setDragOverColumn(null);
  };

  const handleDragOver = (columnId: string) => {
    setDragOverColumn(columnId);
  };

  const handleDrop = (newStatus: string) => {
    if (!draggedDealId) return;
    
    const deal = deals.find((d: any) => d.id === draggedDealId);
    if (!deal || deal.status === newStatus) return;

    updateDeal.mutate({
      id: draggedDealId,
      data: { status: newStatus as any },
    });
    
    setDragOverColumn(null);
  };

  if ((error as any)?.data?.code === "FORBIDDEN") {
    return (
      <ProtectedRoute>
        <div className="flex flex-col w-full p-4 space-y-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-brand-foreground">
              {t("crm.planGate.crmUnavailableTitle")}
            </h1>
            <p className="text-sm text-brand-muted mt-1">
              {t("crm.planGate.crmUnavailableDescription")}
            </p>
          </div>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="flex flex-col h-[calc(100vh-4rem)] w-full space-y-4">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 flex-shrink-0">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-brand-foreground">
              {t("crm.deals.title")}
            </h1>
            <p className="text-sm text-brand-muted mt-1">
              {t("crm.deals.description")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><Link href="/crm/deals/import">Importar CSV</Link></Button>
            <CreateDealDialog />
          </div>
        </div>

        {pipelines.length > 1 && (
          <div className="flex gap-2 flex-shrink-0">
            {pipelines.map((pipeline) => (
              <Button
                key={pipeline.id}
                variant={currentPipelineId === pipeline.id ? "default" : "outline"}
                onClick={() => setSelectedPipelineId(pipeline.id)}
                size="sm"
                className="rounded-[3px]"
              >
                {pipeline.name}
              </Button>
            ))}
          </div>
        )}

        <DealsFilter onFilterChange={setFilters} owners={[]} />

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 flex-1">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="border border-brand-border bg-brand-surface rounded-[3px] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-5 w-24" />
                  <Skeleton className="h-5 w-8 rounded-[2px]" />
                </div>
                <Skeleton className="h-24 w-full rounded-[3px]" />
                <Skeleton className="h-24 w-full rounded-[3px]" />
              </div>
            ))}
          </div>
        ) : stages.length === 0 ? (
          <div className="rounded-[3px] border border-brand-border bg-brand-surface p-8 text-center">
            <p className="text-brand-muted">{t("crm.deals.noPipelines")}</p>
          </div>
        ) : (
          <div className="flex-1 min-h-0 w-full overflow-hidden">
            <KanbanBoard className="h-full">
              {stages.map((stage) => {
                const stageDeals = deals.filter((d) => d.pipelineStageId === stage.id);
                return (
                  <KanbanColumn
                    key={stage.id}
                    title={stage.name}
                    count={stageDeals.length}
                    color={stage.color}
                    columnId={stage.id}
                    onDrop={handleDrop}
                    onDragOver={() => handleDragOver(stage.id)}
                    className={dragOverColumn === stage.id ? 'ring-2 ring-brand-primary/40' : ''}
                  >
                    {stageDeals.map((deal: any) => (
                      <KanbanCard
                        key={deal.id}
                        onClick={() => router.push(`/crm/deals/${deal.id}`)}
                        onDragStart={() => handleDragStart(deal.id)}
                        onDragEnd={handleDragEnd}
                        isDragging={isDragging && draggedDealId === deal.id}
                      >
                        <div className="space-y-2.5">
                          <div className="font-semibold text-sm text-brand-foreground line-clamp-2">
                            {deal.title}
                          </div>
                          {deal.company?.name && (
                            <div className="text-xs text-brand-muted truncate flex items-center gap-1.5 font-normal">
                              <Building2 className="h-3.5 w-3.5 text-brand-muted shrink-0" />
                              <span>{deal.company.name}</span>
                            </div>
                          )}
                          {deal.contact?.name && (
                            <div className="text-xs text-brand-muted truncate flex items-center gap-1.5 font-normal">
                              <User className="h-3.5 w-3.5 text-brand-muted shrink-0" />
                              <span>{deal.contact.name}</span>
                            </div>
                          )}
                          <div className="flex items-center justify-between pt-2 border-t border-brand-border">
                            {deal.value ? (
                              <span className="font-mono text-xs font-bold text-brand-success">
                                {deal.currencyCode ? formatCurrencyDecimal(deal.value, deal.currencyCode) : `${deal.value} · moeda pendente`}
                              </span>
                            ) : (
                              <span className="text-xs text-brand-muted italic">Sem valor</span>
                            )}
                            {deal.priority && (
                              <Badge
                                variant={
                                  deal.priority === "HIGH" || deal.priority === "URGENT"
                                    ? "destructive"
                                    : deal.priority === "MEDIUM"
                                    ? "warning"
                                    : "secondary"
                                }
                                className="text-[10px]"
                              >
                                {deal.priority}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </KanbanCard>
                    ))}
                    {stageDeals.length === 0 && (
                      <KanbanEmptyState message={t("crm.deals.board.empty")} />
                    )}
                  </KanbanColumn>
                );
              })}
            </KanbanBoard>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
