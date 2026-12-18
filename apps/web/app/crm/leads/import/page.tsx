"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { getSession } from "next-auth/react";
import { ArrowLeft, Upload } from "lucide-react";
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@flowforge/ui";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { getApiBaseUrl } from "@/lib/env";
import { trpc } from "@/lib/trpc";
import { ImportMergeCustomFieldChoices } from "./import-merge-custom-field-choices";

type CsvCandidate = { id: string; name: string; email: string | null; company: string | null; status: string; score: number; ownerId: string | null; companyId: string | null; contactId: string | null; customFields: Record<string, string>; match: "EMAIL" | "NAME_COMPANY" };
type PreviewRow = { id: string; lineNumber: number; sourceValues: Record<string, string>; mappedValues: Record<string, unknown>; status: "READY" | "INVALID"; error: string | null; candidates: CsvCandidate[] };
type Preview = { batchId: string; totalRows: number; validRows: number; invalidRows: number; rows: PreviewRow[] };
type Decision = { action: "" | "CREATE" | "IGNORE" | "UPDATE" | "MERGE"; sourceLeadId?: string; targetLeadId?: string; fieldChoices?: Record<string, "SOURCE" | "TARGET">; customFieldChoices?: Record<string, "SOURCE" | "TARGET"> };
type ImportOutcome = { rowId: string; lineNumber: number; decision: string | null; status: string; leadId?: string; error?: string; ownerId?: string | null; assignmentStatus?: "ASSIGNED" | "UNASSIGNED" | "PRESERVED" };
type LeadImportImpact = { timezone: string; leadConversion: { definition: string; includedInTotalLeads: number; excludedImportRows: number; currencyDimension: string; byCreationPeriod: Array<{ period: string; created: number; converted: number }> }; ownerPerformance: { definition: string; assignedLeadCount: number; withoutOwner: number; byOwnerId: Array<{ ownerId: string; leadCount: number }> }; updatedOrMergedExistingLeads: number; note: string };

const standardFields = [
  ["name", "Nome"], ["email", "E-mail"], ["company", "Empresa"], ["status", "Status"], ["score", "Pontuação"], ["ownerId", "Responsável (ID)"],
] as const;
const mergeFields = [["name", "Nome"], ["email", "E-mail"], ["company", "Empresa"], ["status", "Status"], ["score", "Pontuação"], ["ownerId", "Responsável"], ["companyId", "Empresa vinculada"], ["contactId", "Contato vinculado"]] as const;

function splitHeader(line: string, delimiter: string): string[] {
  const values: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') { value += '"'; index += 1; }
      else quoted = !quoted;
    } else if (char === delimiter && !quoted) { values.push(value.trim()); value = ""; }
    else value += char;
  }
  values.push(value.trim());
  return values;
}

function readHeaders(file: File): Promise<string[]> {
  return file.slice(0, 64 * 1024).text().then((text) => {
    const firstLine = text.replace(/^\uFEFF/, "").split(/\r?\n/, 1)[0] ?? "";
    const delimiters = [",", ";", "\t"];
    const delimiter = delimiters.map((candidate) => [candidate, splitHeader(firstLine, candidate).length]).sort((a, b) => Number(b[1]) - Number(a[1]))[0][0] as string;
    return splitHeader(firstLine, delimiter);
  });
}

export default function LeadImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<Preview | null>(null);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [message, setMessage] = useState("");
  const [resultRows, setResultRows] = useState<ImportOutcome[]>([]);
  const [importImpact, setImportImpact] = useState<LeadImportImpact | null>(null);
  const [customMergeReady, setCustomMergeReady] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const { data: existingLeads = [] } = trpc.leads.list.useQuery();
  const { data: definitions = [] } = trpc.customFields.listDefinitions.useQuery();
  const confirmImport = trpc.leads.confirmImport.useMutation();
  const customLeadFields = definitions.filter((field: any) => field.entityType === "LEAD");

  const allDecisionsChosen = useMemo(() => !!preview && preview.rows.filter((row) => row.status === "READY").every((row) => {
    const decision = decisions[row.id];
    if (!decision?.action) return false;
    if (decision.action === "UPDATE") return !!decision.targetLeadId;
    if (decision.action === "MERGE") {
      const sourceId = decision.sourceLeadId ?? row.candidates[0]?.id;
      const source = row.candidates.find((candidate) => candidate.id === sourceId);
      const target = existingLeads.find((lead) => lead.id === decision.targetLeadId);
      if (!source || !target || source.id === target.id) return false;
      return mergeFields.filter(([field]) => {
        const a = source[field];
        const b = (target as unknown as Record<string, unknown>)[field];
        return a !== null && a !== undefined && a !== "" && b !== null && b !== undefined && b !== "" && String(a) !== String(b);
      }).every(([field]) => !!decision.fieldChoices?.[field]) && !!customMergeReady[row.id];
    }
    return true;
  }), [preview, decisions, existingLeads, customMergeReady]);

  const handleCustomMergeReady = useCallback((rowId: string, ready: boolean) => {
    setCustomMergeReady((current) => current[rowId] === ready ? current : { ...current, [rowId]: ready });
  }, []);

  async function selectFile(nextFile: File | null) {
    setFile(nextFile);
    setPreview(null);
    setDecisions({});
    setMessage("");
    if (!nextFile) { setHeaders([]); setMapping({}); return; }
    try {
      const nextHeaders = await readHeaders(nextFile);
      setHeaders(nextHeaders);
      setMapping(Object.fromEntries(nextHeaders.map((header) => {
        const normalized = header.trim().toLowerCase();
        const aliases: Record<string, string> = { name: "name", nome: "name", email: "email", "e-mail": "email", company: "company", empresa: "company", status: "status", score: "score" };
        return [header, aliases[normalized] ?? ""];
      })));
    } catch {
      setMessage("Não consegui ler o cabeçalho. Confira se o arquivo é um CSV válido.");
    }
  }

  async function makePreview() {
    if (!file) return;
    setBusy(true);
    setMessage("");
    try {
      const session = await getSession();
      if (!session?.accessToken) throw new Error("Sua sessão expirou. Entre novamente.");
      const form = new FormData();
      form.append("file", file);
      form.append("mapping", JSON.stringify(Object.fromEntries(Object.entries(mapping).filter(([, field]) => !!field))));
      const response = await fetch(`${getApiBaseUrl()}/leads/import/preview`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.accessToken}`, "Idempotency-Key": crypto.randomUUID() },
        body: form,
      });
      const body = await response.json();
      if (!response.ok) throw new Error(Array.isArray(body.message) ? body.message.join(" ") : body.message ?? "Não foi possível gerar a prévia.");
      const result = body as Preview;
      setPreview(result);
      setCustomMergeReady({});
      setResultRows([]);
      setImportImpact(null);
      setDecisions(Object.fromEntries(result.rows.filter((row) => row.status === "READY").map((row) => [row.id, { action: "" as const }])));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível gerar a prévia.");
    } finally { setBusy(false); }
  }

  async function applyDecisions() {
    if (!preview) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await confirmImport.mutateAsync({
        batchId: preview.batchId,
        decisions: preview.rows.filter((row) => row.status === "READY").map((row) => ({
          rowId: row.id,
          decision: decisions[row.id].action as "CREATE" | "IGNORE" | "UPDATE" | "MERGE",
          sourceLeadId: decisions[row.id].sourceLeadId,
          targetLeadId: decisions[row.id].targetLeadId,
          fieldChoices: decisions[row.id].fieldChoices,
          customFieldChoices: decisions[row.id].customFieldChoices,
        })),
      });
      if (!result || typeof result !== "object" || !("created" in result)) throw new Error("Importação concluída, mas o servidor não retornou o resumo esperado.");
      const summary = result as { created: number; updated: number; merged: number; ignored: number; failed: number; rows?: ImportOutcome[]; impact: LeadImportImpact };
      setResultRows(summary.rows ?? []);
      setImportImpact(summary.impact);
      setMessage(`Importação concluída. Criados: ${summary.created}; atualizados: ${summary.updated}; mesclados: ${summary.merged}; ignorados: ${summary.ignored}; com erro: ${summary.failed}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível confirmar a importação.");
    } finally { setBusy(false); }
  }

  function updateDecision(rowId: string, changes: Partial<Decision>) {
    if ("action" in changes || "sourceLeadId" in changes || "targetLeadId" in changes) {
      setCustomMergeReady((current) => ({ ...current, [rowId]: false }));
    }
    setDecisions((current) => ({ ...current, [rowId]: { ...current[rowId], ...changes } }));
  }

  return <ProtectedRoute>
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" asChild aria-label="Voltar para leads"><Link href="/crm/leads"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <div><h1 className="text-2xl font-bold">Importar leads</h1><p className="text-sm text-brand-muted">Revise cada linha antes de alterar os dados do CRM.</p></div>
      </div>

      {!preview && <Card><CardHeader><CardTitle>Arquivo e mapeamento</CardTitle></CardHeader><CardContent className="space-y-5">
        <div className="space-y-2"><Label htmlFor="lead-csv">Arquivo CSV</Label><Input id="lead-csv" type="file" accept=".csv,text/csv" onChange={(event) => void selectFile(event.target.files?.[0] ?? null)} /></div>
        {!!headers.length && <div className="space-y-3"><h2 className="font-medium">Associe as colunas do arquivo aos campos do CRM</h2>
          {headers.map((header) => <div key={header} className="grid grid-cols-2 items-center gap-3"><Label>{header}</Label><Select value={mapping[header] || "skip"} onValueChange={(value) => setMapping((current) => ({ ...current, [header]: value === "skip" ? "" : value }))}><SelectTrigger><SelectValue placeholder="Ignorar coluna" /></SelectTrigger><SelectContent><SelectItem value="skip">Ignorar coluna</SelectItem>{standardFields.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}{customLeadFields.map((field: any) => <SelectItem key={field.id} value={`custom:${field.id}`}>{field.name} (personalizado)</SelectItem>)}</SelectContent></Select></div>)}
        </div>}
        <Button disabled={!file || !Object.values(mapping).includes("name") || busy} onClick={() => void makePreview()}><Upload className="mr-2 h-4 w-4" />{busy ? "Analisando…" : "Gerar prévia"}</Button>
      </CardContent></Card>}

      {preview && <>
        <Card><CardContent className="flex flex-wrap gap-x-6 gap-y-2 py-4 text-sm"><span>{preview.totalRows} linhas</span><span className="text-green-700">{preview.validRows} válidas</span><span className="text-red-700">{preview.invalidRows} inválidas</span><span>Arquivo expira após 24 horas</span></CardContent></Card>
        <div className="space-y-3">{preview.rows.map((row) => <Card key={row.id}><CardContent className="grid gap-4 py-4 md:grid-cols-[1fr_240px]">
          <div><div className="font-medium">Linha {row.lineNumber}: {String(row.mappedValues.name ?? "(sem nome)")}</div><div className="text-sm text-brand-muted">{String(row.mappedValues.email ?? "Sem e-mail")} · {String(row.mappedValues.company ?? "Sem empresa")}</div>{row.error && <p className="mt-2 text-sm text-red-700">{row.error}</p>}
            {row.candidates.length > 0 && <div className="mt-3 space-y-1 text-sm"><strong>{row.candidates.some((candidate) => candidate.match === "EMAIL") ? "E-mail correspondente" : "Possíveis duplicados"}</strong>{row.candidates.map((candidate) => <div key={candidate.id}>{candidate.name} · {candidate.email ?? "sem e-mail"} · {candidate.company ?? "sem empresa"} {candidate.match === "EMAIL" ? "(e-mail)" : "(nome e empresa)"}</div>)}</div>}
          </div>
          {row.status === "READY" && <div className="space-y-2"><Label htmlFor={`decision-${row.id}`}>Decisão</Label><Select value={decisions[row.id]?.action || "choose"} onValueChange={(value) => { const action = value === "choose" ? "" : value as Decision["action"]; updateDecision(row.id, { action, sourceLeadId: action === "MERGE" && row.candidates.length === 1 ? row.candidates[0].id : undefined, targetLeadId: undefined, fieldChoices: {}, customFieldChoices: {} }); }}><SelectTrigger id={`decision-${row.id}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="choose">Escolha…</SelectItem><SelectItem value="CREATE">Criar lead</SelectItem><SelectItem value="IGNORE">Ignorar linha</SelectItem><SelectItem value="UPDATE">Atualizar lead</SelectItem>{row.candidates.length > 0 && <SelectItem value="MERGE">Mesclar duplicado</SelectItem>}</SelectContent></Select>
            {(["UPDATE", "MERGE"] as const).includes(decisions[row.id]?.action as "UPDATE" | "MERGE") && <><Label htmlFor={`target-${row.id}`}>{decisions[row.id]?.action === "MERGE" ? "Lead principal" : "Lead para atualizar"}</Label><Select value={decisions[row.id]?.targetLeadId || "choose"} onValueChange={(value) => updateDecision(row.id, { targetLeadId: value === "choose" ? undefined : value, fieldChoices: {}, customFieldChoices: {} })}><SelectTrigger id={`target-${row.id}`}><SelectValue placeholder="Escolha um lead" /></SelectTrigger><SelectContent><SelectItem value="choose">Escolha…</SelectItem>{(decisions[row.id]?.action === "MERGE" ? existingLeads.filter((lead) => lead.id !== (decisions[row.id]?.sourceLeadId ?? row.candidates[0]?.id)) : row.candidates).map((candidate) => <SelectItem key={candidate.id} value={candidate.id}>{candidate.name} · {candidate.email ?? candidate.company ?? candidate.id}</SelectItem>)}</SelectContent></Select></>}
            {decisions[row.id]?.action === "MERGE" && row.candidates.length > 1 && <><Label htmlFor={`source-${row.id}`}>Lead de origem</Label><Select value={decisions[row.id]?.sourceLeadId || "choose"} onValueChange={(value) => updateDecision(row.id, { sourceLeadId: value === "choose" ? undefined : value, targetLeadId: undefined, fieldChoices: {}, customFieldChoices: {} })}><SelectTrigger id={`source-${row.id}`}><SelectValue placeholder="Escolha a origem" /></SelectTrigger><SelectContent><SelectItem value="choose">Escolha…</SelectItem>{row.candidates.map((candidate) => <SelectItem key={candidate.id} value={candidate.id}>{candidate.name} · {candidate.email ?? candidate.company ?? candidate.id}</SelectItem>)}</SelectContent></Select></>}
            {decisions[row.id]?.action === "MERGE" && (() => { const source = row.candidates.find((candidate) => candidate.id === (decisions[row.id]?.sourceLeadId ?? row.candidates[0]?.id)); const target = existingLeads.find((lead) => lead.id === decisions[row.id]?.targetLeadId); if (!source || !target) return null; return <>{mergeFields.filter(([field]) => { const a = source[field]; const b = (target as unknown as Record<string, unknown>)[field]; return a !== null && a !== undefined && a !== "" && b !== null && b !== undefined && b !== "" && String(a) !== String(b); }).map(([field, label]) => <div key={field}><Label htmlFor={`choice-${row.id}-${field}`}>{label}: escolha o valor a manter</Label><Select value={decisions[row.id]?.fieldChoices?.[field] || "choose"} onValueChange={(value) => updateDecision(row.id, { fieldChoices: { ...decisions[row.id]?.fieldChoices, [field]: value as "SOURCE" | "TARGET" } })}><SelectTrigger id={`choice-${row.id}-${field}`}><SelectValue placeholder="Escolha…" /></SelectTrigger><SelectContent><SelectItem value="choose">Escolha…</SelectItem><SelectItem value="SOURCE">Origem: {String(source[field])}</SelectItem><SelectItem value="TARGET">Principal: {String((target as unknown as Record<string, unknown>)[field])}</SelectItem></SelectContent></Select></div>)}<ImportMergeCustomFieldChoices rowId={row.id} source={source} targetLeadId={target.id} choices={decisions[row.id]?.customFieldChoices ?? {}} onChange={(customFieldChoices) => updateDecision(row.id, { customFieldChoices })} onReady={handleCustomMergeReady} /></>; })()}</div>}
        </CardContent></Card>)}</div>
        <div className="flex gap-3"><Button variant="outline" onClick={() => { setPreview(null); setDecisions({}); }}>Voltar ao mapeamento</Button><Button disabled={!allDecisionsChosen || busy} onClick={() => void applyDecisions()}>{busy ? "Aplicando…" : "Confirmar decisões"}</Button></div>
      </>}
      {!!resultRows.length && <Card><CardHeader><CardTitle>Resultado por linha</CardTitle><p className="text-sm text-brand-muted">Revise o que foi aplicado e quais leads precisam de responsável.</p></CardHeader><CardContent className="space-y-2">
        {resultRows.map((row) => <div key={row.rowId} className="flex flex-wrap items-center gap-2 border-b py-2 text-sm last:border-0">
          <span className="font-medium">Linha {row.lineNumber}</span><span>{row.decision ?? "—"}</span><span>{row.status === "APPLIED" ? "Aplicada" : row.status === "REJECTED" ? "Rejeitada" : "Falhou"}</span>
          {row.assignmentStatus === "ASSIGNED" && <span>Responsável definido</span>}
          {row.assignmentStatus === "UNASSIGNED" && <span className="text-amber-700">Sem responsável elegível; revisar atribuição</span>}
          {row.leadId && <Link className="font-medium text-brand-primary underline" href={`/crm/leads/${row.leadId}`}>Abrir lead</Link>}
          {row.error && <span className="text-red-700">{row.error}</span>}
        </div>)}
      </CardContent></Card>}
      {importImpact && <Card><CardHeader><CardTitle>Impacto nos indicadores</CardTitle></CardHeader><CardContent className="space-y-3 text-sm">
        <section><h2 className="font-medium">Conversão de leads</h2><p>{importImpact.leadConversion.includedInTotalLeads} leads novos entram no total · {importImpact.leadConversion.excludedImportRows} linhas não aumentam o denominador · fuso {importImpact.timezone}</p><p className="text-xs text-brand-muted">{importImpact.leadConversion.definition}</p>{importImpact.leadConversion.byCreationPeriod.map((cohort) => <p key={cohort.period}>{cohort.period}: {cohort.created} criados · {cohort.converted} com evento de conversão</p>)}<p className="text-xs text-brand-muted">{importImpact.leadConversion.currencyDimension}</p></section>
        <section><h2 className="font-medium">Desempenho por responsável</h2><p>{importImpact.ownerPerformance.assignedLeadCount} leads atribuídos · {importImpact.ownerPerformance.withoutOwner} sem responsável · {importImpact.updatedOrMergedExistingLeads} atualizados/mesclados sem aumentar o denominador</p><p className="text-xs text-brand-muted">{importImpact.ownerPerformance.definition}</p></section>
        <p className="text-xs text-brand-muted">{importImpact.note}</p>
      </CardContent></Card>}
      {message && <p role="status" className="rounded-md border p-3 text-sm">{message}</p>}
    </main>
  </ProtectedRoute>;
}
