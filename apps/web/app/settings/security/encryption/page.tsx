"use client";

import * as React from "react";
import { useState } from "react";
import { Shield, Key, Database, RefreshCw, AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Button, Badge, useToast } from "@flowforge/ui";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { trpc } from "@/lib/trpc";
import { useI18n } from "@/providers/i18n-provider";

export default function EncryptionSettingsPage() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [showRotateDialog, setShowRotateDialog] = useState(false);
  const [isRotating, setIsRotating] = useState(false);

  const { data: tenantData } = trpc.tenant.getTenant.useQuery();
  const tenantPlan = tenantData?.tenant?.plan as string | undefined;
  const isEssentialPlan = tenantPlan === "ESSENTIAL";

  const utils = trpc.useUtils();

  const { data: encryptionStatus, isLoading } = trpc.security.encryption.getStatus.useQuery(
    undefined,
    { enabled: !isEssentialPlan }
  );

  const { data: keyHistory } = trpc.security.encryption.getKeyHistory.useQuery(
    { limit: 5 },
    { enabled: !isEssentialPlan }
  );

  const { data: encryptedFields } = trpc.security.encryption.getEncryptedFields.useQuery(
    undefined,
    { enabled: !isEssentialPlan }
  );

  const rotateKeyMutation = trpc.security.encryption.rotateKey.useMutation({
    onSuccess: () => {
      utils.security.encryption.getStatus.invalidate();
      utils.security.encryption.getKeyHistory.invalidate();
      setShowRotateDialog(false);
      setIsRotating(false);
      toast({
        title: t("legacy.settings.encryption.toasts.rotatedTitle"),
        description: t("legacy.settings.encryption.toasts.rotatedDescription"),
        variant: "default",
      });
    },
    onError: (error) => {
      setIsRotating(false);
      console.error('Key rotation failed:', error);
      toast({
        title: t("legacy.settings.encryption.toasts.rotateErrorTitle"),
        description: error.message,
        variant: "error",
      });
    },
  });

  const handleRotateKey = () => {
    setIsRotating(true);
    rotateKeyMutation.mutate({ confirm: true });
  };

  if (isEssentialPlan) {
    return (
      <ProtectedRoute>
        <div className="p-4 space-y-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{t("legacy.settings.encryption.title")}</h1>
            <p className="text-sm text-brand-muted">{t("legacy.settings.encryption.proOnly")}</p>
          </div>
          <Card>
            <CardContent className="p-8 text-center">
              <Shield className="h-12 w-12 mx-auto mb-4 text-brand-muted" />
              <p className="text-brand-muted">{t("legacy.settings.encryption.upgradeMessage")}</p>
            </CardContent>
          </Card>
        </div>
      </ProtectedRoute>
    );
  }

  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="p-4 space-y-6">
          <div className="animate-pulse">
            <div className="h-8 bg-brand-surface rounded w-1/4 mb-2"></div>
            <div className="h-4 bg-brand-surface rounded w-1/2"></div>
          </div>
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
            <h1 className="text-2xl font-semibold tracking-tight">{t("legacy.settings.encryption.title")}</h1>
            <p className="text-sm text-brand-muted">
              {t("legacy.settings.encryption.description")}
            </p>
          </div>
          <Button
            onClick={() => setShowRotateDialog(true)}
            variant="outline"
            className="gap-2"
          >
            <RefreshCw className="h-4 w-4" />
            {t("legacy.settings.encryption.rotateButton")}
          </Button>
        </div>

        {/* Status Cards */}
        <div className="grid gap-4 md:grid-cols-3">
          {/* Encryption Status */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{t("legacy.settings.encryption.status")}</CardTitle>
              <Shield className="h-4 w-4 text-brand-muted" />
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                {encryptionStatus?.enabled ? (
                  <>
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                    <span className="text-2xl font-bold">{t("legacy.settings.encryption.active")}</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-5 w-5 text-yellow-500" />
                    <span className="text-2xl font-bold">{t("legacy.settings.encryption.inactive")}</span>
                  </>
                )}
              </div>
              <p className="text-xs text-brand-muted mt-1">
                {t("legacy.settings.encryption.algorithm")}
              </p>
            </CardContent>
          </Card>

          {/* Current Key Version */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{t("legacy.settings.encryption.keyVersion")}</CardTitle>
              <Key className="h-4 w-4 text-brand-muted" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {encryptionStatus?.currentKeyVersion || 'N/A'}
              </div>
              <p className="text-xs text-brand-muted mt-1">
                {t("legacy.settings.encryption.currentKey")}
              </p>
            </CardContent>
          </Card>

          {/* Encrypted Fields */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{t("legacy.settings.encryption.encryptedFields")}</CardTitle>
              <Database className="h-4 w-4 text-brand-muted" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {encryptionStatus?.totalEncryptedFields || 0}
              </div>
              <p className="text-xs text-brand-muted mt-1">
                {t("legacy.settings.encryption.protectedRecords")}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Last Rotation */}
        {encryptionStatus?.lastRotation && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5" />
                {t("legacy.settings.encryption.lastRotation")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-brand-muted">
                {new Date(encryptionStatus.lastRotation).toLocaleString('pt-BR', {
                  dateStyle: 'long',
                  timeStyle: 'short',
                })}
              </p>
            </CardContent>
          </Card>
        )}

        {/* Encrypted Fields List */}
        <Card>
          <CardHeader>
            <CardTitle>{t("legacy.settings.encryption.encryptedFields")}</CardTitle>
            <CardDescription>
              {t("legacy.settings.encryption.encryptedFieldsDescription")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {encryptedFields?.fields.map((field, index) => (
                <div
                  key={index}
                  className="flex items-start justify-between p-4 rounded-lg border border-brand-border bg-brand-surface"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Database className="h-4 w-4 text-brand-muted" />
                      <span className="font-medium">
                        {field.table}.{field.field}
                      </span>
                    </div>
                    <p className="text-sm text-brand-muted mt-1">
                      {field.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-green-500" />
                    <span className="text-xs text-brand-muted">{t("legacy.settings.encryption.encryptedLabel")}</span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Key Rotation History */}
        {keyHistory && keyHistory.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>{t("legacy.settings.encryption.rotationHistory")}</CardTitle>
              <CardDescription>
                {t("legacy.settings.encryption.rotationHistoryDescription")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {keyHistory.map((key) => (
                  <div
                    key={key.version}
                    className="flex items-center justify-between p-3 rounded-lg border border-brand-border"
                  >
                    <div className="flex items-center gap-3">
                      <Key className="h-4 w-4 text-brand-muted" />
                      <div>
                        <p className="text-sm font-medium">
                          {t("legacy.settings.encryption.version", { version: key.version })}
                        </p>
                        <p className="text-xs text-brand-muted">
                          {t("legacy.settings.encryption.createdAt", {
                            date: new Date(key.createdAt).toLocaleDateString('pt-BR'),
                          })}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {key.isActive ? (
                        <Badge variant="success">
                          {t("legacy.settings.encryption.active")}
                        </Badge>
                      ) : (
                        <Badge variant="secondary">
                          {t("legacy.settings.encryption.rotated")}
                        </Badge>
                      )}
                      {key.rotatedAt && (
                        <span className="text-xs text-brand-muted font-mono">
                          {t("legacy.settings.encryption.onDate", {
                            date: new Date(key.rotatedAt).toLocaleDateString('pt-BR'),
                          })}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Security Notes */}
        <Card className="border-yellow-500/20 bg-yellow-500/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-yellow-600">
              <AlertTriangle className="h-5 w-5" />
              {t("legacy.settings.encryption.securityNotes")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>{t("legacy.settings.encryption.notes.note1")}</p>
            <p>{t("legacy.settings.encryption.notes.note2")}</p>
            <p>{t("legacy.settings.encryption.notes.note3")}</p>
            <p>{t("legacy.settings.encryption.notes.note4")}</p>
          </CardContent>
        </Card>
      </div>

      {/* Key Rotation Dialog */}
      {showRotateDialog && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>{t("legacy.settings.encryption.rotateDialog.title")}</CardTitle>
              <CardDescription>
                {t("legacy.settings.encryption.rotateDialog.description")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-4 rounded-lg bg-yellow-500/10 border border-yellow-500/20">
                <p className="text-sm text-yellow-600">
                  {t("legacy.settings.encryption.rotateDialog.warning")}
                </p>
              </div>
              {isRotating && (
                <div className="p-4 rounded-lg bg-brand-surface border border-brand-border">
                  <div className="flex items-center gap-3">
                    <RefreshCw className="h-5 w-5 animate-spin text-brand-primary" />
                    <div>
                      <p className="text-sm font-medium">{t("legacy.settings.encryption.rotateDialog.rotating")}</p>
                      <p className="text-xs text-brand-muted">
                        {t("legacy.settings.encryption.rotateDialog.wait")}
                      </p>
                    </div>
                  </div>
                </div>
              )}
              <div className="flex gap-2 justify-end">
                <Button 
                  variant="outline" 
                  onClick={() => setShowRotateDialog(false)}
                  disabled={isRotating}
                >
                  {t("common.actions.cancel")}
                </Button>
                <Button 
                  variant="default" 
                  onClick={handleRotateKey}
                  disabled={isRotating}
                >
                  {isRotating
                    ? t("legacy.settings.encryption.rotateDialog.rotating")
                    : t("legacy.settings.encryption.rotateDialog.confirm")}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </ProtectedRoute>
  );
}
