"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button, Card, CardContent, CardHeader, CardTitle, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@flowforge/ui";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { trpc } from "@/lib/trpc";

const fieldLabels: Record<string, string> = { name: "Nome", email: "E-mail", company: "Empresa", status: "Status", score: "Pontuação", ownerId: "Responsável", companyId: "Empresa vinculada", contactId: "Contato vinculado" };

export default function LeadMergePage() {
  const { data: leads = [] } = trpc.leads.list.useQuery();
  const [sourceId, setSourceId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [fieldChoices, setFieldChoices] = useState<Record<string, "SOURCE" | "TARGET">>({});
  const [customFieldChoices, setCustomFieldChoices] = useState<Record<string, "SOURCE" | "TARGET">>({});
  const [message, setMessage] = useState("");
  const utils = trpc.useUtils();
  const mergeMutation = trpc.leads.merge.useMutation({ onSuccess: async () => { await utils.leads.invalidate(); await utils.activity.getByEntity.invalidate(); setMessage("Mesclagem concluída. O histórico da origem permanece na linha do tempo do lead principal."); } });
  const source = leads.find((lead) => lead.id === sourceId);
  const target = leads.find((lead) => lead.id === targetId);
  const sourceCustom = trpc.customFields.getFieldValues.useQuery({ entityType: "LEAD", entityId: sourceId || "missing" }, { enabled: !!sourceId });
  const targetCustom = trpc.customFields.getFieldValues.useQuery({ entityType: "LEAD", entityId: targetId || "missing" }, { enabled: !!targetId });

  const conflicts = source && target ? Object.keys(fieldLabels).filter((key) => {
    const a = (source as unknown as Record<string, unknown>)[key];
    const b = (target as unknown as Record<string, unknown>)[key];
    return a !== null && a !== undefined && a !== "" && b !== null && b !== undefined && b !== "" && String(a) !== String(b);
  }) : [];
  const customConflicts = (() => {
    if (!sourceCustom.data || !targetCustom.data) return [];
    return sourceCustom.data.flatMap((sourceValue) => {
      const targetValue = targetCustom.data.find((item) => item.customFieldDefinitionId === sourceValue.customFieldDefinitionId);
      return targetValue && targetValue.value !== sourceValue.value ? [{ id: sourceValue.customFieldDefinitionId, label: sourceValue.customFieldDefinition.name, source: sourceValue.value, target: targetValue.value }] : [];
    });
  })();
  const customValuesReady = (!sourceId || sourceCustom.isSuccess) && (!targetId || targetCustom.isSuccess);
  const selectionsComplete = customValuesReady && conflicts.every((field) => !!fieldChoices[field]) && customConflicts.every((field) => !!customFieldChoices[field.id]);

  async function confirm() {
    if (!source || !target || !selectionsComplete || source.id === target.id) return;
    setMessage("");
    try {
      const selectedChoices = Object.fromEntries(Object.entries(fieldChoices).filter(([, value]) => value === "SOURCE" || value === "TARGET"));
      const selectedCustomChoices = Object.fromEntries(Object.entries(customFieldChoices).filter(([, value]) => value === "SOURCE" || value === "TARGET"));
      await mergeMutation.mutateAsync({ sourceLeadId: source.id, targetLeadId: target.id, fieldChoices: selectedChoices, customFieldChoices: selectedCustomChoices });
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível mesclar os leads."); }
  }

  return <ProtectedRoute><main className="mx-auto max-w-4xl space-y-6 p-6">
    <div className="flex items-center gap-3"><Button variant="outline" size="icon" asChild aria-label="Voltar para leads"><Link href="/crm/leads"><ArrowLeft className="h-4 w-4" /></Link></Button><div><h1 className="text-2xl font-bold">Mesclar leads</h1><p className="text-sm text-brand-muted">Escolha a origem e o lead principal. A origem ficará preservada como histórico.</p></div></div>
    <Card><CardHeader><CardTitle>Registros</CardTitle></CardHeader><CardContent className="grid gap-4 md:grid-cols-2">
      <div className="space-y-2"><Label htmlFor="merge-source">Lead de origem</Label><Select value={sourceId || "choose"} onValueChange={(value) => { setSourceId(value === "choose" ? "" : value); setFieldChoices({}); setCustomFieldChoices({}); }}><SelectTrigger id="merge-source"><SelectValue placeholder="Escolha a origem" /></SelectTrigger><SelectContent><SelectItem value="choose">Escolha um lead</SelectItem>{leads.map((lead) => <SelectItem key={lead.id} value={lead.id}>{lead.name} · {lead.email ?? lead.company ?? lead.id}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-2"><Label htmlFor="merge-target">Lead principal</Label><Select value={targetId || "choose"} onValueChange={(value) => { setTargetId(value === "choose" ? "" : value); setFieldChoices({}); setCustomFieldChoices({}); }}><SelectTrigger id="merge-target"><SelectValue placeholder="Escolha o principal" /></SelectTrigger><SelectContent><SelectItem value="choose">Escolha um lead</SelectItem>{leads.filter((lead) => lead.id !== sourceId).map((lead) => <SelectItem key={lead.id} value={lead.id}>{lead.name} · {lead.email ?? lead.company ?? lead.id}</SelectItem>)}</SelectContent></Select></div>
    </CardContent></Card>
    {source && target && <Card><CardHeader><CardTitle>Resolver conflitos</CardTitle></CardHeader><CardContent className="space-y-4">
      {!customValuesReady && !sourceCustom.isError && !targetCustom.isError && <p role="status" className="text-sm text-brand-muted">Carregando campos personalizados para comparar…</p>}
      {(sourceCustom.isError || targetCustom.isError) && <p role="alert" className="text-sm text-red-700">Não foi possível carregar os campos personalizados. Tente novamente antes de confirmar.</p>}
      {customValuesReady && conflicts.length === 0 && customConflicts.length === 0 && <p className="text-sm text-brand-muted">Não há valores conflitantes; valores ausentes no principal serão preenchidos pela origem.</p>}
      {conflicts.map((field) => <div key={field} className="grid gap-2 border-b pb-4 md:grid-cols-[160px_1fr]"><Label>{fieldLabels[field]}</Label><Select value={fieldChoices[field] || "choose"} onValueChange={(value) => setFieldChoices((current) => ({ ...current, [field]: value as "SOURCE" | "TARGET" }))}><SelectTrigger><SelectValue placeholder="Escolha qual valor manter" /></SelectTrigger><SelectContent><SelectItem value="choose">Escolha um valor</SelectItem><SelectItem value="SOURCE">Origem: {String((source as unknown as Record<string, unknown>)[field])}</SelectItem><SelectItem value="TARGET">Principal: {String((target as unknown as Record<string, unknown>)[field])}</SelectItem></SelectContent></Select></div>)}
      {customConflicts.map((field) => <div key={field.id} className="grid gap-2 border-b pb-4 md:grid-cols-[160px_1fr]"><Label>{field.label}</Label><Select value={customFieldChoices[field.id] || "choose"} onValueChange={(value) => setCustomFieldChoices((current) => ({ ...current, [field.id]: value as "SOURCE" | "TARGET" }))}><SelectTrigger><SelectValue placeholder="Escolha qual valor manter" /></SelectTrigger><SelectContent><SelectItem value="choose">Escolha um valor</SelectItem><SelectItem value="SOURCE">Origem: {field.source}</SelectItem><SelectItem value="TARGET">Principal: {field.target}</SelectItem></SelectContent></Select></div>)}
      <Button disabled={!selectionsComplete || mergeMutation.isPending} onClick={() => void confirm()}>{mergeMutation.isPending ? "Mesclando…" : "Confirmar mesclagem"}</Button>
    </CardContent></Card>}
    {message && <p role="status" className="rounded-md border p-3 text-sm">{message}</p>}
  </main></ProtectedRoute>;
}
