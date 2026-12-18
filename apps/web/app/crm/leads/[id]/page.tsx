"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Mail, Phone, Building2, Calendar, Tag, ArrowRight } from "lucide-react";
import { Button, Card, CardContent, CardHeader, CardTitle } from "@flowforge/ui";
import { TimelineCard } from "@flowforge/ui/components/timeline";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { PermissionGate } from "@/components/auth/permission-gate";
import { trpc } from "@/lib/trpc";
import { DeleteConfirmationDialog } from "@/components/common/delete-confirmation-dialog";
import { ConvertLeadToDealDialog } from "@/components/crm/convert-lead-to-deal-dialog";
import { CreateTaskDialog } from "@/components/crm/create-task-dialog";
import { SendEmailDialog } from "@/components/crm/send-email-dialog";
import { useI18n } from "@/providers/i18n-provider";

export default function LeadDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id ?? "";
  const { t } = useI18n();
  const [sendEmailOpen, setSendEmailOpen] = useState(false);

  // Fetch lead data
  const { data: lead, isLoading } = trpc.leads.getById.useQuery({ id });
  const { data: inboundConversations = [] } = trpc.inbox.getLeadConversations.useQuery({ leadId: id }, { enabled: Boolean(id) });
  const { data: emailThreads = [] } = trpc.emailMailbox.threadsForLead.useQuery({ leadId: id }, { enabled: Boolean(id) });

  // Fetch activity timeline
  const { data: activities } = trpc.activity.getByEntity.useQuery({
    entityType: "LEAD",
    entityId: id,
    limit: 20,
  });

  // Delete mutation
  const deleteLead = trpc.leads.remove.useMutation();

  const handleDelete = async () => {
    await deleteLead.mutateAsync({ id });
    router.push("/crm/leads");
  };

  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="flex items-center justify-center py-12">
          <p className="text-brand-muted">{t("crm.leads.detail.loading")}</p>
        </div>
      </ProtectedRoute>
    );
  }

  if (!lead) {
    return (
      <ProtectedRoute>
        <div className="p-4 space-y-4">
          <Button variant="ghost" onClick={() => router.back()}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            {t("crm.leads.detail.backToList")}
          </Button>
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-brand-muted">{t("crm.leads.detail.notFound")}</p>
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
              {t("crm.leads.detail.back")}
            </Button>
            <div>
              <h1 className="text-3xl font-bold">{lead.name}</h1>
              <div className="flex items-center gap-2 mt-1">
                <span className={`text-xs px-2 py-1 rounded-full ${lead.status === 'NEW' ? 'bg-blue-100 text-blue-700' :
                  lead.status === 'IN_PROGRESS' ? 'bg-yellow-100 text-yellow-700' :
                    lead.status === 'CONVERTED' ? 'bg-green-100 text-green-700' :
                      'bg-gray-100 text-gray-700'
                  }`}>
                  {t(`crm.leads.statuses.${lead.status}`)}
                </span>
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <PermissionGate permission="leads.edit">
              <Button variant="outline" onClick={() => router.push(`/crm/leads/${id}/edit`)}>
                {t("common.actions.edit")}
              </Button>
            </PermissionGate>
            <PermissionGate permission="leads.delete">
              <DeleteConfirmationDialog
                title={t("crm.leads.detail.deleteTitle")}
                description={t("crm.leads.detail.deleteDescription", { name: lead.name })}
                entityName={t("crm.leads.entity")}
                onConfirm={handleDelete}
              />
            </PermissionGate>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {/* Main Info */}
          <div className="md:col-span-2 space-y-6">
            {inboundConversations.length > 0 && (
              <Card>
                <CardHeader><CardTitle>{t("crm.leads.detail.inboundConversations")}</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  {inboundConversations.map((conversation) => (
                    <Link key={conversation.id} href={`/inbox?conversationId=${encodeURIComponent(conversation.id)}`} className="block rounded-md border border-brand-border p-3 hover:bg-brand-muted/10">
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span>{conversation.customerNumber || conversation.id}</span>
                        <span className="text-brand-muted">{conversation.status}</span>
                      </div>
                      {conversation.messages[0]?.content && <p className="mt-1 truncate text-sm text-brand-muted">{conversation.messages[0].content}</p>}
                    </Link>
                  ))}
                </CardContent>
              </Card>
            )}
            {emailThreads.length > 0 && (
              <Card>
                <CardHeader><CardTitle>{t("crm.leads.detail.emailHistory")}</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  {emailThreads.map((thread) => (
                    <article key={thread.id} className="rounded-md border border-brand-border p-3">
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="font-medium">{thread.subject || "(sem assunto)"}</span>
                        <span className="text-brand-muted">{thread.mailbox.email}</span>
                      </div>
                      {thread.messages[0]?.textBody && <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-sm text-brand-muted">{thread.messages[0].textBody}</p>}
                    </article>
                  ))}
                </CardContent>
              </Card>
            )}
            <Card>
              <CardHeader>
                <CardTitle>{t("crm.leads.detail.contactInformation")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {lead.email && (
                  <div className="flex items-center gap-3">
                    <Mail className="w-5 h-5 text-brand-muted" />
                    <div>
                      <p className="text-sm font-medium">{t("fields.email")}</p>
                      <p className="text-sm text-brand-muted">{lead.email}</p>
                    </div>
                  </div>
                )}
                {lead.company && (
                  <div className="flex items-center gap-3">
                    <Building2 className="w-5 h-5 text-brand-muted" />
                    <div>
                      <p className="text-sm font-medium">{t("crm.leads.detail.company")}</p>
                      <p className="text-sm text-brand-muted">{lead.company}</p>
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <Calendar className="w-5 h-5 text-brand-muted" />
                  <div>
                    <p className="text-sm font-medium">{t("crm.leads.detail.created")}</p>
                    <p className="text-sm text-brand-muted">
                      {new Date(lead.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Timeline */}
            <TimelineCard items={(activities as any) || []} />
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>{t("crm.leads.detail.quickActions")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <PermissionGate permission="deals.create">
                  <ConvertLeadToDealDialog
                    leadId={lead.id}
                    leadName={lead.name}
                    trigger={
                      <Button variant="outline" className="w-full justify-start">
                        <ArrowRight className="w-4 h-4 mr-2" />
                        {t("crm.leads.detail.convertToDeal")}
                      </Button>
                    }
                  />
                </PermissionGate>
                <PermissionGate permission="tasks.create">
                  <CreateTaskDialog
                    leadId={lead.id}
                    defaultTitle={lead.name ? `${t("navigation.leads")}: ${lead.name}` : ""}
                    trigger={
                      <Button variant="outline" className="w-full justify-start">
                        <Calendar className="w-4 h-4 mr-2" />
                        {t("crm.leads.detail.createTask")}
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
                  {t("crm.leads.detail.sendEmail")}
                </Button>
                <SendEmailDialog
                  open={sendEmailOpen}
                  onOpenChange={setSendEmailOpen}
                  leadId={lead.id}
                  recipientEmail={lead.email || ""}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("crm.leads.detail.related")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <p className="text-sm font-medium">{t("crm.leads.detail.owner")}</p>
                  <p className="text-sm text-brand-muted">
                    {lead.ownerId || t("crm.leads.detail.unassigned")}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-medium">{t("navigation.deals")}</p>
                  <p className="text-sm text-brand-muted">
                    {t("crm.leads.detail.deals", { count: 0 })}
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
