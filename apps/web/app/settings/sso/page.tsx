"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { trpc } from "@/lib/trpc";
import { useI18n } from "@/providers/i18n-provider";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@flowforge/ui";
import { Button } from "@flowforge/ui";
import { Input } from "@flowforge/ui";
import { Label } from "@flowforge/ui";
import { useToast } from "@flowforge/ui";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { Shield, CheckCircle, AlertCircle } from "lucide-react";

type SSOProvider = "OKTA" | "AZURE_AD" | "SAML";

interface SSOConfig {
  [key: string]: string;
}

export default function SSOPage() {
  return (
    <ProtectedRoute>
      <SSOPageContent />
    </ProtectedRoute>
  );
}

function SSOPageContent() {
  const { t } = useI18n();
  const router = useRouter();
  const { toast } = useToast();
  const utils = trpc.useUtils();
  const { data: tenantData } = trpc.tenant.getTenant.useQuery();
  const tenantPlan = tenantData?.tenant?.plan || "ESSENTIAL";
  const isEssentialPlan = tenantPlan === "ESSENTIAL";

  const { data: providers, isLoading } = trpc.sso.getProviders.useQuery(
    undefined,
    { enabled: !isEssentialPlan }
  );

  const [enabled, setEnabled] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<SSOProvider | null>(null);
  const [config, setConfig] = useState<SSOConfig>({});

  const createProviderMutation = trpc.sso.createProvider.useMutation();
  const updateProviderMutation = trpc.sso.updateProvider.useMutation();

  const handleMutationSuccess = () => {
    toast({
      title: t("settings.sso.updateSuccess"),
      description: t("settings.sso.updateSuccessDescription"),
    });
    utils.sso.getProviders.invalidate();
  };

  const handleMutationError = (error: { message: string }) => {
    toast({
      title: t("legacy.settings.sso.sessions.toasts.errorTitle"),
      description: error.message,
      variant: "error",
    });
  };

  const handleSave = () => {
    if (!selectedProvider && enabled) {
      toast({
        title: t("legacy.settings.sso.sessions.toasts.errorTitle"),
        description: t("settings.sso.selectProviderError"),
        variant: "error",
      });
      return;
    }

    if (!enabled) {
      toast({
        title: t("legacy.settings.sso.page.disabledTitle"),
        description: t("legacy.settings.sso.page.disabledDescription"),
      });
      return;
    }

    const existingProvider = providers?.find(p => p.provider === selectedProvider);

    if (existingProvider) {
      updateProviderMutation.mutate({
        providerId: existingProvider.id,
        enabled,
        ...config,
      }, {
        onSuccess: handleMutationSuccess,
        onError: handleMutationError,
      });
    } else {
      createProviderMutation.mutate({
        provider: selectedProvider!,
        name: selectedProvider === 'OKTA' ? 'Okta' : selectedProvider === 'AZURE_AD' ? 'Azure AD' : 'SAML 2.0',
        enabled,
        entryPoint: config.ssoUrl,
        issuer: config.entityId,
        cert: config.certificate,
        clientId: config.clientId,
        clientSecret: config.clientSecret,
        jitEnabled: true,
        defaultRole: 'MEMBER',
      }, {
        onSuccess: handleMutationSuccess,
        onError: handleMutationError,
      });
    }
  };

  if (isEssentialPlan) {
    return (
      <div className="container mx-auto py-8 px-4">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">{t("settings.sso.title")}</h1>
          <p className="text-brand-muted">{t("settings.sso.description")}</p>
        </div>

        <Card className="border-brand-border bg-brand-surface/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              {t("settings.planGate.unavailableTitle")}
            </CardTitle>
            <CardDescription>
              {t("settings.planGate.unavailableDescription")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => router.push("/settings/billing")}>
              {t("settings.planGate.upgradeCta")}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="container mx-auto py-8 px-4">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">{t("settings.sso.title")}</h1>
          <p className="text-brand-muted">{t("settings.sso.description")}</p>
        </div>
        <Card>
          <CardContent className="py-8">
            <p className="text-center text-brand-muted">{t("common.loading")}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 px-4">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">{t("settings.sso.title")}</h1>
        <p className="text-brand-muted">{t("settings.sso.description")}</p>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              {t("settings.sso.statusTitle")}
            </CardTitle>
            <CardDescription>{t("settings.sso.statusDescription")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {enabled ? (
                  <CheckCircle className="h-5 w-5 text-green-500" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-brand-muted" />
                )}
                <div>
                  <p className="font-medium">
                    {enabled ? t("settings.sso.enabled") : t("settings.sso.disabled")}
                  </p>
                  <p className="text-sm text-brand-muted">
                    {enabled
                      ? t("settings.sso.enabledDescription")
                      : t("settings.sso.disabledDescription")}
                  </p>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-brand-primary/20 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-primary"></div>
              </label>
            </div>
          </CardContent>
        </Card>

        {enabled && (
          <>
            <Card>
              <CardHeader>
                <CardTitle>{t("settings.sso.providerTitle")}</CardTitle>
                <CardDescription>{t("settings.sso.providerDescription")}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <button
                    onClick={() => setSelectedProvider("OKTA")}
                    className={`p-6 border-2 rounded-lg transition-all ${
                      selectedProvider === "OKTA"
                        ? "border-brand-primary bg-brand-primary/10"
                        : "border-brand-border hover:border-brand-primary/50"
                    }`}
                  >
                    <div className="text-center">
                      <Shield className="h-8 w-8 mx-auto mb-2" />
                      <p className="font-semibold">{t("legacy.settings.sso.page.providerNames.okta")}</p>
                      <p className="text-sm text-brand-muted mt-1">
                        {t("settings.sso.oktaDescription")}
                      </p>
                    </div>
                  </button>

                  <button
                    onClick={() => setSelectedProvider("AZURE_AD")}
                    className={`p-6 border-2 rounded-lg transition-all ${
                      selectedProvider === "AZURE_AD"
                        ? "border-brand-primary bg-brand-primary/10"
                        : "border-brand-border hover:border-brand-primary/50"
                    }`}
                  >
                    <div className="text-center">
                      <Shield className="h-8 w-8 mx-auto mb-2" />
                      <p className="font-semibold">{t("legacy.settings.sso.page.providerNames.azure")}</p>
                      <p className="text-sm text-brand-muted mt-1">
                        {t("settings.sso.azureDescription")}
                      </p>
                    </div>
                  </button>

                  <button
                    onClick={() => setSelectedProvider("SAML")}
                    className={`p-6 border-2 rounded-lg transition-all ${
                      selectedProvider === "SAML"
                        ? "border-brand-primary bg-brand-primary/10"
                        : "border-brand-border hover:border-brand-primary/50"
                    }`}
                  >
                    <div className="text-center">
                      <Shield className="h-8 w-8 mx-auto mb-2" />
                      <p className="font-semibold">{t("legacy.settings.sso.page.providerNames.saml")}</p>
                      <p className="text-sm text-brand-muted mt-1">
                        {t("settings.sso.samlDescription")}
                      </p>
                    </div>
                  </button>
                </div>
              </CardContent>
            </Card>

            {selectedProvider === "OKTA" && (
              <Card>
                <CardHeader>
                  <CardTitle>{t("settings.sso.oktaConfigTitle")}</CardTitle>
                  <CardDescription>{t("settings.sso.oktaConfigDescription")}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label htmlFor="okta-domain">{t("settings.sso.oktaDomain")}</Label>
                    <Input
                      id="okta-domain"
                      placeholder={t("legacy.settings.sso.page.placeholders.oktaDomain")}
                      value={config.domain || ""}
                      onChange={(e) => setConfig({ ...config, domain: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="okta-client-id">{t("settings.sso.clientId")}</Label>
                    <Input
                      id="okta-client-id"
                      placeholder={t("legacy.settings.sso.page.placeholders.clientIdShort")}
                      value={config.clientId || ""}
                      onChange={(e) => setConfig({ ...config, clientId: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="okta-client-secret">{t("settings.sso.clientSecret")}</Label>
                    <Input
                      id="okta-client-secret"
                      type="password"
                      placeholder={t("legacy.settings.sso.page.placeholders.clientSecret")}
                      value={config.clientSecret || ""}
                      onChange={(e) => setConfig({ ...config, clientSecret: e.target.value })}
                    />
                  </div>
                </CardContent>
              </Card>
            )}

            {selectedProvider === "AZURE_AD" && (
              <Card>
                <CardHeader>
                  <CardTitle>{t("settings.sso.azureConfigTitle")}</CardTitle>
                  <CardDescription>{t("settings.sso.azureConfigDescription")}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label htmlFor="azure-tenant-id">{t("settings.sso.tenantId")}</Label>
                    <Input
                      id="azure-tenant-id"
                      placeholder={t("legacy.settings.sso.page.placeholders.tenantId")}
                      value={config.tenantId || ""}
                      onChange={(e) => setConfig({ ...config, tenantId: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="azure-client-id">{t("settings.sso.clientId")}</Label>
                    <Input
                      id="azure-client-id"
                      placeholder={t("legacy.settings.sso.page.placeholders.clientIdLong")}
                      value={config.clientId || ""}
                      onChange={(e) => setConfig({ ...config, clientId: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="azure-client-secret">{t("settings.sso.clientSecret")}</Label>
                    <Input
                      id="azure-client-secret"
                      type="password"
                      placeholder={t("legacy.settings.sso.page.placeholders.clientSecret")}
                      value={config.clientSecret || ""}
                      onChange={(e) => setConfig({ ...config, clientSecret: e.target.value })}
                    />
                  </div>
                </CardContent>
              </Card>
            )}

            {selectedProvider === "SAML" && (
              <Card>
                <CardHeader>
                  <CardTitle>{t("settings.sso.samlConfigTitle")}</CardTitle>
                  <CardDescription>{t("settings.sso.samlConfigDescription")}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label htmlFor="saml-entity-id">{t("settings.sso.entityId")}</Label>
                    <Input
                      id="saml-entity-id"
                      placeholder={t("legacy.settings.sso.page.placeholders.entityId")}
                      value={config.entityId || ""}
                      onChange={(e) => setConfig({ ...config, entityId: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="saml-sso-url">{t("settings.sso.ssoUrl")}</Label>
                    <Input
                      id="saml-sso-url"
                      placeholder={t("legacy.settings.sso.page.placeholders.ssoUrl")}
                      value={config.ssoUrl || ""}
                      onChange={(e) => setConfig({ ...config, ssoUrl: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="saml-certificate">{t("settings.sso.certificate")}</Label>
                    <textarea
                      id="saml-certificate"
                      className="w-full min-h-[120px] px-3 py-2 border border-brand-border rounded-md"
                      placeholder={t("legacy.settings.sso.page.placeholders.certificate")}
                      value={config.certificate || ""}
                      onChange={(e) => setConfig({ ...config, certificate: e.target.value })}
                    />
                  </div>
                </CardContent>
              </Card>
            )}

            <Card className="bg-blue-50 border-blue-200">
              <CardContent className="py-4">
                <div className="flex gap-3">
                  <AlertCircle className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-blue-900">
                    <p className="font-semibold mb-1">{t("settings.sso.infoTitle")}</p>
                    <p>{t("settings.sso.infoDescription")}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </>
        )}

        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={() => router.push("/settings")}>
            {t("common.actions.cancel")}
          </Button>
          <Button
            onClick={handleSave}
            disabled={createProviderMutation.isPending || updateProviderMutation.isPending}
          >
            {(createProviderMutation.isPending || updateProviderMutation.isPending)
              ? t("common.actions.saving")
              : t("common.actions.save")}
          </Button>
        </div>
      </div>
    </div>
  );
}
