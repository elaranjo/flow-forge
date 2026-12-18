"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Users } from "lucide-react";
import { Button, Filters, type FilterValue, Card, CardContent, Table, TableHeader, TableBody, TableRow, TableHead, TableCell, Skeleton } from "@flowforge/ui";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { PermissionGate } from "@/components/auth/permission-gate";
import { LeadsFilter, type LeadsFilterState } from "@/components/crm/leads-filter";
import { LeadStatusBadge } from "@/components/crm/lead-status-badge";
import { ConvertLeadToDealDialog } from "@/components/crm/convert-lead-to-deal-dialog";
import { trpc } from "@/lib/trpc";
import { CreateLeadDialog } from "@/components/crm/create-lead-dialog";
import { LeadExportButton } from "@/components/crm/lead-export-button";
import { useI18n } from "@/providers/i18n-provider";


export default function LeadsPage() {
  const [filters, setFilters] = useState<LeadsFilterState>({});
  const { data: filterResult, isLoading, error } = trpc.leads.filter.useQuery({
    status: filters.status as any,
    ownerId: filters.ownerId,
    search: filters.search,
    company: filters.company,
    minScore: filters.minScore,
    maxScore: filters.maxScore,
    limit: 1000,
    offset: 0,
  });
  const leads = filterResult?.data || [];
  const { t } = useI18n();

  if ((error as any)?.data?.code === "FORBIDDEN") {
    return (
      <ProtectedRoute>
        <div className="p-4 space-y-6">
          <Card>
            <CardContent className="py-12 text-center space-y-4">
              <Users className="w-12 h-12 mx-auto text-brand-muted" />
              <h1 className="text-2xl font-semibold tracking-tight">
                {t("crm.planGate.crmUnavailableTitle")}
              </h1>
              <p className="text-brand-muted max-w-md mx-auto">
                {t("crm.planGate.crmUnavailableDescription")}
              </p>
              <Button asChild>
                <Link href="/settings">{t("navigation.settings")}</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="p-4 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-brand-foreground">{t("crm.leads.title")}</h1>
            <p className="text-sm text-brand-muted mt-1">{t("crm.leads.description")}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" asChild><Link href="/forge/settings/crm/lead-assignment">Atribuição</Link></Button>
            <PermissionGate permission="leads.export"><LeadExportButton filters={filters} /></PermissionGate>
            <PermissionGate permission="leads.create">
              <Button variant="outline" asChild><Link href="/forge/crm/leads/import">Importar CSV</Link></Button>
              <CreateLeadDialog />
            </PermissionGate>
            <PermissionGate permission="leads.edit">
              <Button variant="outline" asChild><Link href="/forge/crm/leads/merge">Mesclar duplicados</Link></Button>
            </PermissionGate>
          </div>
        </div>

        <LeadsFilter onFilterChange={setFilters} owners={[]} />

        {isLoading ? (
          <Card>
            <CardContent className="p-6 space-y-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="flex items-center justify-between gap-4">
                  <Skeleton className="h-5 w-36" />
                  <Skeleton className="h-5 w-48" />
                  <Skeleton className="h-5 w-24" />
                  <Skeleton className="h-5 w-32" />
                  <Skeleton className="h-8 w-16" />
                </div>
              ))}
            </CardContent>
          </Card>
        ) : leads.length > 0 ? (
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("crm.leads.table.name")}</TableHead>
                  <TableHead>{t("crm.leads.table.email")}</TableHead>
                  <TableHead>{t("crm.leads.table.status")}</TableHead>
                  <TableHead>{t("crm.leads.table.company")}</TableHead>
                  <TableHead className="text-right">{t("crm.leads.table.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {leads.map((lead) => (
                  <TableRow key={lead.id}>
                    <TableCell className="font-medium">{lead.name}</TableCell>
                    <TableCell className="text-brand-muted">{lead.email || "-"}</TableCell>
                    <TableCell>
                      <LeadStatusBadge status={lead.status as any} />
                    </TableCell>
                    <TableCell className="text-brand-muted">{lead.company || "-"}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        {lead.status !== "CONVERTED" && (
                          <ConvertLeadToDealDialog
                            leadId={lead.id}
                            leadName={lead.name}
                          />
                        )}
                        <Link
                          href={`/crm/leads/${lead.id}`}
                          className="inline-flex items-center rounded-md border border-brand-border px-2 py-1 text-sm hover:bg-brand-surface-muted transition-colors"
                        >
                          {t("crm.leads.table.view")}
                        </Link>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        ) : (
          <Card>
            <CardContent className="py-12 text-center">
              <Users className="w-12 h-12 mx-auto text-brand-muted mb-4" />
              <h3 className="text-lg font-semibold mb-2">{t("crm.leads.empty.title")}</h3>
              <p className="text-brand-muted mb-4">
                {leads && leads.length === 0
                  ? t("crm.leads.empty.initialDescription")
                  : t("crm.leads.empty.filteredDescription")}
              </p>
              {leads && leads.length === 0 && (
                <PermissionGate permission="leads.create">
                  <CreateLeadDialog />
                </PermissionGate>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </ProtectedRoute>
  );
}
