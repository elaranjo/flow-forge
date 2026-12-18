"use client";

import { useState } from "react";
import { getSession } from "next-auth/react";
import { Download } from "lucide-react";
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, useToast } from "@flowforge/ui";
import { getApiBaseUrl } from "@/lib/env";
import { trpc } from "@/lib/trpc";
import type { LeadsFilterState } from "./leads-filter";

const standardFields = [
  ["name", "Nome"], ["email", "E-mail"], ["company", "Empresa"], ["status", "Status"], ["score", "Pontuação"], ["ownerId", "Responsável ID"], ["createdAt", "Criado em"],
] as const;

export function LeadExportButton({ filters }: { filters: LeadsFilterState }) {
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState<string[]>(["name", "email", "company", "status"]);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const { data: definitions = [] } = trpc.customFields.listDefinitions.useQuery();
  const customFields = definitions.filter((field: any) => field.entityType === "LEAD");

  function toggle(field: string) {
    setFields((current) => current.includes(field) ? current.filter((item) => item !== field) : [...current, field]);
  }

  async function download() {
    if (!fields.length) return;
    setBusy(true);
    try {
      const session = await getSession();
      if (!session?.accessToken) throw new Error("Sua sessão expirou. Entre novamente.");
      const response = await fetch(`${getApiBaseUrl()}/leads/export`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ filters, fields }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.message ?? "Não foi possível exportar os leads.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "flowforge-leads-export.csv";
      document.body.appendChild(anchor);
      anchor.click();
      window.setTimeout(() => {
        URL.revokeObjectURL(url);
        anchor.remove();
      }, 5000);
      setOpen(false);
      toast({ title: "Exportação pronta", description: "O CSV contém os leads que correspondem aos filtros atuais." });
    } catch (error) {
      toast({ title: "Falha ao exportar", description: error instanceof Error ? error.message : "Não foi possível exportar os leads.", variant: "error" });
    } finally { setBusy(false); }
  }

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button variant="outline"><Download className="mr-2 h-4 w-4" />Exportar CSV</Button></DialogTrigger>
    <DialogContent>
      <DialogHeader><DialogTitle>Exportar leads</DialogTitle><DialogDescription>Selecione os campos. A exportação respeita os filtros ativos e só inclui registros do tenant atual.</DialogDescription></DialogHeader>
      <div className="grid max-h-72 grid-cols-2 gap-3 overflow-y-auto">
        {standardFields.map(([field, label]) => <label key={field} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={fields.includes(field)} onChange={() => toggle(field)} />{label}</label>)}
        {customFields.map((field: any) => <label key={field.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={fields.includes(`custom:${field.id}`)} onChange={() => toggle(`custom:${field.id}`)} />{field.label || field.name}</label>)}
      </div>
      <Button disabled={!fields.length || busy} onClick={() => void download()}>{busy ? "Preparando CSV…" : "Baixar CSV"}</Button>
    </DialogContent>
  </Dialog>;
}
