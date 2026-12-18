"use client";

import Link from "next/link";

import { ProtectedRoute } from "@/components/auth/protected-route";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Button } from "@flowforge/ui";
import { useI18n } from "@/providers/i18n-provider";
import { trpc } from "@/lib/trpc";

export default function SettingsIndexPage() {
  const { t } = useI18n();
  const { data: tenantData, isLoading: isTenantLoading } = trpc.tenant.getTenant.useQuery();
  const tenantPlan = tenantData?.tenant?.plan as string | undefined;
  const isEssentialPlan = tenantPlan === "ESSENTIAL";

  return (
    <ProtectedRoute>
      <div className="p-4 space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("settings.title")}</h1>
          <p className="text-sm text-brand-muted">{t("settings.description")}</p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Privacidade e dados</CardTitle>
              <CardDescription>Solicite e acompanhe a exportação dos seus dados ou, como administrador, do tenant.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="secondary">
                <Link href="/settings/privacy">Gerenciar dados</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Receita e previsão</CardTitle>
              <CardDescription>Fuso de relatórios, moeda legada, metas e premissas de pipeline.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="secondary">
                <Link href="/settings/revenue">Configurar métricas</Link>
              </Button>
            </CardContent>
          </Card>

          <Card className={isEssentialPlan ? "opacity-70" : undefined}>
            <CardHeader>
              <CardTitle>{t("settings.cards.branding.title")}</CardTitle>
              <CardDescription>{t("settings.cards.branding.description")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {isEssentialPlan ? (
                <p className="text-sm text-brand-muted">{t("settings.planGate.unavailableDescription")}</p>
              ) : (
                <Button asChild>
                  <Link href="/settings/branding">{t("settings.cards.branding.cta")}</Link>
                </Button>
              )}
            </CardContent>
          </Card>

          <Card className={isEssentialPlan ? "opacity-70" : undefined}>
            <CardHeader>
              <CardTitle>{t("settings.cards.domains.title")}</CardTitle>
              <CardDescription>{t("settings.cards.domains.description")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {isEssentialPlan ? (
                <p className="text-sm text-brand-muted">{t("settings.planGate.unavailableDescription")}</p>
              ) : (
                <Button asChild variant="secondary">
                  <Link href="/settings/domains">{t("settings.cards.domains.cta")}</Link>
                </Button>
              )}
            </CardContent>
          </Card>

          <Card className={isEssentialPlan ? "opacity-70" : undefined}>
            <CardHeader>
              <CardTitle>{t("settings.cards.pipelines.title")}</CardTitle>
              <CardDescription>{t("settings.cards.pipelines.description")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {isEssentialPlan ? (
                <p className="text-sm text-brand-muted">{t("settings.planGate.unavailableDescription")}</p>
              ) : (
                <Button asChild variant="secondary">
                  <Link href="/settings/pipelines">{t("settings.cards.pipelines.cta")}</Link>
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("settings.cards.services.title")}</CardTitle>
              <CardDescription>{t("settings.cards.services.description")}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="secondary">
                <Link href="/settings/services">{t("settings.cards.services.cta")}</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("settings.cards.integrations.title")}</CardTitle>
              <CardDescription>{t("settings.cards.integrations.description")}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="secondary">
                <Link href="/settings/integrations">{t("settings.cards.integrations.cta")}</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("settings.cards.users.title")}</CardTitle>
              <CardDescription>{t("settings.cards.users.description")}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="secondary">
                <Link href="/settings/users">{t("settings.cards.users.cta")}</Link>
              </Button>
            </CardContent>
          </Card>

          <Card className={isEssentialPlan ? "opacity-70" : undefined}>
            <CardHeader>
              <CardTitle>{t("settings.cards.permissions.title")}</CardTitle>
              <CardDescription>{t("settings.cards.permissions.description")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {isEssentialPlan ? (
                <p className="text-sm text-brand-muted">{t("settings.planGate.unavailableDescription")}</p>
              ) : (
                <Button asChild variant="secondary">
                  <Link href="/settings/permissions">{t("settings.cards.permissions.cta")}</Link>
                </Button>
              )}
            </CardContent>
          </Card>

          <Card className={isEssentialPlan ? "opacity-70" : undefined}>
            <CardHeader>
              <CardTitle>{t("settings.cards.auditLogs.title")}</CardTitle>
              <CardDescription>{t("settings.cards.auditLogs.description")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {isEssentialPlan ? (
                <p className="text-sm text-brand-muted">{t("settings.planGate.unavailableDescription")}</p>
              ) : (
                <Button asChild variant="secondary">
                  <Link href="/settings/audit-logs">{t("settings.cards.auditLogs.cta")}</Link>
                </Button>
              )}
            </CardContent>
          </Card>

          <Card className={isEssentialPlan ? "opacity-70" : undefined}>
            <CardHeader>
              <CardTitle>{t("settings.cards.sso.title")}</CardTitle>
              <CardDescription>{t("settings.cards.sso.description")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {isEssentialPlan ? (
                <p className="text-sm text-brand-muted">{t("settings.planGate.unavailableDescription")}</p>
              ) : (
                <Button asChild variant="secondary">
                  <Link href="/settings/sso">{t("settings.cards.sso.cta")}</Link>
                </Button>
              )}
            </CardContent>
          </Card>

          <Card className={isEssentialPlan ? "opacity-70" : undefined}>
            <CardHeader>
              <CardTitle>{t("settings.cards.encryption.title")}</CardTitle>
              <CardDescription>{t("settings.cards.encryption.description")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {isEssentialPlan ? (
                <p className="text-sm text-brand-muted">{t("settings.planGate.unavailableDescription")}</p>
              ) : (
                <Button asChild variant="secondary">
                  <Link href="/settings/security/encryption">{t("settings.cards.encryption.cta")}</Link>
                </Button>
              )}
            </CardContent>
          </Card>

          <Card className={isEssentialPlan ? "opacity-70" : undefined}>
            <CardHeader>
              <CardTitle>{t("settings.cards.apiKeys.title")}</CardTitle>
              <CardDescription>{t("settings.cards.apiKeys.description")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {isEssentialPlan ? (
                <p className="text-sm text-brand-muted">{t("settings.planGate.unavailableDescription")}</p>
              ) : (
                <Button asChild variant="secondary">
                  <Link href="/settings/api-keys">{t("settings.cards.apiKeys.cta")}</Link>
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("settings.cards.emailTemplates.title")}</CardTitle>
              <CardDescription>{t("settings.cards.emailTemplates.description")}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="secondary">
                <Link href="/settings/email-templates">{t("settings.cards.emailTemplates.cta")}</Link>
              </Button>
            </CardContent>
          </Card>

        </div>
      </div>
    </ProtectedRoute>
  );
}
