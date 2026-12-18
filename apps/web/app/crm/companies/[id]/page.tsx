"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Mail, Phone, Globe, Building2, Calendar, Users, Briefcase } from "lucide-react";
import { Button, Card, CardContent, CardHeader, CardTitle } from "@flowforge/ui";
import { TimelineCard } from "@flowforge/ui/components/timeline";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { PermissionGate } from "@/components/auth/permission-gate";
import { trpc } from "@/lib/trpc";
import { DeleteConfirmationDialog } from "@/components/common/delete-confirmation-dialog";
import { CreateContactDialog } from "@/components/crm/create-contact-dialog";
import { CreateDealDialog } from "@/components/crm/create-deal-dialog";
import { CreateTaskDialog } from "@/components/crm/create-task-dialog";
import { SendEmailDialog } from "@/components/crm/send-email-dialog";
import { useI18n } from "@/providers/i18n-provider";

export default function CompanyDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id ?? "";
  const { t } = useI18n();
  const [sendEmailOpen, setSendEmailOpen] = useState(false);

  // Fetch company data
  const { data: company, isLoading } = trpc.companies.getById.useQuery({ id });

  // Fetch activity timeline
  const timelineQuery = trpc.activity.customerTimeline.useInfiniteQuery(
    { entityType: "COMPANY", entityId: id, limit: 20 },
    { getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined },
  );

  // Delete mutation
  const deleteCompany = trpc.companies.delete.useMutation();

  const handleDelete = async () => {
    await deleteCompany.mutateAsync({ id });
    router.push("/crm/companies");
  };

  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="flex items-center justify-center py-12">
          <p className="text-brand-muted">{t("crm.companies.detail.loading")}</p>
        </div>
      </ProtectedRoute>
    );
  }

  if (!company) {
    return (
      <ProtectedRoute>
        <div className="space-y-4">
          <Button variant="ghost" onClick={() => router.back()}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            {t("crm.companies.detail.backToList")}
          </Button>
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-brand-muted">{t("crm.companies.detail.notFound")}</p>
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
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="sm" onClick={() => router.back()}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              {t("crm.companies.detail.back")}
            </Button>
            <div>
              <h1 className="text-3xl font-bold">{company.name}</h1>
              {company.industry && (
                <p className="text-brand-muted mt-1">{company.industry}</p>
              )}
            </div>
          </div>
          <div className="flex gap-2">
            <PermissionGate permission="companies.edit">
              <Button variant="outline" onClick={() => router.push(`/crm/companies/${id}/edit`)}>
                {t("common.actions.edit")}
              </Button>
            </PermissionGate>
            <PermissionGate permission="companies.delete">
              <DeleteConfirmationDialog
                title={t("crm.companies.detail.deleteTitle")}
                description={t("crm.companies.detail.deleteDescription", { name: company.name })}
                entityName={t("crm.companies.entity")}
                onConfirm={handleDelete}
              />
            </PermissionGate>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {/* Main Info */}
          <div className="md:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>{t("crm.companies.detail.information")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {company.website && (
                  <div className="flex items-center gap-3">
                    <Globe className="w-5 h-5 text-brand-muted" />
                    <div>
                      <p className="text-sm font-medium">{t("fields.website")}</p>
                      <a
                        href={company.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-primary hover:underline"
                      >
                        {company.website}
                      </a>
                    </div>
                  </div>
                )}
                {company.industry && (
                  <div className="flex items-center gap-3">
                    <Building2 className="w-5 h-5 text-brand-muted" />
                    <div>
                      <p className="text-sm font-medium">{t("crm.companies.detail.industry")}</p>
                      <p className="text-sm text-brand-muted">{company.industry}</p>
                    </div>
                  </div>
                )}
                {company.size && (
                  <div className="flex items-center gap-3">
                    <Users className="w-5 h-5 text-brand-muted" />
                    <div>
                      <p className="text-sm font-medium">{t("crm.companies.detail.size")}</p>
                      <p className="text-sm text-brand-muted">{company.size}</p>
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <Calendar className="w-5 h-5 text-brand-muted" />
                  <div>
                    <p className="text-sm font-medium">{t("crm.companies.detail.created")}</p>
                    <p className="text-sm text-brand-muted">
                      {new Date(company.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Timeline */}
            <TimelineCard
              items={timelineQuery.data?.pages.flatMap((page) => page.items) ?? []}
              isLoading={timelineQuery.isLoading || timelineQuery.isFetchingNextPage}
              error={timelineQuery.isError}
              hasMore={timelineQuery.hasNextPage}
              onLoadMore={() => void timelineQuery.fetchNextPage()}
            />
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>{t("crm.companies.detail.quickActions")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <PermissionGate permission="contacts.create">
                  <CreateContactDialog
                    companyId={id}
                    trigger={
                      <Button variant="outline" className="w-full justify-start">
                        <Users className="w-4 h-4 mr-2" />
                        {t("crm.companies.detail.addContact")}
                      </Button>
                    }
                  />
                </PermissionGate>
                <PermissionGate permission="deals.create">
                  <CreateDealDialog
                    companyId={id}
                    trigger={
                      <Button variant="outline" className="w-full justify-start">
                        <Briefcase className="w-4 h-4 mr-2" />
                        {t("crm.companies.detail.createDeal")}
                      </Button>
                    }
                  />
                </PermissionGate>
                <PermissionGate permission="tasks.create">
                  <CreateTaskDialog
                    defaultTitle={company?.name ? `${t("navigation.companies")}: ${company.name}` : ""}
                    trigger={
                      <Button variant="outline" className="w-full justify-start">
                        <Calendar className="w-4 h-4 mr-2" />
                        {t("crm.companies.detail.createTask")}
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
                  {t("crm.companies.detail.sendEmail")}
                </Button>
                <SendEmailDialog
                  open={sendEmailOpen}
                  onOpenChange={setSendEmailOpen}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("crm.companies.detail.related")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <p className="text-sm font-medium">{t("crm.companies.card.contacts")}</p>
                  <p className="text-sm text-brand-muted">
                    {t("crm.companies.detail.contacts", { count: company.contacts?.length ?? 0 })}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-medium">{t("crm.companies.card.deals")}</p>
                  <p className="text-sm text-brand-muted">
                    {t("crm.companies.detail.deals", { count: company.deals?.length ?? 0 })}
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
