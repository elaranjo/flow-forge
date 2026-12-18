"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { getSession } from "next-auth/react";
import Link from "next/link";
import { ArrowLeft, DollarSign, Calendar, TrendingUp, Mail } from "lucide-react";
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Label } from "@flowforge/ui";
import { TimelineCard } from "@flowforge/ui/components/timeline";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { PermissionGate } from "@/components/auth/permission-gate";
import { trpc } from "@/lib/trpc";
import { formatCurrencyDecimal } from "@/lib/format-currency";
import { DeleteConfirmationDialog } from "@/components/common/delete-confirmation-dialog";
import { CreateTaskDialog } from "@/components/crm/create-task-dialog";
import { SendEmailDialog } from "@/components/crm/send-email-dialog";
import { useI18n } from "@/providers/i18n-provider";
import { getApiBaseUrl } from "@/lib/env";

export default function DealDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id ?? "";
  const { t } = useI18n();
  const [sendEmailOpen, setSendEmailOpen] = useState(false);
  const [historicalCloseDate, setHistoricalCloseDate] = useState("");
  const [closeDateMessage, setCloseDateMessage] = useState("");
  const [savingCloseDate, setSavingCloseDate] = useState(false);
  const utils = trpc.useUtils();

  const { data: deal, isLoading } = trpc.deals.getById.useQuery({ id });

  const { data: activities } = trpc.activity.getByEntity.useQuery({
    entityType: "DEAL",
    entityId: id,
    limit: 20,
  });

  // Delete mutation
  const deleteDeal = trpc.deals.remove.useMutation();

  const handleDelete = async () => {
    await deleteDeal.mutateAsync({ id });
    router.push("/crm/deals");
  };

  async function recordHistoricalCloseDate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingCloseDate(true);
    setCloseDateMessage("");
    try {
      const session = await getSession();
      if (!session?.accessToken) throw new Error("Sua sessão expirou. Entre novamente.");
      const response = await fetch(`${getApiBaseUrl()}/deals/import/record-close-date`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ dealId: id, closeDate: historicalCloseDate }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message ?? "Não foi possível registrar a data.");
      setCloseDateMessage("Data histórica verificada e incluída nos indicadores do período.");
      await Promise.all([utils.deals.getById.invalidate({ id }), utils.analytics.getDataQualityRecords.invalidate()]);
    } catch (error) {
      setCloseDateMessage(error instanceof Error ? error.message : "Não foi possível registrar a data.");
    } finally {
      setSavingCloseDate(false);
    }
  }

  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="flex items-center justify-center py-12">
          <p className="text-brand-muted">{t("crm.deals.detail.loading")}</p>
        </div>
      </ProtectedRoute>
    );
  }

  if (!deal) {
    return (
      <ProtectedRoute>
        <div className="space-y-4">
          <Button variant="ghost" onClick={() => router.back()}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            {t("crm.deals.detail.backToList")}
          </Button>
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-brand-muted">{t("crm.deals.detail.notFound")}</p>
            </CardContent>
          </Card>
        </div>
      </ProtectedRoute>
    );
  }

  const statusColors = {
    QUALIFIED: 'bg-blue-100 text-blue-700',
    PROPOSAL: 'bg-yellow-100 text-yellow-700',
    NEGOTIATION: 'bg-orange-100 text-orange-700',
    WON: 'bg-green-100 text-green-700',
    LOST: 'bg-red-100 text-red-700',
  };

  return (
    <ProtectedRoute>
      <div className="p-4 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="sm" onClick={() => router.back()}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              {t("crm.deals.detail.back")}
            </Button>
            <div>
              <h1 className="text-3xl font-bold">{deal.title}</h1>
              <div className="flex items-center gap-2 mt-1">
                <span className={`text-xs px-2 py-1 rounded-full ${statusColors[deal.status]}`}>
                  {t(`crm.deals.stages.${deal.status}`)}
                </span>
                {deal.value && (
                  <span className="text-lg font-semibold text-green-600">
                    {deal.currencyCode ? formatCurrencyDecimal(deal.value, deal.currencyCode) : `${deal.value} · moeda pendente`}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <PermissionGate permission="deals.edit">
              <Button variant="outline" onClick={() => router.push(`/crm/deals/${id}/edit`)}>
                {t("common.actions.edit")}
              </Button>
            </PermissionGate>
            <PermissionGate permission="deals.delete">
              <DeleteConfirmationDialog
                title={t("crm.deals.detail.deleteTitle")}
                description={t("crm.deals.detail.deleteDescription", { name: deal.title })}
                entityName={t("crm.deals.entity")}
                onConfirm={handleDelete}
              />
            </PermissionGate>
          </div>
        </div>

        {deal.closeDateProvenance === "IMPORTED_UNVERIFIED" && (deal.status === "WON" || deal.status === "LOST") && (
          <Card>
            <CardHeader><CardTitle>Data histórica pendente de confirmação</CardTitle></CardHeader>
            <CardContent>
              <p className="mb-3 text-sm text-brand-muted">Esta oportunidade fechada veio de uma importação sem data de origem verificada. Ela não entra nos indicadores de fechamento por período até que a data original seja confirmada.</p>
              <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => void recordHistoricalCloseDate(event)}>
                <div className="space-y-2"><Label htmlFor="historical-close-date">Data de fechamento na fonte</Label><Input id="historical-close-date" type="date" value={historicalCloseDate} onChange={(event) => setHistoricalCloseDate(event.target.value)} required /></div>
                <Button type="submit" disabled={savingCloseDate || !historicalCloseDate}>{savingCloseDate ? "Salvando…" : "Confirmar data de origem"}</Button>
              </form>
              {closeDateMessage && <p role="status" className="mt-3 text-sm">{closeDateMessage}</p>}
            </CardContent>
          </Card>
        )}
        {deal.importBatchId && <p className="text-sm"><Link className="text-brand-primary underline" href={`/crm/deals/import?batchId=${encodeURIComponent(deal.importBatchId)}`}>Ver resumo atualizado da importação</Link></p>}

        <div className="grid gap-6 md:grid-cols-3">
          <div className="md:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>{t("crm.deals.detail.information")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {deal.value && (
                  <div className="flex items-center gap-3">
                    <DollarSign className="w-5 h-5 text-brand-muted" />
                    <div>
                      <p className="text-sm font-medium">{t("crm.deals.detail.value")}</p>
                      <p className="text-sm text-brand-muted">
                        {deal.currencyCode ? formatCurrencyDecimal(deal.value, deal.currencyCode) : `${deal.value} · moeda pendente`}
                      </p>
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <TrendingUp className="w-5 h-5 text-brand-muted" />
                  <div>
                    <p className="text-sm font-medium">{t("crm.deals.detail.stage")}</p>
                    <p className="text-sm text-brand-muted">{t(`crm.deals.stages.${deal.status}`)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Calendar className="w-5 h-5 text-brand-muted" />
                  <div>
                    <p className="text-sm font-medium">Previsão de fechamento</p>
                    <p className="text-sm text-brand-muted">{deal.expectedCloseAt ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(new Date(deal.expectedCloseAt)) : 'Não informada'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Calendar className="w-5 h-5 text-brand-muted" />
                  <div>
                    <p className="text-sm font-medium">{t("crm.deals.detail.created")}</p>
                    <p className="text-sm text-brand-muted">
                      {new Date(deal.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <TimelineCard items={(activities as any) || []} />
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>{t("crm.deals.detail.quickActions")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <PermissionGate permission="tasks.create">
                  <CreateTaskDialog
                    dealId={deal.id}
                    defaultTitle={deal.title ? `${t("navigation.deals")}: ${deal.title}` : ""}
                    trigger={
                      <Button variant="outline" className="w-full justify-start">
                        <Calendar className="w-4 h-4 mr-2" />
                        {t("crm.deals.detail.createTask")}
                      </Button>
                    }
                  />
                </PermissionGate>
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => setSendEmailOpen(true)}
                >
                  <Mail className="w-4 h-4 mr-2" />
                  {t("crm.deals.detail.sendEmail")}
                </Button>
                <PermissionGate permission="tasks.create">
                  <CreateTaskDialog
                    dealId={deal.id}
                    defaultTitle={deal.title ? `Reunião: ${deal.title}` : "Reunião"}
                    trigger={
                      <Button variant="outline" className="w-full justify-start">
                        <Calendar className="w-4 h-4 mr-2" />
                        {t("crm.deals.detail.scheduleMeeting")}
                      </Button>
                    }
                  />
                </PermissionGate>
                <SendEmailDialog
                  open={sendEmailOpen}
                  onOpenChange={setSendEmailOpen}
                  dealId={deal.id}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("crm.deals.detail.related")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <p className="text-sm font-medium">{t("crm.deals.detail.lead")}</p>
                  <p className="text-sm text-brand-muted">
                    {deal.leadId || t("crm.deals.detail.none")}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-medium">{t("crm.deals.detail.company")}</p>
                  <p className="text-sm text-brand-muted">
                    {t("crm.deals.detail.none")}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
