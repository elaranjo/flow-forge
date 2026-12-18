"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Button, Input, Label, useToast } from "@flowforge/ui";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { trpc } from "@/lib/trpc";
import { formatCurrencyDecimal } from "@/lib/format-currency";

const today = new Date();
const firstOfNextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
const firstOfFollowingMonth = new Date(today.getFullYear(), today.getMonth() + 2, 1);
const isoDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export default function RevenueSettingsPage() {
  const { toast } = useToast();
  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.analytics.getRevenueSetup.useQuery();
  const [timezone, setTimezone] = useState("America/Sao_Paulo");
  const [currencyCode, setCurrencyCode] = useState("BRL");
  const [scope, setScope] = useState<"TENANT" | "PIPELINE" | "OWNER" | "TEAM">("TENANT");
  const [pipelineId, setPipelineId] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [groupId, setGroupId] = useState("");
  const [amount, setAmount] = useState("");
  const [targetCurrency, setTargetCurrency] = useState("BRL");
  const [periodStart, setPeriodStart] = useState(isoDate(firstOfNextMonth));
  const [periodEnd, setPeriodEnd] = useState(isoDate(firstOfFollowingMonth));

  useEffect(() => {
    if (!data) return;
    setTimezone(data.reportingTimezone);
    setCurrencyCode(data.defaultCurrencyCode ?? "");
    setTargetCurrency(data.defaultCurrencyCode ?? "BRL");
  }, [data]);

  const updateSettings = trpc.analytics.updateRevenueSettings.useMutation({
    onSuccess: () => {
      utils.analytics.getRevenueSetup.invalidate();
      toast({ variant: "success", title: "Configuração salva", description: "Fuso e moeda padrão atualizados." });
    },
    onError: (error) => toast({ variant: "error", title: "Não foi possível salvar", description: error.message }),
  });
  const resolveLegacy = trpc.analytics.resolveLegacyDealCurrency.useMutation({
    onSuccess: (result) => {
      utils.analytics.getRevenueSetup.invalidate();
      toast({ variant: "success", title: "Moeda resolvida", description: `${result.resolved} negócios receberam ${result.currencyCode}.` });
    },
    onError: (error) => toast({ variant: "error", title: "Não foi possível resolver", description: error.message }),
  });
  const updateTarget = trpc.analytics.upsertRevenueTarget.useMutation({
    onSuccess: () => {
      utils.analytics.getRevenueSetup.invalidate();
      setAmount("");
      toast({ variant: "success", title: "Meta registrada", description: "A versão anterior foi preservada no histórico." });
    },
    onError: (error) => toast({ variant: "error", title: "Não foi possível registrar a meta", description: error.message }),
  });

  const handleResolveLegacy = () => {
    if (!currencyCode || !window.confirm(`Atribuir ${currencyCode} a todos os negócios legados sem moeda? Essa ação não altera eventos históricos já registrados.`)) return;
    resolveLegacy.mutate({ currencyCode, confirmLegacyResolution: true });
  };

  const handleTargetSave = () => {
    updateTarget.mutate({
      scope,
      ...(scope === "PIPELINE" ? { pipelineId } : {}),
      ...(scope === "OWNER" ? { ownerId } : {}),
      ...(scope === "TEAM" ? { groupId } : {}),
      periodStart: new Date(`${periodStart}T00:00:00.000Z`),
      periodEnd: new Date(`${periodEnd}T00:00:00.000Z`),
      amount,
      currencyCode: targetCurrency,
    });
  };

  return (
    <ProtectedRoute>
      <main className="mx-auto max-w-5xl space-y-6 p-6">
        <div>
          <h1 className="text-2xl font-semibold">Receita e previsão</h1>
          <p className="text-sm text-brand-muted">Defina o calendário dos relatórios, resolva valores antigos explicitamente e mantenha metas com histórico.</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Configuração do tenant</CardTitle>
            <CardDescription>Definir a moeda padrão não altera negócios antigos até você confirmar a resolução abaixo.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="reporting-timezone">Fuso IANA de relatórios</Label>
              <Input id="reporting-timezone" value={timezone} onChange={(event) => setTimezone(event.target.value)} placeholder="America/Sao_Paulo" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="default-currency">Moeda padrão (ISO 4217)</Label>
              <Input id="default-currency" value={currencyCode} onChange={(event) => setCurrencyCode(event.target.value.toUpperCase())} placeholder="BRL" maxLength={3} />
            </div>
            <div className="flex flex-wrap gap-2 md:col-span-2">
              <Button onClick={() => updateSettings.mutate({ reportingTimezone: timezone, defaultCurrencyCode: currencyCode || null })} disabled={isLoading || updateSettings.isPending}>
                Salvar configuração
              </Button>
              <Button variant="outline" onClick={handleResolveLegacy} disabled={!currencyCode || resolveLegacy.isPending}>
                Resolver negócios sem moeda…
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Meta de receita</CardTitle>
            <CardDescription>Metas novas encerram a versão ativa equivalente e mantêm o registro anterior para auditoria.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="target-scope">Escopo</Label>
              <select id="target-scope" value={scope} onChange={(event) => setScope(event.target.value as typeof scope)} className="h-10 w-full rounded border bg-background px-3 text-sm">
                <option value="TENANT">Tenant</option>
                <option value="PIPELINE">Pipeline</option>
                <option value="OWNER">Responsável</option>
                <option value="TEAM">Equipe</option>
              </select>
            </div>
            {scope === "PIPELINE" && (
              <div className="space-y-2"><Label htmlFor="target-pipeline">Pipeline</Label><select id="target-pipeline" value={pipelineId} onChange={(event) => setPipelineId(event.target.value)} className="h-10 w-full rounded border bg-background px-3 text-sm"><option value="">Selecione</option>{data?.pipelines.map((pipeline) => <option key={pipeline.id} value={pipeline.id}>{pipeline.name}</option>)}</select></div>
            )}
            {scope === "OWNER" && (
              <div className="space-y-2"><Label htmlFor="target-owner">Responsável</Label><select id="target-owner" value={ownerId} onChange={(event) => setOwnerId(event.target.value)} className="h-10 w-full rounded border bg-background px-3 text-sm"><option value="">Selecione</option>{data?.users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select></div>
            )}
            {scope === "TEAM" && (
              <div className="space-y-2"><Label htmlFor="target-team">Equipe</Label><select id="target-team" value={groupId} onChange={(event) => setGroupId(event.target.value)} className="h-10 w-full rounded border bg-background px-3 text-sm"><option value="">Selecione</option>{data?.groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</select></div>
            )}
            <div className="space-y-2"><Label htmlFor="target-amount">Valor decimal</Label><Input id="target-amount" value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="125000.00" /></div>
            <div className="space-y-2"><Label htmlFor="target-currency">Moeda</Label><Input id="target-currency" value={targetCurrency} onChange={(event) => setTargetCurrency(event.target.value.toUpperCase())} maxLength={3} /></div>
            <div className="space-y-2"><Label htmlFor="period-start">Início do período</Label><Input id="period-start" type="date" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="period-end">Fim exclusivo do período</Label><Input id="period-end" type="date" value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} /></div>
            <Button className="md:col-span-2" onClick={handleTargetSave} disabled={updateTarget.isPending || !amount || !targetCurrency || periodStart >= periodEnd || (scope === "PIPELINE" && !pipelineId) || (scope === "OWNER" && !ownerId) || (scope === "TEAM" && !groupId)}>
              Salvar meta
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Metas ativas</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {(data?.targets ?? []).length === 0 ? <p className="text-sm text-brand-muted">Nenhuma meta ativa para exibir.</p> : data?.targets.map((target) => (
              <div key={target.id} className="flex flex-wrap justify-between gap-2 border-b py-2 text-sm last:border-0">
                <span>{target.scope} · {new Date(target.periodStart).toLocaleDateString("pt-BR", { timeZone: "UTC" })} – {new Date(target.periodEnd).toLocaleDateString("pt-BR", { timeZone: "UTC" })}</span>
                <strong>{formatCurrencyDecimal(target.amount, target.currencyCode)}</strong>
              </div>
            ))}
          </CardContent>
        </Card>
      </main>
    </ProtectedRoute>
  );
}
