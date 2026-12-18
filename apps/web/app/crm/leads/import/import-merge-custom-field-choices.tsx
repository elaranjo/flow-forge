"use client";

import { useEffect } from "react";
import { Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@flowforge/ui";
import { trpc } from "@/lib/trpc";

interface MergeCandidate {
  id: string;
  customFields: Record<string, string>;
}

interface Props {
  rowId: string;
  source: MergeCandidate;
  targetLeadId: string;
  choices: Record<string, "SOURCE" | "TARGET">;
  onChange: (choices: Record<string, "SOURCE" | "TARGET">) => void;
  onReady: (rowId: string, ready: boolean) => void;
}

export function ImportMergeCustomFieldChoices({ rowId, source, targetLeadId, choices, onChange, onReady }: Props) {
  const targetValues = trpc.customFields.getFieldValues.useQuery(
    { entityType: "LEAD", entityId: targetLeadId },
    { enabled: !!targetLeadId },
  );
  const conflicts = (() => {
    if (!targetValues.data) return [];
    return Object.entries(source.customFields).flatMap(([id, sourceValue]) => {
      const targetValue = targetValues.data.find((item) => item.customFieldDefinitionId === id);
      return targetValue && targetValue.value !== sourceValue
        ? [{ id, label: targetValue.customFieldDefinition.name, source: sourceValue, target: targetValue.value }]
        : [];
    });
  })();

  useEffect(() => {
    onReady(rowId, targetValues.isSuccess && conflicts.every((field) => !!choices[field.id]));
  }, [choices, conflicts, onReady, rowId, targetLeadId, targetValues.isSuccess]);

  if (targetValues.isPending) return <p role="status" className="text-sm text-brand-muted">Carregando campos personalizados…</p>;
  if (targetValues.isError) return <p role="alert" className="text-sm text-red-700">Não foi possível carregar os campos personalizados do lead principal.</p>;
  if (!conflicts.length) return <p className="text-sm text-brand-muted">Sem conflitos em campos personalizados.</p>;

  return <div className="space-y-2">
    {conflicts.map((field) => <div key={field.id}>
      <Label htmlFor={`custom-choice-${rowId}-${field.id}`}>{field.label}: escolha o valor a manter</Label>
      <Select
        value={choices[field.id] || "choose"}
        onValueChange={(value) => onChange({ ...choices, [field.id]: value as "SOURCE" | "TARGET" })}
      >
        <SelectTrigger id={`custom-choice-${rowId}-${field.id}`}><SelectValue placeholder="Escolha…" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="choose">Escolha…</SelectItem>
          <SelectItem value="SOURCE">Origem: {field.source}</SelectItem>
          <SelectItem value="TARGET">Principal: {field.target}</SelectItem>
        </SelectContent>
      </Select>
    </div>)}
  </div>;
}
