"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Mail, Phone, Building2, Calendar, Briefcase } from "lucide-react";
import { Button, Card, CardContent, CardHeader, CardTitle, useToast } from "@flowforge/ui";
import { TimelineCard } from "@flowforge/ui/components/timeline";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { PermissionGate } from "@/components/auth/permission-gate";
import { trpc } from "@/lib/trpc";
import { DeleteConfirmationDialog } from "@/components/common/delete-confirmation-dialog";
import { CreateDealDialog } from "@/components/crm/create-deal-dialog";
import { CreateTaskDialog } from "@/components/crm/create-task-dialog";
import { SendEmailDialog } from "@/components/crm/send-email-dialog";
import { useI18n } from "@/providers/i18n-provider";

export default function ContactDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id ?? "";
  const { t } = useI18n();
  const { toast } = useToast();
  const [sendEmailOpen, setSendEmailOpen] = useState(false);

  const { data: contact, isLoading } = trpc.contacts.getById.useQuery({ id });

  const timelineQuery = trpc.activity.customerTimeline.useInfiniteQuery(
    { entityType: "CONTACT", entityId: id, limit: 20 },
    { getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined },
  );

  // Delete mutation
  const deleteContact = trpc.contacts.delete.useMutation();

  const handleDelete = async () => {
    await deleteContact.mutateAsync({ id });
    router.push("/crm/contacts");
  };

  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="flex items-center justify-center py-12">
          <p className="text-brand-muted">{t("crm.contacts.detail.loading")}</p>
        </div>
      </ProtectedRoute>
    );
  }

  if (!contact) {
    return (
      <ProtectedRoute>
        <div className="space-y-4">
          <Button variant="ghost" onClick={() => router.back()}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            {t("crm.contacts.detail.backToList")}
          </Button>
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-brand-muted">{t("crm.contacts.detail.notFound")}</p>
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
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="sm" onClick={() => router.back()}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              {t("crm.contacts.detail.back")}
            </Button>
            <div>
              <h1 className="text-3xl font-bold">{contact.name}</h1>
              <div className="flex items-center gap-2 mt-1">
                <span className={`text-xs px-2 py-1 rounded-full ${contact.type === 'B2B' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'
                  }`}>
                  {t(`crm.contacts.types.${contact.type}`)}
                </span>
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <PermissionGate permission="contacts.edit">
              <Button variant="outline" onClick={() => router.push(`/crm/contacts/${id}/edit`)}>
                {t("common.actions.edit")}
              </Button>
            </PermissionGate>
            <PermissionGate permission="contacts.delete">
              <DeleteConfirmationDialog
                title={t("crm.contacts.detail.deleteTitle")}
                description={t("crm.contacts.detail.deleteDescription", { name: contact.name })}
                entityName={t("crm.contacts.entity")}
                onConfirm={handleDelete}
              />
            </PermissionGate>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          <div className="md:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>{t("crm.contacts.detail.information")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {contact.email && (
                  <div className="flex items-center gap-3">
                    <Mail className="w-5 h-5 text-brand-muted" />
                    <div>
                      <p className="text-sm font-medium">{t("fields.email")}</p>
                      <a href={`mailto:${contact.email}`} className="text-sm text-primary hover:underline">
                        {contact.email}
                      </a>
                    </div>
                  </div>
                )}
                {contact.phone && (
                  <div className="flex items-center gap-3">
                    <Phone className="w-5 h-5 text-brand-muted" />
                    <div>
                      <p className="text-sm font-medium">{t("crm.contacts.detail.phone")}</p>
                      <a href={`tel:${contact.phone}`} className="text-sm text-primary hover:underline">
                        {contact.phone}
                      </a>
                    </div>
                  </div>
                )}
                {contact.position && (
                  <div className="flex items-center gap-3">
                    <Briefcase className="w-5 h-5 text-brand-muted" />
                    <div>
                      <p className="text-sm font-medium">{t("crm.contacts.detail.position")}</p>
                      <p className="text-sm text-brand-muted">{contact.position}</p>
                    </div>
                  </div>
                )}
                {contact.company && (
                  <div className="flex items-center gap-3">
                    <Building2 className="w-5 h-5 text-brand-muted" />
                    <div>
                      <p className="text-sm font-medium">{t("crm.contacts.detail.company")}</p>
                      <p className="text-sm text-brand-muted">{contact.company.name}</p>
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <Calendar className="w-5 h-5 text-brand-muted" />
                  <div>
                    <p className="text-sm font-medium">{t("crm.contacts.detail.created")}</p>
                    <p className="text-sm text-brand-muted">
                      {new Date(contact.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <TimelineCard
              items={timelineQuery.data?.pages.flatMap((page) => page.items) ?? []}
              isLoading={timelineQuery.isLoading || timelineQuery.isFetchingNextPage}
              error={timelineQuery.isError}
              hasMore={timelineQuery.hasNextPage}
              onLoadMore={() => void timelineQuery.fetchNextPage()}
            />
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>{t("crm.contacts.detail.quickActions")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => setSendEmailOpen(true)}
                >
                  <Mail className="w-4 h-4 mr-2" />
                  {t("crm.contacts.detail.sendEmail")}
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => {
                    if (contact.phone) {
                      window.location.href = `tel:${contact.phone}`;
                    } else {
                      toast({
                        variant: "error",
                        title: t("crm.contacts.detail.phone"),
                        description: t("validation.required", { field: t("crm.contacts.detail.phone") }),
                      });
                    }
                  }}
                >
                  <Phone className="w-4 h-4 mr-2" />
                  {t("crm.contacts.detail.call")}
                </Button>
                <PermissionGate permission="deals.create">
                  <CreateDealDialog
                    contactId={id}
                    companyId={contact.companyId || undefined}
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
                    defaultTitle={contact.name ? `${t("crm.contacts.entity")}: ${contact.name}` : ""}
                    trigger={
                      <Button variant="outline" className="w-full justify-start">
                        <Calendar className="w-4 h-4 mr-2" />
                        {t("crm.contacts.detail.createTask")}
                      </Button>
                    }
                  />
                </PermissionGate>
                <SendEmailDialog
                  open={sendEmailOpen}
                  onOpenChange={setSendEmailOpen}
                  recipientEmail={contact.email || ""}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("crm.contacts.detail.related")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <p className="text-sm font-medium">{t("navigation.deals")}</p>
                  <p className="text-sm text-brand-muted">
                    {t("crm.contacts.detail.deals", { count: contact.deals?.length ?? 0 })}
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
