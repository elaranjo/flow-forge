"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getSession } from "next-auth/react";
import { ArrowLeft, Upload } from "lucide-react";
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Label } from "@flowforge/ui";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { getApiBaseUrl } from "@/lib/env";
import { trpc } from "@/lib/trpc";

type ImportField = "title" | "value" | "currencyCode" | "status" | "expectedCloseAt" | "closedAt" | "ownerId" | "pipelineStageId" | "leadId" | "companyId" | "contactId" | "forecastCategory";
type PreviewRow = { id: string; lineNumber: number; mappedValues: Record<string, unknown>; status: "READY" | "INVALID" | "PROCESSING" | "APPLIED"; error: string | null; warnings: string[]; candidates: Array<{ id: string; title: string; status: string; value: string; currencyCode: string | null; ownerId: string | null; pipelineStageId: string | null; closedAt: string | null }> };
type Preview = { batchId: string; totalRows: number; validRows: number; invalidRows: number; rows: PreviewRow[] };
type Decision = { decision: "" | "CREATE" | "IGNORE" | "UPDATE"; targetDealId?: string };
type ImpactBucket = { period: string | null; currencyCode: string | null; included: number; excluded: number; total: number; includedValue: string | null; weightedValue: string | null };
type ImportImpact = {
  timezone: string;
  population: { appliedRecords: number; excludedImportRows: number };
  pipelineByCurrency: ImpactBucket[];
  forecast: { definition: string; included: number; excluded: number; total: number; excludedReasons: Array<{ reason: string; count: number }>; byPeriodAndCurrency: ImpactBucket[] };
  closedOutcomes: { definition: string; included: number; excluded: number; total: number; excludedReasons: Array<{ reason: string; count: number }>; byClosePeriodAndCurrency: ImpactBucket[] };
  ownerPerformance: { definition: string; byCurrency: ImpactBucket[] };
  note: string;
};
type ImportResult = { totalRows: number; created: number; updated: number; ignored: number; failed: number; rows: Array<{ rowId: string; lineNumber: number; decision: string | null; status: string; dealId?: string; error?: string; closeDateState?: string }>; impact: ImportImpact };

const fields: Array<[ImportField, string]> = [
  ["title", "Título"], ["value", "Valor"], ["currencyCode", "Moeda ISO"], ["status", "Status"],
  ["expectedCloseAt", "Data prevista"], ["closedAt", "Data de fechamento original"], ["ownerId", "Responsável (ID)"],
  ["pipelineStageId", "Etapa (ID)"], ["leadId", "Lead (ID)"], ["companyId", "Empresa (ID)"],
  ["contactId", "Contato (ID)"], ["forecastCategory", "Categoria da previsão"],
];

function splitCsvHeader(line: string, delimiter: string): string[] {
  const output: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') { value += '"'; index += 1; }
      else quoted = !quoted;
    } else if (char === delimiter && !quoted) { output.push(value.trim()); value = ""; }
    else value += char;
  }
  output.push(value.trim());
  return output;
}

function readHeaders(file: File): Promise<string[]> {
  return file.slice(0, 64 * 1024).text().then((text) => {
    const firstLine = text.replace(/^\uFEFF/, "").split(/\r?\n/, 1)[0] ?? "";
    return [",", ";", "\t"].map((delimiter) => splitCsvHeader(firstLine, delimiter)).sort((a, b) => b.length - a.length)[0] ?? [];
  });
}

export default function DealImportPage() {
  const [batchId, setBatchId] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, ImportField | "">>({});
  const [attestCloseDate, setAttestCloseDate] = useState(false);
  const [sourceName, setSourceName] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [result, setResult] = useState<ImportResult | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const utils = trpc.useUtils();

  useEffect(() => {
    setBatchId(new URLSearchParams(window.location.search).get("batchId"));
  }, []);

  useEffect(() => {
    if (!batchId) return;
    let cancelled = false;
    void (async () => {
      setBusy(true);
      setMessage("");
      try {
        const session = await getSession();
        if (!session?.accessToken) throw new Error("Sua sessão expirou. Entre novamente.");
        const response = await fetch(`${getApiBaseUrl()}/deals/import/${encodeURIComponent(batchId)}`, {
          headers: { Authorization: `Bearer ${session.accessToken}` },
        });
        const body = await response.json();
        if (!response.ok) throw new Error(Array.isArray(body.message) ? body.message.join(" ") : body.message ?? "Não foi possível carregar o resumo.");
        if (!cancelled) setResult(body as ImportResult);
      } catch (error) {
        if (!cancelled) setMessage(error instanceof Error ? error.message : "Não foi possível carregar o resumo.");
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => { cancelled = true; };
  }, [batchId]);

  const allDecisionsChosen = useMemo(() => !!preview && preview.rows.filter((row) => row.status === "READY").every((row) => {
    const choice = decisions[row.id];
    return !!choice?.decision && (choice.decision !== "UPDATE" || !!choice.targetDealId);
  }), [preview, decisions]);

  async function selectFile(nextFile: File | null) {
    setFile(nextFile);
    setPreview(null);
    setResult(null);
    setMessage("");
    if (!nextFile) { setHeaders([]); setMapping({}); return; }
    try {
      const nextHeaders = await readHeaders(nextFile);
      setHeaders(nextHeaders);
      setMapping(Object.fromEntries(nextHeaders.map((header) => {
        const key = header.trim().toLowerCase();
        const aliases: Record<string, ImportField> = {
          title: "title", oportunidade: "title", deal: "title", negócio: "title", nome: "title",
          value: "value", valor: "value", amount: "value", currency: "currencyCode", moeda: "currencyCode",
          currencycode: "currencyCode", status: "status", expectedcloseat: "expectedCloseAt", data_prevista: "expectedCloseAt",
          closedat: "closedAt", data_fechamento: "closedAt", ownerid: "ownerId", responsavel_id: "ownerId",
          pipelinestageid: "pipelineStageId", etapa_id: "pipelineStageId", leadid: "leadId", companyid: "companyId",
          contactid: "contactId", forecastcategory: "forecastCategory",
        };
        return [header, aliases[key] ?? ""];
      })));
    } catch { setMessage("Não consegui ler o cabeçalho. Confira se o arquivo CSV é válido."); }
  }

  async function requestPreview() {
    if (!file) return;
    if (attestCloseDate && !sourceName.trim()) { setMessage("Informe o sistema de origem antes de confirmar a confiabilidade das datas."); return; }
    setBusy(true); setMessage("");
    try {
      const session = await getSession();
      if (!session?.accessToken) throw new Error("Sua sessão expirou. Entre novamente.");
      const form = new FormData();
      form.append("file", file);
      form.append("mapping", JSON.stringify(Object.fromEntries(Object.entries(mapping).filter(([, target]) => !!target))));
      form.append("closeDateSourceAttested", String(attestCloseDate));
      form.append("closeDateSourceName", sourceName);
      const response = await fetch(`${getApiBaseUrl()}/deals/import/preview`, {
        method: "POST", headers: { Authorization: `Bearer ${session.accessToken}`, "Idempotency-Key": crypto.randomUUID() }, body: form,
      });
      const body = await response.json();
      if (!response.ok) throw new Error(Array.isArray(body.message) ? body.message.join(" ") : body.message ?? "Não foi possível analisar o CSV.");
      const value = body as Preview;
      setPreview(value);
      setDecisions(Object.fromEntries(value.rows.filter((row) => row.status === "READY").map((row) => [row.id, { decision: "" as const }])));
      setResult(null);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível analisar o CSV."); }
    finally { setBusy(false); }
  }

  async function confirmImport() {
    if (!preview) return;
    setBusy(true); setMessage("");
    try {
      const session = await getSession();
      if (!session?.accessToken) throw new Error("Sua sessão expirou. Entre novamente.");
      const response = await fetch(`${getApiBaseUrl()}/deals/import/confirm`, {
        method: "POST", headers: { Authorization: `Bearer ${session.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ batchId: preview.batchId, decisions: preview.rows.filter((row) => row.status === "READY").map((row) => ({ rowId: row.id, decision: decisions[row.id].decision, targetDealId: decisions[row.id].targetDealId })) }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(Array.isArray(body.message) ? body.message.join(" ") : body.message ?? "Não foi possível concluir a importação.");
      setResult(body as ImportResult);
      await Promise.all([utils.deals.filter.invalidate(), utils.analytics.getDataQualityRecords.invalidate()]);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível concluir a importação."); }
    finally { setBusy(false); }
  }

  return <ProtectedRoute>
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" asChild aria-label="Voltar para oportunidades"><Link href="/crm/deals"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <div><h1 className="text-2xl font-bold">Importar oportunidades</h1><p className="text-sm text-brand-muted">Confira os dados e as datas de origem antes de alterar os indicadores.</p></div>
      </div>

      {!preview && !batchId && <Card><CardHeader><CardTitle>Arquivo e mapeamento</CardTitle></CardHeader><CardContent className="space-y-5">
        <div className="space-y-2"><Label htmlFor="deal-csv">Arquivo CSV</Label><Input id="deal-csv" type="file" accept=".csv,text/csv" onChange={(event) => void selectFile(event.target.files?.[0] ?? null)} /></div>
        {!!headers.length && <div className="grid gap-3 sm:grid-cols-2">
          {headers.map((header) => <div key={header} className="space-y-2"><Label htmlFor={`map-${header}`}>{header}</Label><select id={`map-${header}`} className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={mapping[header] ?? ""} onChange={(event) => setMapping((current) => ({ ...current, [header]: event.target.value as ImportField | "" }))}><option value="">Ignorar coluna</option>{fields.map(([field, label]) => <option key={field} value={field}>{label}</option>)}</select></div>)}
        </div>}
        <div className="rounded-md border p-4 text-sm">
          <label className="flex items-start gap-2"><input type="checkbox" checked={attestCloseDate} onChange={(event) => setAttestCloseDate(event.target.checked)} /><span>Confirmo que a coluna mapeada para data de fechamento contém a data original registrada no sistema de origem.</span></label>
          {attestCloseDate && <div className="mt-3 max-w-md space-y-2"><Label htmlFor="close-date-source">Sistema de origem</Label><Input id="close-date-source" value={sourceName} onChange={(event) => setSourceName(event.target.value)} placeholder="Ex.: CRM anterior" maxLength={120} /></div>}
          <p className="mt-3 text-brand-muted">Sem essa confirmação e sem data na linha, uma oportunidade WON/LOST permanece fora dos indicadores por período até correção. Nenhuma previsão histórica será criada.</p>
        </div>
        <Button disabled={!file || busy} onClick={() => void requestPreview()}><Upload className="mr-2 h-4 w-4" />{busy ? "Analisando…" : "Gerar prévia"}</Button>
      </CardContent></Card>}

      {preview && <>
        <Card><CardContent className="flex flex-wrap gap-x-6 gap-y-2 py-4 text-sm"><span>{preview.totalRows} linhas</span><span className="text-green-700">{preview.validRows} válidas</span><span className="text-red-700">{preview.invalidRows} inválidas</span><span>A prévia expira em 24 horas</span></CardContent></Card>
        <div className="space-y-3">{preview.rows.map((row) => <Card key={row.id}><CardContent className="grid gap-4 py-4 md:grid-cols-[1fr_260px]">
          <div><div className="font-medium">Linha {row.lineNumber}: {String(row.mappedValues.title ?? "(sem título)")}</div><div className="text-sm text-brand-muted">{String(row.mappedValues.value ?? "0")} {String(row.mappedValues.currencyCode ?? "sem moeda")} · {String(row.mappedValues.status ?? "QUALIFIED")}</div>
            {row.status === "PROCESSING" && <p className="mt-2 text-sm text-amber-700">Esta linha está sendo processada. Atualize a prévia em alguns minutos para conferir o resultado.</p>}
            {row.status === "APPLIED" && <p className="mt-2 text-sm text-green-700">Esta linha já foi aplicada.</p>}
            {row.error && <p className="mt-2 text-sm text-red-700">{row.error}</p>}
            {row.warnings.includes("CLOSED_DATE_UNVERIFIED") && <p className="mt-2 text-sm text-amber-700">Data original ausente ou sem confirmação; não entrará em métricas por período até correção.</p>}
            {row.candidates.length > 0 && <p className="mt-2 text-sm text-amber-700">Encontradas {row.candidates.length} oportunidades com título correspondente. Escolha explicitamente atualizar, ignorar ou criar duplicada.</p>}
          </div>
          {row.status === "READY" && <div className="space-y-2"><Label htmlFor={`decision-${row.id}`}>Decisão</Label><select id={`decision-${row.id}`} className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={decisions[row.id]?.decision ?? ""} onChange={(event) => setDecisions((current) => ({ ...current, [row.id]: { decision: event.target.value as Decision["decision"], targetDealId: undefined } }))}><option value="">Escolha…</option><option value="CREATE">Criar nova oportunidade</option><option value="IGNORE">Ignorar linha</option>{row.candidates.length > 0 && <option value="UPDATE">Atualizar duplicidade</option>}</select>
            {decisions[row.id]?.decision === "UPDATE" && <><Label htmlFor={`target-${row.id}`}>Oportunidade a atualizar</Label><select id={`target-${row.id}`} className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={decisions[row.id]?.targetDealId ?? ""} onChange={(event) => setDecisions((current) => ({ ...current, [row.id]: { ...current[row.id], targetDealId: event.target.value } }))}><option value="">Escolha…</option>{row.candidates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.title} · {candidate.status}</option>)}</select></>}
          </div>}
        </CardContent></Card>)}</div>
        <div className="flex gap-3"><Button variant="outline" onClick={() => { setPreview(null); setDecisions({}); }}>Voltar ao mapeamento</Button><Button disabled={!allDecisionsChosen || busy} onClick={() => void confirmImport()}>{busy ? "Importando…" : "Confirmar decisões"}</Button></div>
      </>}

      {batchId && busy && <Card><CardContent className="py-5 text-sm text-brand-muted">Atualizando resumo da importação…</CardContent></Card>}
      {result && <Card><CardHeader><CardTitle>Resumo atualizado da importação</CardTitle></CardHeader><CardContent className="space-y-3 text-sm">
        <p>{result.created} criadas · {result.updated} atualizadas · {result.ignored} ignoradas · {result.failed} com erro</p>
        <div className="grid gap-4 rounded-md border p-4 md:grid-cols-2">
          <section className="space-y-2"><h2 className="font-semibold">Previsão de oportunidades abertas</h2><p>{result.impact.forecast.included} de {result.impact.forecast.total} incluídas · {result.impact.forecast.excluded} excluídas · fuso {result.impact.timezone}</p><p className="text-xs text-brand-muted">{result.impact.forecast.definition}</p>
            {result.impact.forecast.byPeriodAndCurrency.map((bucket, index) => <p key={`forecast-${index}`}>{bucket.period ?? "Sem período"} · {bucket.currencyCode ?? "Sem moeda"}: {bucket.included} de {bucket.total} incluídas, {bucket.excluded} excluídas{bucket.weightedValue ? ` · ponderado ${bucket.weightedValue}` : ""}</p>)}
            {!!result.impact.forecast.excludedReasons.length && <p className="text-xs text-brand-muted">Exclusões: {result.impact.forecast.excludedReasons.map((item) => `${item.reason.replaceAll("_", " ")}: ${item.count}`).join(" · ")}</p>}
          </section>
          <section className="space-y-2"><h2 className="font-semibold">Fechamentos históricos</h2><p>{result.impact.closedOutcomes.included} de {result.impact.closedOutcomes.total} incluídos · {result.impact.closedOutcomes.excluded} excluídos</p><p className="text-xs text-brand-muted">{result.impact.closedOutcomes.definition}</p>
            {result.impact.closedOutcomes.byClosePeriodAndCurrency.map((bucket, index) => <p key={`closed-${index}`}>{bucket.period ?? "Data pendente"} · {bucket.currencyCode ?? "Sem moeda"}: {bucket.included} de {bucket.total} incluídos, {bucket.excluded} excluídos{bucket.includedValue ? ` · valor ${bucket.includedValue}` : ""}</p>)}
            {!!result.impact.closedOutcomes.excludedReasons.length && <p className="text-xs text-brand-muted">Exclusões: {result.impact.closedOutcomes.excludedReasons.map((item) => `${item.reason.replaceAll("_", " ")}: ${item.count}`).join(" · ")}</p>}
          </section>
          <section className="space-y-2"><h2 className="font-semibold">Pipeline por moeda</h2>{result.impact.pipelineByCurrency.map((bucket, index) => <p key={`pipeline-${index}`}>{bucket.currencyCode ?? "Sem moeda"}: {bucket.included} de {bucket.total} oportunidades · {bucket.includedValue ?? "valor indisponível"}</p>)}</section>
          <section className="space-y-2"><h2 className="font-semibold">Oportunidades com responsável</h2><p className="text-xs text-brand-muted">{result.impact.ownerPerformance.definition}</p>{result.impact.ownerPerformance.byCurrency.map((bucket, index) => <p key={`owner-${index}`}>{bucket.currencyCode ?? "Sem moeda"}: {bucket.included} atribuídas{bucket.includedValue ? ` · ${bucket.includedValue}` : ""}</p>)}</section>
        </div>
        <p className="text-xs text-brand-muted">{result.impact.note}</p>
        {result.rows.map((row) => <div key={row.rowId} className="flex flex-wrap items-center gap-2 border-b py-2 last:border-0"><span>Linha {row.lineNumber}</span><span>{row.status === "APPLIED" ? "Aplicada" : row.status === "REJECTED" ? "Rejeitada" : "Falhou"}</span>{row.closeDateState === "MISSING_UNVERIFIED_CLOSE_DATE" && <span className="text-amber-700">Data histórica precisa de confirmação</span>}{row.dealId && <Link className="font-medium text-brand-primary underline" href={`/crm/deals/${row.dealId}`}>Abrir oportunidade</Link>}{row.error && <span className="text-red-700">{row.error}</span>}</div>)}
      </CardContent></Card>}
      {message && <p role="status" className="rounded-md border p-3 text-sm">{message}</p>}
    </main>
  </ProtectedRoute>;
}
