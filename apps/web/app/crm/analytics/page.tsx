"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, Badge } from "@flowforge/ui";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { trpc } from "@/lib/trpc";
import { formatCurrencyDecimal } from "@/lib/format-currency";
import { useI18n } from "@/providers/i18n-provider";
import { TrendingUp, Users, DollarSign, Target, Activity, AlertTriangle } from "lucide-react";

const JOB_STATUS_ORDER = ["QUEUED", "RUNNING", "SUCCESS", "FAILED"] as const;
type JobStatus = (typeof JOB_STATUS_ORDER)[number];

const amount = (value: string | null, currencyCode: string | null) => {
  return formatCurrencyDecimal(value, currencyCode);
};

function isValidTimezone(timezone: string | null | undefined): boolean {
  if (!timezone) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export default function AnalyticsPage() {
  const { t } = useI18n();
  const [ownerId, setOwnerId] = useState("");
  const [pipelineId, setPipelineId] = useState("");
  const [currencyCode, setCurrencyCode] = useState("");
  const [closePeriodStart, setClosePeriodStart] = useState("");
  const [closePeriodEnd, setClosePeriodEnd] = useState("");
  const [freshnessDays, setFreshnessDays] = useState("");
  const [completeness, setCompleteness] = useState<"ALL" | "COMPLETE" | "INCOMPLETE">("ALL");
  const [cohortStart, setCohortStart] = useState("");
  const [cohortEnd, setCohortEnd] = useState("");
  const [showOutcomeRecords, setShowOutcomeRecords] = useState(false);
  const [outcomeOffset, setOutcomeOffset] = useState(0);
  const revenueSetup = trpc.analytics.getRevenueSetup.useQuery();
  const setupPipelines = revenueSetup.data?.pipelines ?? [];
  const setupStages = setupPipelines.flatMap((pipeline) => pipeline.stages);
  const analyticsSetupComplete = Boolean(
    revenueSetup.data?.defaultCurrencyCode &&
    isValidTimezone(revenueSetup.data.reportingTimezone) &&
    setupPipelines.length > 0 &&
    setupPipelines.every((pipeline) => pipeline.stages.length > 0) &&
    setupStages.every((stage) => stage.winProbabilityConfigured) &&
    (revenueSetup.data.users?.length ?? 0) > 0 &&
    revenueSetup.data.readiness.openDealsWithoutOwner === 0,
  );
  const api = trpc.useUtils();
  const metricFilters = useMemo(() => ({
    ownerId: ownerId || undefined,
    pipelineId: pipelineId || undefined,
    currencyCode: currencyCode || undefined,
    closePeriodStart: closePeriodStart || undefined,
    closePeriodEnd: closePeriodEnd || undefined,
    freshnessDays: freshnessDays ? Number(freshnessDays) : undefined,
    completeness,
  }), [ownerId, pipelineId, currencyCode, closePeriodStart, closePeriodEnd, freshnessDays, completeness]);

  const dealQuery = trpc.analytics.getDealMetrics.useQuery(metricFilters, { enabled: analyticsSetupComplete });
  const outcomeQuery = trpc.analytics.getClosedOutcomeRecords.useQuery({ ...metricFilters, limit: 100, offset: outcomeOffset }, { enabled: analyticsSetupComplete && showOutcomeRecords });
  const conversionQuery = trpc.analytics.getConversionMetrics.useQuery(undefined, { enabled: analyticsSetupComplete });
  const pipelineQuery = trpc.analytics.getPipelineStats.useQuery(undefined, { enabled: analyticsSetupComplete });
  const ownerQuery = trpc.analytics.getOwnerPerformance.useQuery(undefined, { enabled: analyticsSetupComplete });
  const forecastQuery = trpc.analytics.getForecast.useQuery({ months: 3 }, { enabled: analyticsSetupComplete });
  const accuracyQuery = trpc.analytics.getForecastAccuracy.useQuery(undefined, { enabled: analyticsSetupComplete });
  const historyQuery = trpc.analytics.getForecastHistory.useQuery({ limit: 12 }, { enabled: analyticsSetupComplete });
  const cohortQuery = trpc.analytics.getCohortMetrics.useQuery({ cohortStart: cohortStart || undefined, cohortEnd: cohortEnd || undefined }, { enabled: analyticsSetupComplete });
  const operationsQuery = trpc.analytics.getOperationalMetrics.useQuery(undefined, { enabled: analyticsSetupComplete });
  const qualityQuery = trpc.analytics.getDataQualityRecords.useQuery(undefined, { enabled: analyticsSetupComplete });
  const queueQuery = trpc.jobs.health.useQuery(undefined, { enabled: analyticsSetupComplete });
  const dealMetrics = dealQuery.data;
  const outcomeRecords = outcomeQuery.data;
  const conversionMetrics = conversionQuery.data;
  const pipelineStats = pipelineQuery.data;
  const ownerPerformance = ownerQuery.data;
  const forecast = forecastQuery.data;
  const forecastAccuracy = accuracyQuery.data;
  const forecastHistory = historyQuery.data;
  const cohortMetrics = cohortQuery.data;
  const operationalMetrics = operationsQuery.data;
  const dataQualityRecords = qualityQuery.data;
  const queueHealth = queueQuery.data;

  useEffect(() => setOutcomeOffset(0), [ownerId, pipelineId, currencyCode, closePeriodStart, closePeriodEnd, freshnessDays, completeness]);

  const metricQueries = [dealQuery, conversionQuery, pipelineQuery, ownerQuery,
    forecastQuery, accuracyQuery, historyQuery, cohortQuery, operationsQuery, qualityQuery, queueQuery];
  const isLoading = revenueSetup.isLoading || (analyticsSetupComplete && (metricQueries.some((query) => query.isLoading) || (showOutcomeRecords && outcomeQuery.isLoading)));
  const hasError = revenueSetup.isError || (analyticsSetupComplete && (metricQueries.some((query) => query.isError) || (showOutcomeRecords && outcomeQuery.isError)));
  const configuredStages = revenueSetup.data?.pipelines.flatMap((pipeline) => pipeline.stages) ?? [];
  const unconfiguredStages = configuredStages.filter((stage) => !stage.winProbabilityConfigured);

  const averageQueueLabel = useMemo(() => {
    if (!queueHealth?.averageQueueTimeMs) {
      return t("analytics.overview.queueHealth.noData");
    }

    const seconds = Math.round(queueHealth.averageQueueTimeMs / 1000);
    if (seconds < 60) {
      return `${seconds}s`;
    }

    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return remainingSeconds === 0 ? `${minutes}m` : `${minutes}m ${remainingSeconds}s`;
  }, [queueHealth?.averageQueueTimeMs, t]);

  return (
    <ProtectedRoute>
      <div className="p-6 space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("analytics.overview.title")}</h1>
          <p className="text-sm text-brand-muted mt-1">{t("analytics.overview.description")}</p>
        </div>

        {hasError ? (
          <div className="rounded-md border border-red-300 bg-red-50 p-6 text-red-900" role="alert">
            <p className="font-semibold">{t("analytics.overview.unavailableTitle")}</p>
            <p className="mt-1 text-sm">{t("analytics.overview.unavailableDescription")}</p>
            <button className="mt-4 rounded-md border border-red-700 px-3 py-2 text-sm font-medium" onClick={() => {
              void api.analytics.invalidate();
              void api.jobs.health.invalidate();
            }}>{t("analytics.overview.retry")}</button>
          </div>
        ) : isLoading ? (
          <div className="rounded-md border bg-card p-8 text-center">
            <p className="text-brand-muted">{t("analytics.overview.loading")}</p>
          </div>
        ) : !analyticsSetupComplete ? (
          <Card>
            <CardHeader>
              <CardTitle>Configure o CRM antes da primeira leitura</CardTitle>
              <p className="text-sm text-brand-muted">Os painéis só consultam métricas depois que moeda, fuso, etapas, probabilidades e responsáveis estiverem prontos. Isso evita tratar premissas ausentes como cobertura ou previsão.</p>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {!revenueSetup.data?.defaultCurrencyCode && <p className="text-amber-800">Defina a moeda padrão. <Link className="underline" href="/settings/revenue">Configurar moeda e fuso</Link></p>}
              {!isValidTimezone(revenueSetup.data?.reportingTimezone) && <p className="text-amber-800">Defina um fuso IANA válido. <Link className="underline" href="/settings/revenue">Configurar fuso</Link></p>}
              {setupPipelines.length === 0 && <p className="text-amber-800">Crie ao menos um pipeline com etapas. <Link className="underline" href="/settings/pipelines">Configurar pipelines</Link></p>}
              {setupPipelines.some((pipeline) => pipeline.stages.length === 0) && <p className="text-amber-800">Adicione etapas a todos os pipelines. <Link className="underline" href="/settings/pipelines">Configurar etapas</Link></p>}
              {unconfiguredStages.length > 0 && <p className="text-amber-800">Configure a probabilidade de ganho das {unconfiguredStages.length} etapa(s) pendente(s). <Link className="underline" href="/settings/pipelines">Configurar probabilidades</Link></p>}
              {(revenueSetup.data?.users.length ?? 0) === 0 && <p className="text-amber-800">Cadastre ao menos um responsável. <Link className="underline" href="/settings/users">Configurar usuários</Link></p>}
              {(revenueSetup.data?.readiness.openDealsWithoutOwner ?? 0) > 0 && <p className="text-amber-800">Atribua responsáveis às {revenueSetup.data?.readiness.openDealsWithoutOwner} oportunidades abertas sem dono. <Link className="underline" href="/crm/deals">Revisar oportunidades</Link></p>}
              <p className="border-t pt-3 text-brand-muted">Metas são opcionais para os outros indicadores. Sem meta no período, a cobertura aparecerá indisponível e terá um caminho próprio para configuração.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {revenueSetup.data && (
              <Card>
                <CardHeader>
                  <CardTitle>Preparar a leitura das métricas</CardTitle>
                  <p className="text-sm text-brand-muted">Confira estas premissas antes de interpretar cobertura e previsão. Valores são agrupados por moeda; o sistema não faz conversão cambial.</p>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p>Fuso aplicado aos períodos: <strong>{revenueSetup.data.reportingTimezone}</strong> · <Link className="underline" href="/settings/revenue">Revisar fuso e moeda</Link></p>
                  {!revenueSetup.data.defaultCurrencyCode && <p className="text-amber-800">Moeda padrão não definida. Configure-a em <Link className="underline" href="/settings/revenue">Receita e previsão</Link>; negócios antigos sem moeda continuam excluídos até revisão explícita.</p>}
                  {revenueSetup.data.pipelines.length === 0
                    ? <p className="text-amber-800">Nenhum pipeline configurado. <Link className="underline" href="/settings/pipelines">Criar pipeline e etapas</Link>.</p>
                    : unconfiguredStages.length > 0 && <p className="text-amber-800">{unconfiguredStages.length} etapa(s) sem probabilidade de ganho; negócios nessas etapas não entram na previsão ponderada. <Link className="underline" href="/settings/pipelines">Configurar probabilidades</Link>.</p>}
                  {revenueSetup.data.readiness.openDealsWithoutOwner > 0 && <p className="text-amber-800">{revenueSetup.data.readiness.openDealsWithoutOwner} oportunidades abertas sem responsável. <Link className="underline" href="/crm/deals">Revisar oportunidades</Link>.</p>}
                  {revenueSetup.data.targets.length === 0 && <p className="text-brand-muted">Sem metas ativas: cobertura ficará indisponível, enquanto os demais indicadores seguem calculados. <Link className="underline" href="/settings/revenue">Cadastrar meta</Link>.</p>}
                </CardContent>
              </Card>
            )}
            {dealMetrics?.totalDeals === 0 && (
              <div className="rounded-md border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900" role="status">
                {t("analytics.overview.emptyScope")}
              </div>
            )}
            <Card>
              <CardHeader>
                <CardTitle>Filtros e definição da taxa de ganho</CardTitle>
                <p className="text-sm text-brand-muted">Os filtros abaixo usam o mesmo escopo para a taxa agregada e os ciclos de desfecho exibidos nos detalhes.</p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 md:grid-cols-7">
                  <label className="space-y-1 text-sm">Responsável<select className="w-full rounded-md border bg-background px-3 py-2" value={ownerId} onChange={(event) => setOwnerId(event.target.value)}><option value="">Todos</option>{revenueSetup.data?.users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select></label>
                  <label className="space-y-1 text-sm">Pipeline<select className="w-full rounded-md border bg-background px-3 py-2" value={pipelineId} onChange={(event) => setPipelineId(event.target.value)}><option value="">Todos</option>{revenueSetup.data?.pipelines.map((pipeline) => <option key={pipeline.id} value={pipeline.id}>{pipeline.name}</option>)}</select></label>
                  <label className="space-y-1 text-sm">Moeda<select className="w-full rounded-md border bg-background px-3 py-2" value={currencyCode} onChange={(event) => setCurrencyCode(event.target.value)}><option value="">Todas</option>{[...new Set([...(revenueSetup.data?.currencies ?? []), ...(revenueSetup.data?.defaultCurrencyCode ? [revenueSetup.data.defaultCurrencyCode] : [])])].map((currency) => <option key={currency} value={currency}>{currency}</option>)}</select></label>
                  <label className="space-y-1 text-sm">Fechados desde<input className="w-full rounded-md border bg-background px-3 py-2" type="date" value={closePeriodStart} onChange={(event) => setClosePeriodStart(event.target.value)} /></label>
                  <label className="space-y-1 text-sm">Fechados até<input className="w-full rounded-md border bg-background px-3 py-2" type="date" value={closePeriodEnd} onChange={(event) => setClosePeriodEnd(event.target.value)} /></label>
                  <label className="space-y-1 text-sm">Atualizados nos últimos dias<input className="w-full rounded-md border bg-background px-3 py-2" type="number" min="1" max="365" placeholder="Sem limite" value={freshnessDays} onChange={(event) => setFreshnessDays(event.target.value)} /></label>
                  <label className="space-y-1 text-sm">Completude<select className="w-full rounded-md border bg-background px-3 py-2" value={completeness} onChange={(event) => setCompleteness(event.target.value as typeof completeness)}><option value="ALL">Todos</option><option value="COMPLETE">Com dados completos</option><option value="INCOMPLETE">Com dados pendentes</option></select></label>
                </div>
                {dealMetrics && <p className="text-xs text-brand-muted">{dealMetrics.winRateDefinition.formula}. {dealMetrics.winRateDefinition.population} Fuso: {dealMetrics.winRateDefinition.timezone}. Última atualização: {new Date(dealMetrics.winRateDefinition.lastUpdatedAt).toLocaleString("pt-BR")}.</p>}
                <div className="flex flex-wrap gap-2">
                  <button className="rounded-md border px-3 py-2 text-sm" onClick={() => setShowOutcomeRecords((current) => !current)}>{showOutcomeRecords ? "Ocultar ciclos" : "Ver ciclos incluídos"}</button>
                  <button className="rounded-md border px-3 py-2 text-sm" onClick={async () => {
                    const csv = await api.analytics.exportClosedOutcomeCsv.fetch(metricFilters);
                    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
                    const link = document.createElement("a");
                    link.href = url;
                    link.download = "flowforge-ciclos-de-fechamento.csv";
                    link.click();
                    URL.revokeObjectURL(url);
                  }}>Exportar ciclos filtrados (CSV)</button>
                </div>
                {showOutcomeRecords && <div className="max-h-64 overflow-auto rounded-md border p-3 text-sm">
                  {outcomeRecords?.records.length ? outcomeRecords.records.map((record) => <p key={record.id} className="border-b py-1 last:border-0"><a className="text-brand-primary underline" href={`/crm/deals/${record.dealId}`}>{record.title}</a> · {record.outcome} · {record.amount ?? "moeda pendente"} {record.currencyCode ?? ""} · {new Date(record.occurredAt).toLocaleDateString("pt-BR", { timeZone: dealMetrics?.winRateDefinition.timezone })}</p>) : <p className="text-brand-muted">Nenhum ciclo elegível neste escopo.</p>}
                  {outcomeRecords && <div className="flex items-center justify-between pt-2 text-xs text-brand-muted"><span>Mostrando {outcomeRecords.records.length ? outcomeRecords.offset + 1 : 0}–{outcomeRecords.offset + outcomeRecords.records.length} de {outcomeRecords.total} ciclos</span><div className="flex gap-2"><button disabled={!outcomeRecords.offset} className="rounded border px-2 py-1 disabled:opacity-50" onClick={() => setOutcomeOffset(Math.max(0, outcomeRecords.offset - outcomeRecords.limit))}>Anterior</button><button disabled={outcomeRecords.offset + outcomeRecords.records.length >= outcomeRecords.total} className="rounded border px-2 py-1 disabled:opacity-50" onClick={() => setOutcomeOffset(outcomeRecords.offset + outcomeRecords.limit)}>Próxima</button></div></div>}
                </div>}
              </CardContent>
            </Card>
            {/* Key Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">{t("analytics.overview.kpis.totalDeals.title")}</CardTitle>
                  <Target className="h-4 w-4 text-brand-muted" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{dealMetrics?.totalDeals || 0}</div>
                  <p className="text-xs text-brand-muted">
                    {t("analytics.overview.kpis.totalDeals.footer", {
                      value: dealMetrics?.totalByCurrency?.length
                        ? dealMetrics.totalByCurrency.map((group) =>
                          group.amount === null || group.currencyCode === null
                            ? "Moeda pendente"
                            : `${group.currencyCode} ${amount(group.amount, group.currencyCode)}`,
                        ).join(" · ")
                        : "—",
                    })}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">{t("analytics.overview.kpis.winRate.title")}</CardTitle>
                  <TrendingUp className="h-4 w-4 text-green-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{dealMetrics?.winRate == null ? "—" : `${dealMetrics.winRate.toFixed(1)}%`}</div>
                  <p className="text-xs text-brand-muted">
                    {t("analytics.overview.kpis.winRate.footer", {
                      won: dealMetrics?.wonDeals ?? 0,
                      lost: dealMetrics?.lostDeals ?? 0,
                    })}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">{t("analytics.overview.kpis.leadConversion.title")}</CardTitle>
                  <Users className="h-4 w-4 text-blue-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{conversionMetrics?.conversionRate == null ? "—" : `${conversionMetrics.conversionRate.toFixed(1)}%`}</div>
                  <p className="text-xs text-brand-muted">
                    {t("analytics.overview.kpis.leadConversion.footer", {
                      converted: conversionMetrics?.convertedLeads ?? 0,
                      total: conversionMetrics?.totalLeads ?? 0,
                    })}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">{t("analytics.overview.kpis.avgDealValue.title")}</CardTitle>
                  <DollarSign className="h-4 w-4 text-green-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {amount(dealMetrics?.averageValue ?? null, dealMetrics?.currencyCode ?? null)}
                  </div>
                  <p className="text-xs text-brand-muted">
                    {dealMetrics?.averageValue == null && (dealMetrics?.totalByCurrency?.filter((group) => group.currencyCode !== null).length ?? 0) > 1
                      ? t("analytics.overview.kpis.avgDealValue.multipleCurrencies")
                      : t("analytics.overview.kpis.avgDealValue.footer")}
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Queue Health */}
            <Card>
              <CardHeader className="space-y-1">
                <div className="flex items-center justify-between">
                  <CardTitle>{t("analytics.overview.queueHealth.title")}</CardTitle>
                  {queueHealth?.dlq.pending ? <AlertTriangle className="h-5 w-5 text-red-500" /> : <Activity className="h-5 w-5 text-brand-muted" />}
                </div>
                <p className="text-sm text-brand-muted">{t("analytics.overview.queueHealth.description")}</p>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-brand-muted mb-3">
                    {t("analytics.overview.queueHealth.statuses.heading")}
                  </p>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {JOB_STATUS_ORDER.map((status) => (
                      <div key={status} className="rounded-lg border px-3 py-2">
                        <p className="text-xs text-brand-muted">{t(`analytics.overview.queueHealth.statuses.${status}`)}</p>
                        <p className="text-xl font-semibold">{queueHealth?.statusCounts?.[status as JobStatus] ?? 0}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="rounded-lg border px-4 py-3">
                    <p className="text-xs text-brand-muted">{t("analytics.overview.queueHealth.dlq.pending")}</p>
                    <p className="text-2xl font-semibold flex items-center gap-2">
                      {queueHealth?.dlq.pending ?? 0}
                      {queueHealth?.dlq.pending ? (
                        <Badge variant="destructive" className="text-xs">
                          {t(
                            queueHealth.dlq.pending > 3
                              ? "analytics.overview.queueHealth.badges.high"
                              : "analytics.overview.queueHealth.badges.attention",
                          )}
                        </Badge>
                      ) : null}
                    </p>
                  </div>
                  <div className="rounded-lg border px-4 py-3">
                    <p className="text-xs text-brand-muted">{t("analytics.overview.queueHealth.dlq.total")}</p>
                    <p className="text-2xl font-semibold">{queueHealth?.dlq.total ?? 0}</p>
                  </div>
                  <div className="rounded-lg border px-4 py-3">
                    <p className="text-xs text-brand-muted">{t("analytics.overview.queueHealth.averageQueueTime")}</p>
                    <p className="text-2xl font-semibold">{averageQueueLabel}</p>
                    <p className="text-xs text-brand-muted">
                      {queueHealth?.sampledJobs
                        ? t("analytics.overview.queueHealth.sampledJobs", { count: queueHealth.sampledJobs })
                        : t("analytics.overview.queueHealth.noData")}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Pipeline Stats */}
            {pipelineStats && pipelineStats.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>{t("analytics.overview.pipeline.title")}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {pipelineStats.map((stage) => (
                      <div key={`${stage.stageId ?? "none"}-${stage.currencyCode ?? "unknown"}`} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">{stage.stage}</span>
                          <span className="text-sm text-brand-muted">
                            {t("analytics.overview.pipeline.metrics", {
                              deals: stage.count,
                              value: stage.totalValue === null ? "Moeda pendente" : amount(stage.totalValue, stage.currencyCode),
                            })}
                          </span>
                        </div>
                        <div className="w-full bg-brand-surface rounded-full h-2">
                          <div
                            className="bg-blue-600 h-2 rounded-full"
                            style={{
                              width: `${
                                pipelineStats.length > 0
                                  ? ((stage.totalValue ? Number(stage.totalValue) : 0) / Math.max(...pipelineStats.map((s) => s.totalValue ? Number(s.totalValue) : 0), 1)) * 100
                                  : 0
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Owner Performance */}
            {ownerPerformance && ownerPerformance.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>{t("analytics.overview.ownerPerformance.title")}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {ownerPerformance.slice(0, 5).map((owner) => (
                      <div key={owner.ownerId} className="flex items-center justify-between p-3 border rounded-lg">
                        <div>
                          <p className="font-medium text-sm">{owner.ownerName}</p>
                          <p className="text-xs text-brand-muted">
                            {t("analytics.overview.ownerPerformance.stats", {
                              deals: owner.dealsCount,
                              leads: owner.leadsCount,
                            })}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-sm">
                            {amount(owner.dealsValue, owner.currencyCode)}
                          </p>
                          <p className="text-xs text-brand-muted">
                            {t("analytics.overview.ownerPerformance.conversion", {
                              rate: owner.conversionRate == null ? "—" : owner.conversionRate.toFixed(1),
                            })}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Forecast */}
            {forecast && (
              <Card>
                <CardHeader>
                  <CardTitle>{t("analytics.overview.forecast.title")}</CardTitle>
                </CardHeader>
                <CardContent>
                  {forecast.every((item) => item.status === "NO_OPPORTUNITIES") && <p className="text-sm text-brand-muted">Não há oportunidades abertas com data de fechamento prevista nesses períodos. A previsão aparecerá quando existirem oportunidades elegíveis.</p>}
                  <div className="space-y-4">
                    {forecast.map((item) => (
                      <div key={`${item.month}-${item.currencyCode ?? "unknown"}`} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">{item.month} · {item.currencyCode ?? "Moeda não definida"}</span>
                          <span className="text-sm font-semibold">
                            {item.status === "NO_OPPORTUNITIES" ? "Sem oportunidades" : item.weighted === null ? "Dados incompletos" : amount(item.weighted, item.currencyCode)}
                          </span>
                        </div>
                        <p className="text-xs text-brand-muted">
                          Pipeline {amount(item.pipeline, item.currencyCode)} · Melhor cenário {amount(item.bestCase, item.currencyCode)} · Commit {amount(item.commit, item.currencyCode)} · realizado {item.actual === null ? "em apuração" : amount(item.actual, item.currencyCode)}
                        </p>
                        {item.status !== "NO_OPPORTUNITIES" && (item.excludedCount > 0 || item.missingExpectedCloseCount > 0 || item.missingCurrencyCount > 0) && (
                          <p className="text-xs text-amber-700">
                            {item.excludedCount} sem moeda/etapa/probabilidade no período · {item.missingExpectedCloseCount} no pipeline sem data de fechamento · {item.missingCurrencyCount} no pipeline sem moeda
                          </p>
                        )}
                        {item.contributions.length > 0 && (
                          <details className="rounded-md border px-3 py-2">
                            <summary className="cursor-pointer text-xs font-medium">Ver {item.contributions.length} oportunidades e premissas</summary>
                            <div className="mt-2 space-y-1">
                              {item.contributions.map((contribution) => (
                                <p key={contribution.dealId} className="text-xs text-brand-muted">
                                  <a className="text-brand-primary underline" href={`/crm/deals/${contribution.dealId}`}>{contribution.title}</a>
                                  {` · ${amount(contribution.amount, item.currencyCode)} · `}
                                  {contribution.probability === null
                                    ? "fora da previsão ponderada: probabilidade da etapa não configurada"
                                    : `probabilidade da etapa ${contribution.stageName ?? "sem nome"}: ${(Number(contribution.probability) * 100).toFixed(1)}%`}
                                  {` · ${contribution.category}`}
                                </p>
                              ))}
                            </div>
                          </details>
                        )}
                        <div className="w-full bg-brand-surface rounded-full h-2">
                          <div
                            className="bg-green-600 h-2 rounded-full"
                            style={{
                              width: `${
                                forecast.length > 0
                                  ? ((item.weighted ? Number(item.weighted) : 0) / Math.max(...forecast.map((f) => f.weighted ? Number(f.weighted) : 0), 1)) * 100
                                  : 0
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {forecastAccuracy && (
              <Card>
                <CardHeader>
                  <CardTitle>Precisão histórica da previsão</CardTitle>
                  <p className="text-sm text-brand-muted">WAPE e viés usam a receita realizada acumulada como denominador e só são calculados após 4 períodos comparáveis na mesma moeda e horizonte, com denominador maior que zero. Viés positivo indica previsão acima do realizado; a baseline depende de snapshots que contenham esse valor de referência.</p>
                </CardHeader>
                <CardContent className="grid gap-3 md:grid-cols-3">
                  {forecastAccuracy.length === 0 && <p className="text-sm text-brand-muted">Ainda não há períodos previstos e encerrados para avaliar. A precisão ficará disponível quando houver snapshots anteriores ao período e receita realizada comparável.</p>}
                  {forecastAccuracy.map((item) => (
                    <div key={`${item.horizonDays}-${item.currencyCode}`} className="rounded-lg border p-4">
                      <p className="text-sm font-medium">{item.horizonDays} dias · {item.currencyCode}</p>
                      <p className="mt-1 text-xs text-brand-muted">Receita realizada no denominador do WAPE: {amount(item.actualRevenueTotal, item.currencyCode)}</p>
                      {item.status === "READY" ? (
                        <>
                          <p className="mt-2 text-2xl font-semibold">WAPE {item.wape?.toFixed(1)}%</p>
                          <p className="text-sm text-brand-muted">Viés {item.bias?.toFixed(1)}% · histórico {item.sampleCount} períodos</p>
                          <p className="text-sm text-brand-muted">Baseline simples: {item.baselineWape == null ? "Histórico insuficiente para comparar" : `${item.baselineWape.toFixed(1)}% WAPE`}</p>
                        </>
                      ) : (
                        <p className="mt-2 text-sm text-brand-muted">
                          {item.status === "ZERO_ACTUALS" ? "Sem receita realizada para calcular erro." : `Histórico insuficiente (${item.sampleCount}/4 períodos).`}
                        </p>
                      )}
                      <p className="mt-2 text-xs text-brand-muted">Cobertura dos dados: {item.coverage == null ? "—" : `${(item.coverage * 100).toFixed(0)}%`}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {forecastHistory && (
              <Card>
                <CardHeader>
                  <CardTitle>Histórico e explicações de movimento</CardTitle>
                  <p className="text-sm text-brand-muted">Snapshots semanais preservam os valores e probabilidades usados em cada previsão.</p>
                </CardHeader>
                <CardContent className="space-y-4">
                  {forecastHistory.length === 0 && <p className="text-sm text-brand-muted">Nenhum snapshot de previsão foi capturado. O histórico aparecerá depois das primeiras capturas programadas.</p>}
                  {forecastHistory.length > 0 && <button className="rounded-md border px-3 py-2 text-sm" onClick={async () => {
                    const csv = await api.analytics.exportForecastHistoryCsv.fetch({ limit: 100 });
                    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
                    const link = document.createElement("a");
                    link.href = url;
                    link.download = "flowforge-historico-de-previsao.csv";
                    link.click();
                    URL.revokeObjectURL(url);
                  }}>Exportar comparação de previsão (CSV)</button>}
                  {forecastHistory.map((snapshot) => (
                    <div key={snapshot.id} className="rounded-lg border p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-medium">Capturado em {new Date(snapshot.capturedAt).toLocaleDateString("pt-BR", { timeZone: snapshot.timezone })} · {snapshot.horizonDays} dias · {snapshot.currencyCode}</p>
                          <p className="text-sm text-brand-muted">Período {new Date(snapshot.periodStart).toLocaleDateString("pt-BR", { timeZone: snapshot.timezone })} – {new Date(snapshot.periodEnd).toLocaleDateString("pt-BR", { timeZone: snapshot.timezone })} · cobertura {(snapshot.inputCoverage * 100).toFixed(0)}% · {snapshot.missingExpectedCloseCount} sem data e {snapshot.missingStageProbabilityCount} sem probabilidade</p>
                        </div>
                        <div className="text-right text-sm">
                          <p>Previsão ponderada: {amount(snapshot.weightedValue, snapshot.currencyCode)}</p>
                          <p className="text-brand-muted">Baseline: {amount(snapshot.baselineValue, snapshot.currencyCode)} · realizado: {snapshot.actualValue === null ? "em apuração" : amount(snapshot.actualValue, snapshot.currencyCode)}</p>
                        </div>
                      </div>
                      {snapshot.movements.length > 0 && (
                        <div className="mt-3 space-y-1 border-t pt-3">
                          <p className="text-xs font-semibold uppercase tracking-wide text-brand-muted">Mudanças desde o snapshot anterior do mesmo período</p>
                          {snapshot.movements.slice(0, 5).map((movement) => (
                            <p key={`${snapshot.id}-${movement.dealId}`} className="text-sm">
                              <a className="text-brand-primary underline" href={`/crm/deals/${movement.dealId}`}>{movement.title}</a>
                              <span className="text-brand-muted"> · {movement.change.replaceAll("_", " ")} · variação ponderada {amount(movement.weightedDelta, snapshot.currencyCode)}</span>
                            </p>
                          ))}
                        </div>
                      )}
                      {snapshot.entries.length > 0 && (
                        <details className="mt-3 border-t pt-3">
                          <summary className="cursor-pointer text-sm font-medium">Ver {snapshot.entries.length} oportunidades e premissas</summary>
                          <div className="mt-2 space-y-1">
                            {snapshot.entries.slice(0, 20).map((entry) => (
                              <p key={`${snapshot.id}-${entry.dealId}`} className="text-sm text-brand-muted">
                                <a className="text-brand-primary underline" href={`/crm/deals/${entry.dealId}`}>{entry.title}</a>
                                {` · ${amount(entry.amount, snapshot.currencyCode)} × ${entry.stageProbability ?? "sem probabilidade"} · ${entry.category}`}
                              </p>
                            ))}
                          </div>
                        </details>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {cohortMetrics && (
              <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
                <Card>
                  <CardHeader>
                    <CardTitle>Ciclo de vendas</CardTitle>
                    <p className="text-sm text-brand-muted">Tempo entre criação ou reabertura e um desfecho fechado.</p>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 gap-3">
                      <div><p className="text-xs text-brand-muted">Mediana</p><p className="text-2xl font-semibold">{cohortMetrics.salesCycle.medianDays == null ? "—" : `${cohortMetrics.salesCycle.medianDays.toFixed(0)} dias`}</p></div>
                      <div><p className="text-xs text-brand-muted">P90</p><p className="text-2xl font-semibold">{cohortMetrics.salesCycle.percentile90Days == null ? "—" : `${cohortMetrics.salesCycle.percentile90Days.toFixed(0)} dias`}</p></div>
                    </div>
                    <p className="mt-3 text-sm text-brand-muted">{cohortMetrics.salesCycle.cycleCount} ciclos concluídos · {cohortMetrics.salesCycle.immatureOpenDeals} negócios abertos ainda sem desfecho</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle>Conversão por coorte de criação</CardTitle>
                    <p className="text-sm text-brand-muted">Cada mês usa leads criados naquele mês e conversões registradas nos primeiros 30 dias.</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="space-y-1 text-sm">Coortes desde<input className="w-full rounded-md border bg-background px-3 py-2" type="date" value={cohortStart} onChange={(event) => setCohortStart(event.target.value)} /></label>
                      <label className="space-y-1 text-sm">Coortes até<input className="w-full rounded-md border bg-background px-3 py-2" type="date" value={cohortEnd} onChange={(event) => setCohortEnd(event.target.value)} /></label>
                    </div>
                    <p className="text-xs text-brand-muted">Janela: {cohortMetrics.definition.observationWindowDays} dias; fuso {cohortMetrics.definition.timezone}.</p>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {cohortMetrics.conversionCohorts.slice(-12).map((cohort) => (
                      <div key={cohort.cohortMonth} className="flex items-center justify-between gap-3 border-b pb-2 text-sm last:border-0">
                        <span>{cohort.cohortMonth} · {cohort.leadCount} leads</span>
                        <span className="text-right">{cohort.conversionRate30Days == null ? "Coorte imatura" : `${cohort.conversionRate30Days.toFixed(1)}% (${cohort.convertedWithin30Days})`}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </div>
            )}

            {operationalMetrics && (
              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>Cobertura e qualidade do pipeline</CardTitle>
                    <p className="text-sm text-brand-muted">Período do tenant: {new Date(operationalMetrics.periodStart).toLocaleDateString("pt-BR", { timeZone: operationalMetrics.timezone })} – {new Date(operationalMetrics.periodEnd).toLocaleDateString("pt-BR", { timeZone: operationalMetrics.timezone })}.</p>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {operationalMetrics.pipelineCoverage.map((item) => (
                      <div key={`${item.scope}-${item.scopeId ?? "tenant"}-${item.currencyCode}`} className="flex justify-between gap-3 border-b pb-2 text-sm">
                        <span>{item.scope === "TENANT" ? "Tenant" : item.scope === "PIPELINE" ? revenueSetup.data?.pipelines.find((pipeline) => pipeline.id === item.scopeId)?.name ?? "Pipeline" : item.scope === "OWNER" ? revenueSetup.data?.users.find((user) => user.id === item.scopeId)?.name ?? "Responsável" : revenueSetup.data?.groups.find((group) => group.id === item.scopeId)?.name ?? "Equipe"} · {item.currencyCode} · oportunidades elegíveis {amount(item.eligibleValue, item.currencyCode)}</span>
                        <span>{item.coverageRatio == null ? <>{item.status === "NO_TARGET" ? "Meta não configurada" : "Cobertura indisponível"} · <Link className="underline" href="/settings/revenue">Cadastrar meta</Link></> : `${item.coverageRatio.toFixed(2)}× de ${amount(item.targetValue, item.currencyCode)}`}</span>
                      </div>
                    ))}
                    {operationalMetrics.pipelineCoverage.length === 0 && <p className="text-sm text-brand-muted">Sem valores com moeda resolvida neste período.</p>}
                    <div className="grid grid-cols-2 gap-3 border-t pt-3 text-sm">
                      <p>{operationalMetrics.missingNextActivity.missingCount} de {operationalMetrics.missingNextActivity.openDeals} negócios sem próxima atividade ({operationalMetrics.missingNextActivity.missingRate?.toFixed(0) ?? "—"}%)</p>
                      <p>{operationalMetrics.closeDateSlippage.movedLater} datas adiadas no último ano · média {operationalMetrics.closeDateSlippage.averageDaysSlipped?.toFixed(0) ?? "—"} dias</p>
                    </div>
                    <p className="border-t pt-3 text-xs text-brand-muted">Dados incompletos: {operationalMetrics.dataQuality.missingExpectedCloseDate} sem previsão de fechamento, {operationalMetrics.dataQuality.missingCurrency} sem moeda, {operationalMetrics.dataQuality.missingStage} sem etapa e {operationalMetrics.dataQuality.missingStageProbability} sem probabilidade configurada.</p>
                    {dataQualityRecords && <details className="border-t pt-3">
                      <summary className="cursor-pointer text-sm font-medium">Revisar oportunidades incompletas ({dataQualityRecords.total})</summary>
                      <div className="mt-2 max-h-64 space-y-2 overflow-auto text-sm">
                        {dataQualityRecords.records.map((record) => <p key={record.id} className="border-b pb-2 last:border-0"><a className="font-medium text-brand-primary underline" href={`/crm/deals/${record.id}`}>{record.title}</a><span className="text-brand-muted"> · {record.reasons.join(", ").replaceAll("_", " ")}</span></p>)}
                        {dataQualityRecords.total > dataQualityRecords.limit && <p className="text-xs text-brand-muted">Mostrando {dataQualityRecords.limit} de {dataQualityRecords.total}. Corrija registros e atualize a lista para ver os próximos.</p>}
                      </div>
                    </details>}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle>Conversão e envelhecimento por etapa</CardTitle>
                    <p className="text-sm text-brand-muted">Conversão é a proporção entre saídas para outra etapa e entradas registradas.</p>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {operationalMetrics.stagePerformance.map((stage) => (
                      <div key={stage.stageId} className="rounded border p-3">
                        <div className="flex justify-between gap-3 text-sm font-medium"><span>{stage.stage}</span><span>{stage.conversionRate == null ? "Sem entradas" : `${stage.conversionRate.toFixed(1)}%`}</span></div>
                        <p className="mt-1 text-xs text-brand-muted">{stage.entries} entradas · idade média {stage.averageAgeDays?.toFixed(1) ?? "—"} dias · {stage.overdueDeals} acima do limite {stage.agingThresholdDays == null ? "não definido" : `${stage.agingThresholdDays} dias`}</p>
                      </div>
                    ))}
                    {operationalMetrics.stagePerformance.length === 0 && <p className="text-sm text-brand-muted">Nenhuma movimentação de etapa registrada.</p>}
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
