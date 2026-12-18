"use client";

import * as React from "react";
import { useState } from "react";
import {
  FileText,
  Download,
  Search,
  Filter,
  Calendar,
  User,
  Activity,
  Shield,
  AlertTriangle,
  Database,
  FileBarChart,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Button, Input, Label, Badge } from "@flowforge/ui";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { trpc } from "@/lib/trpc";
import { useI18n } from "@/providers/i18n-provider";
import { SIEMExportDialog } from "@/components/audit-logs/siem-export-dialog";
import { ComplianceReportDialog } from "@/components/audit-logs/compliance-report-dialog";

type ActionFilter = "ALL" | "CREATE" | "UPDATE" | "DELETE" | "LOGIN" | "LOGOUT" | "EXPORT";
type EntityFilter = "ALL" | "USER" | "WORKFLOW" | "PIPELINE" | "DEAL" | "CONTACT";
type SeverityFilter = "ALL" | "INFO" | "WARNING" | "ERROR" | "CRITICAL";

export default function AuditLogsPage() {
  const { t } = useI18n();
  const [searchQuery, setSearchQuery] = useState("");
  const [actionFilter, setActionFilter] = useState<ActionFilter>("ALL");
  const [entityFilter, setEntityFilter] = useState<EntityFilter>("ALL");
  const [dateRange, setDateRange] = useState({ start: "", end: "" });
  const [isExporting, setIsExporting] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("ALL");
  const [showSIEMDialog, setShowSIEMDialog] = useState(false);
  const [showComplianceDialog, setShowComplianceDialog] = useState(false);

  const { data: tenantData } = trpc.tenant.getTenant.useQuery();
  const tenantPlan = tenantData?.tenant?.plan as string | undefined;
  const isEssentialPlan = tenantPlan === "ESSENTIAL";

  // Fetch audit logs
  const { data: logsData, isLoading } = trpc.auditLogs.query.useQuery(
    {
      action: actionFilter === "ALL" ? undefined : actionFilter,
      entityType: entityFilter === "ALL" ? undefined : entityFilter,
      startDate: dateRange.start ? new Date(dateRange.start) : undefined,
      endDate: dateRange.end ? new Date(dateRange.end) : undefined,
      limit: 100,
    },
    { enabled: !isEssentialPlan }
  );

  const { data: stats } = trpc.auditLogs.getStats.useQuery(
    { days: 30 },
    { enabled: !isEssentialPlan }
  );

  const { data: retentionPolicy } = trpc.auditLogs.getRetentionPolicy.useQuery(
    undefined,
    { enabled: !isEssentialPlan }
  );

  const { data: retentionStats } = trpc.auditLogs.getRetentionStats.useQuery(
    undefined,
    { enabled: !isEssentialPlan }
  );

  const exportLogs = trpc.auditLogs.exportToCSV.useMutation({
    onSuccess: (csvData) => {
      const blob = new Blob([csvData], { type: "text/csv" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `audit-logs-${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      setIsExporting(false);
    },
    onError: () => {
      setIsExporting(false);
    },
  });

  const handleExport = () => {
    setIsExporting(true);
    exportLogs.mutate({
      action: actionFilter === "ALL" ? undefined : actionFilter,
      entityType: entityFilter === "ALL" ? undefined : entityFilter,
      startDate: dateRange.start ? new Date(dateRange.start) : undefined,
      endDate: dateRange.end ? new Date(dateRange.end) : undefined,
    });
  };

  const logs = (logsData?.logs as any[]) || [];
  const filteredLogs = logs.filter((log: any) =>
    log.action?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    log.entityType?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    log.userId?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (isEssentialPlan) {
    return (
      <ProtectedRoute>
        <div className="p-4 space-y-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {t("legacy.settings.audit.page.title")}
            </h1>
            <p className="text-sm text-brand-muted">
              {t("legacy.settings.audit.page.proOnly")}
            </p>
          </div>
          <Card>
            <CardContent className="p-8 text-center">
              <FileText className="h-12 w-12 mx-auto mb-4 text-brand-muted" />
              <p className="text-brand-muted">{t("settings.planGate.unavailableDescription")}</p>
            </CardContent>
          </Card>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="p-4 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {t("legacy.settings.audit.page.title")}
            </h1>
            <p className="text-sm text-brand-muted">
              {t("legacy.settings.audit.page.description")}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setShowSIEMDialog(true)}>
              <Database className="h-4 w-4 mr-2" />
              {t("legacy.settings.audit.page.actions.exportSiem")}
            </Button>
            <Button variant="outline" onClick={() => setShowComplianceDialog(true)}>
              <FileBarChart className="h-4 w-4 mr-2" />
              {t("legacy.settings.audit.page.actions.compliance")}
            </Button>
            <Button onClick={handleExport} disabled={isExporting}>
              <Download className="h-4 w-4 mr-2" />
              {isExporting ? t("legacy.settings.audit.page.actions.exporting") : "CSV"}
            </Button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-sky-500/10 border border-sky-500/20 rounded-[3px]">
                  <FileText className="h-6 w-6 text-sky-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-brand-foreground">{logsData?.total || 0}</p>
                  <p className="text-sm text-brand-muted">
                    {t("legacy.settings.audit.page.stats.totalLogs")}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-[3px]">
                  <Activity className="h-6 w-6 text-emerald-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-brand-foreground">{stats?.actionsByType?.length || 0}</p>
                  <p className="text-sm text-brand-muted">
                    {t("legacy.settings.audit.page.stats.actionTypes")}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-[3px]">
                  <User className="h-6 w-6 text-purple-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-brand-foreground">{stats?.topUsers?.length || 0}</p>
                  <p className="text-sm text-brand-muted">
                    {t("legacy.settings.audit.page.stats.activeUsers")}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-[3px]">
                  <Calendar className="h-6 w-6 text-amber-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-brand-foreground">
                    {retentionPolicy?.autoDeleteEnabled && retentionPolicy?.approvedAt && retentionPolicy?.approvalReference && retentionPolicy?.policyVersion
                      ? retentionPolicy.defaultRetentionDays
                      : "—"}
                  </p>
                  <p className="text-sm text-brand-muted">
                    {t("legacy.settings.audit.page.stats.retentionDays")}
                  </p>
                  <p className="text-xs text-amber-700">
                    {retentionPolicy?.autoDeleteEnabled && retentionPolicy?.approvedAt && retentionPolicy?.approvalReference && retentionPolicy?.policyVersion
                      ? t("legacy.settings.audit.page.stats.retentionApproved")
                      : t("legacy.settings.audit.page.stats.retentionPending")}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Retention & Compliance Stats */}
        {retentionStats && (
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-sky-500/10 border border-sky-500/20 rounded-[3px]">
                    <Shield className="h-6 w-6 text-sky-600" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-brand-foreground">{retentionStats.stats.expiringSoon ?? "—"}</p>
                    <p className="text-sm text-brand-muted">
                      {t("legacy.settings.audit.page.stats.expiringSoon")}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-[3px]">
                    <FileBarChart className="h-6 w-6 text-emerald-600" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-brand-foreground">
                      {retentionStats.stats.byCompliance?.find((c: any) => c.gdprRelevant)?.count || 0}
                    </p>
                    <p className="text-sm text-brand-muted">{t("legacy.settings.audit.page.stats.gdprLogs")}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-purple-500/10 rounded-lg">
                    <Shield className="h-6 w-6 text-purple-600" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold">
                      {retentionStats.stats.byCompliance?.find((c: any) => c.soc2Relevant)?.count || 0}
                    </p>
                    <p className="text-sm text-brand-muted">{t("legacy.settings.audit.page.stats.soc2Logs")}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Filters */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Filter className="h-5 w-5" />
              {t("legacy.settings.audit.page.filters.title")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-2">
                <Label htmlFor="search">{t("legacy.settings.audit.page.filters.search")}</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted" />
                  <Input
                    id="search"
                    type="text"
                    placeholder={t("legacy.settings.audit.page.filters.searchPlaceholder")}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="action">{t("legacy.settings.audit.page.filters.action")}</Label>
                <select
                  id="action"
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value as ActionFilter)}
                  className="w-full rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">{t("legacy.settings.audit.page.filterValues.allActions")}</option>
                  <option value="CREATE">{t("legacy.settings.audit.page.filterValues.create")}</option>
                  <option value="UPDATE">{t("legacy.settings.audit.page.filterValues.update")}</option>
                  <option value="DELETE">{t("legacy.settings.audit.page.filterValues.delete")}</option>
                  <option value="LOGIN">{t("legacy.settings.audit.page.filterValues.login")}</option>
                  <option value="LOGOUT">{t("legacy.settings.audit.page.filterValues.logout")}</option>
                  <option value="EXPORT">{t("legacy.settings.audit.page.filterValues.export")}</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="entity">{t("legacy.settings.audit.page.filters.entity")}</Label>
                <select
                  id="entity"
                  value={entityFilter}
                  onChange={(e) => setEntityFilter(e.target.value as EntityFilter)}
                  className="w-full rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">{t("legacy.settings.audit.page.filterValues.allEntities")}</option>
                  <option value="USER">{t("legacy.settings.audit.page.filterValues.user")}</option>
                  <option value="WORKFLOW">{t("legacy.settings.audit.page.filterValues.workflow")}</option>
                  <option value="PIPELINE">{t("legacy.settings.audit.page.filterValues.pipeline")}</option>
                  <option value="DEAL">{t("legacy.settings.audit.page.filterValues.deal")}</option>
                  <option value="CONTACT">{t("legacy.settings.audit.page.filterValues.contact")}</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="severity">{t("legacy.settings.audit.page.filters.severity")}</Label>
                <select
                  id="severity"
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value as SeverityFilter)}
                  className="w-full rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">{t("legacy.settings.audit.page.filterValues.all")}</option>
                  <option value="INFO">{t("legacy.settings.audit.page.filterValues.info")}</option>
                  <option value="WARNING">{t("legacy.settings.audit.page.filterValues.warning")}</option>
                  <option value="ERROR">{t("legacy.settings.audit.page.filterValues.error")}</option>
                  <option value="CRITICAL">{t("legacy.settings.audit.page.filterValues.critical")}</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="dateStart">{t("legacy.settings.audit.page.filters.period")}</Label>
                <div className="flex gap-2">
                  <Input
                    id="dateStart"
                    type="date"
                    value={dateRange.start}
                    onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
                    className="flex-1"
                  />
                  <Input
                    type="date"
                    value={dateRange.end}
                    onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
                    className="flex-1"
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Logs Table */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-8 text-center text-brand-muted">
                {t("legacy.settings.audit.page.loadingLogs")}
              </div>
            ) : filteredLogs.length === 0 ? (
              <div className="p-8 text-center text-brand-muted">
                <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>{t("legacy.settings.audit.page.noLogs")}</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b border-brand-border bg-brand-surface-muted">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider font-mono">
                        {t("legacy.settings.audit.page.table.dateTime")}
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider font-mono">
                        {t("legacy.settings.audit.page.table.severity")}
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider font-mono">
                        {t("legacy.settings.audit.page.table.user")}
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider font-mono">
                        {t("legacy.settings.audit.page.table.action")}
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider font-mono">
                        {t("legacy.settings.audit.page.table.entity")}
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider font-mono">
                        {t("legacy.settings.audit.page.table.compliance")}
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider font-mono">
                        {t("legacy.settings.audit.page.table.ip")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {filteredLogs.map((log: any) => (
                      <tr key={log.id} className="hover:bg-brand-surface-muted transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-brand-foreground font-mono">
                          {new Date(log.timestamp).toLocaleString()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <Badge variant={
                            log.severity === "CRITICAL" ? "destructive" :
                            log.severity === "ERROR" ? "destructive" :
                            log.severity === "WARNING" ? "warning" :
                            "cyan"
                          }>
                            {log.severity || "INFO"}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-brand-muted font-mono">
                          {log.userId || t("legacy.settings.audit.page.system")}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <Badge variant={
                            log.action === "DELETE" ? "destructive" :
                            log.action === "CREATE" ? "success" :
                            log.action === "UPDATE" ? "cyan" :
                            "secondary"
                          }>
                            {log.action}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <Badge variant="indigo">
                            {log.entityType}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex gap-1">
                            {log.gdprRelevant && (
                              <Badge variant="success">
                                GDPR
                              </Badge>
                            )}
                            {log.soc2Relevant && (
                              <Badge variant="cyan">
                                SOC2
                              </Badge>
                            )}
                            {!log.gdprRelevant && !log.soc2Relevant && (
                              <span className="text-brand-muted text-xs font-mono">-</span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-brand-muted font-mono">
                          {log.ipAddress || "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Pagination Info */}
        {logsData && logsData.total > 0 && (
          <div className="flex items-center justify-between text-sm text-brand-muted">
            <p>
              {t("legacy.settings.audit.page.pagination.showing", {
                shown: filteredLogs.length,
                total: logsData.total,
              })}
            </p>
            <p>
              {t("legacy.settings.audit.page.pagination.limit", { limit: logsData.limit })}
            </p>
          </div>
        )}

        {/* Dialogs */}
        <SIEMExportDialog
          open={showSIEMDialog}
          onOpenChange={setShowSIEMDialog}
        />
        <ComplianceReportDialog
          open={showComplianceDialog}
          onOpenChange={setShowComplianceDialog}
        />
      </div>
    </ProtectedRoute>
  );
}
