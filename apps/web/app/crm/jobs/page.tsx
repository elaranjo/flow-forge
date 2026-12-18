"use client";

import { useMemo, useState } from "react";
import { RefreshCcw, AlertTriangle } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  useToast,
  Filters,
  type FilterValue,
} from "@flowforge/ui";

import { ProtectedRoute } from "@/components/auth/protected-route";
import { trpc } from "@/lib/trpc";
import { useI18n } from "@/providers/i18n-provider";

const JOB_STATUS_ORDER = ["QUEUED", "RUNNING", "SUCCESS", "FAILED"] as const;
type JobStatus = (typeof JOB_STATUS_ORDER)[number];

const statusBadgeConfig: Record<
  JobStatus,
  { className: string; variant: "default" | "secondary" | "success" | "destructive" | "outline" }
> = {
  QUEUED: { className: "bg-brand-muted text-brand-foreground border-brand-border", variant: "secondary" },
  RUNNING: { className: "bg-brand-primary/10 text-brand-primary border-brand-primary/20", variant: "outline" },
  SUCCESS: { className: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20", variant: "success" },
  FAILED: { className: "bg-red-500/10 text-red-600 border-red-500/20", variant: "destructive" },
};

const filterOptionConfig = [
  {
    id: "type",
    labelKey: "jobsPage.filters.type",
    type: "select" as const,
    options: [{ value: "lead_import", labelKey: "jobsPage.types.lead_import" }],
  },
  {
    id: "status",
    labelKey: "jobsPage.filters.status",
    type: "select" as const,
    options: JOB_STATUS_ORDER.map((status) => ({
      value: status,
      labelKey: `jobsPage.statusLabels.${status}`,
    })),
  },
] as const;

function useJobFilters(t: (key: string, values?: Record<string, string | number>) => string) {
  return useMemo(
    () =>
      filterOptionConfig.map((option) => ({
        ...option,
        label: t(option.labelKey),
        options: option.options?.map((opt) => ({
          ...opt,
          label: t(opt.labelKey),
        })),
      })),
    [t],
  );
}

export default function JobsPage() {
  const { t, locale } = useI18n();
  const { toast } = useToast();
  const [filters, setFilters] = useState<FilterValue>({});

  const filtersOptions = useJobFilters(t);

  const jobsQuery = trpc.jobs.list.useInfiniteQuery(
    {
      type: (filters.type as string) || undefined,
      status: (filters.status as JobStatus) || undefined,
      limit: 20,
    },
    {
      getNextPageParam: (lastPage) => lastPage?.nextCursor ?? undefined,
    },
  );

  const retryMutation = trpc.jobs.retry.useMutation({
    onSuccess: () => {
      toast({
        title: t("jobsPage.retry.success"),
      });
      jobsQuery.refetch();
    },
    onError: (error) => {
      toast({
        title: t("jobsPage.retry.error"),
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const jobs = jobsQuery.data?.pages.flatMap((page) => page?.data ?? []) ?? [];

  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : "en-US", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    [locale],
  );

  const formatDate = (value?: string | Date | null) => {
    if (!value) return "—";
    return dateFormatter.format(new Date(value));
  };

  return (
    <ProtectedRoute>
      <div className="p-4 space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("jobsPage.title")}</h1>
          <p className="text-sm text-brand-muted">{t("jobsPage.description")}</p>
        </div>

        <Filters options={filtersOptions} values={filters} onChange={setFilters} onClear={() => setFilters({})} />

        <Card className="border-brand-border">
          <CardContent className="p-0">
            {jobsQuery.isLoading ? (
              <div className="py-12 text-center text-brand-muted">{t("common.loading")}</div>
            ) : jobs.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <h3 className="text-lg font-semibold">{t("jobsPage.empty.title")}</h3>
                <p className="text-brand-muted">{t("jobsPage.empty.description")}</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("jobsPage.table.job")}</TableHead>
                      <TableHead>{t("jobsPage.table.type")}</TableHead>
                      <TableHead>{t("jobsPage.table.status")}</TableHead>
                      <TableHead>{t("jobsPage.table.progress")}</TableHead>
                      <TableHead>{t("jobsPage.table.attempt")}</TableHead>
                      <TableHead>{t("jobsPage.table.createdAt")}</TableHead>
                      <TableHead>{t("jobsPage.table.updatedAt")}</TableHead>
                      <TableHead>{t("jobsPage.table.result")}</TableHead>
                      <TableHead>{t("jobsPage.table.error")}</TableHead>
                      <TableHead className="text-right">{t("jobsPage.table.actions")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {jobs.map((job: any) => {
                      const statusConfig = statusBadgeConfig[job.status as JobStatus] ?? statusBadgeConfig.QUEUED;
                      const canRetry = job.status === "FAILED" && job.type === "lead_import";

                      return (
                        <TableRow key={job.id}>
                          <TableCell className="font-mono text-xs">{job.id}</TableCell>
                          <TableCell>{t(`jobsPage.types.${job.type}`) || job.type}</TableCell>
                          <TableCell>
                            <Badge variant={statusConfig.variant} className={statusConfig.className}>
                              {t(`jobsPage.statusLabels.${job.status}`)}
                            </Badge>
                          </TableCell>
                          <TableCell>{typeof job.progress === "number" ? `${job.progress}%` : "—"}</TableCell>
                          <TableCell>{job.attempt ?? 1}</TableCell>
                          <TableCell>{formatDate(job.createdAt)}</TableCell>
                          <TableCell>{formatDate(job.updatedAt)}</TableCell>
                          <TableCell>
                            {job.result ? (
                              <pre className="text-xs bg-brand-surface-muted rounded-md p-2 max-w-xs overflow-x-auto">
                                {JSON.stringify(job.result, null, 2)}
                              </pre>
                            ) : (
                              t("jobsPage.table.noResult")
                            )}
                          </TableCell>
                          <TableCell className="max-w-xs">
                            {job.error ? (
                              <div className="flex items-start gap-2 text-sm text-red-600">
                                <AlertTriangle className="w-4 h-4 shrink-0" />
                                <span>{job.error}</span>
                              </div>
                            ) : (
                              t("jobsPage.table.noResult")
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            {canRetry ? (
                              <Button
                                variant="outline"
                                size="sm"
                                className="gap-2"
                                onClick={() => retryMutation.mutate({ id: job.id })}
                                disabled={retryMutation.isPending}
                              >
                                <RefreshCcw className="h-4 w-4" />
                                {t("jobsPage.retry.label")}
                              </Button>
                            ) : (
                              <span className="text-xs text-brand-muted">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}

            {jobsQuery.hasNextPage && (
              <div className="flex justify-center border-t border-brand-border py-4">
                <Button
                  variant="ghost"
                  onClick={() => jobsQuery.fetchNextPage()}
                  disabled={jobsQuery.isFetchingNextPage}
                  className="gap-2"
                >
                  {jobsQuery.isFetchingNextPage ? t("common.loading") : t("jobsPage.list.loadMore")}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
