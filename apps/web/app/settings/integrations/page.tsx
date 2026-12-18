"use client";

import Link from "next/link";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Button } from "@flowforge/ui";
import { useI18n } from "@/providers/i18n-provider";
import { Bot, MessageSquare, Phone, Mail, CalendarDays, Key } from "lucide-react";

/**
 * Página principal de integrações
 * Lista todas as integrações disponíveis
 */
export default function IntegrationsPage() {
  const { t } = useI18n();

  return (
    <ProtectedRoute>
      <div className="p-4 space-y-6 max-w-6xl">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {t("settings.integrations.title")}
          </h1>
          <p className="text-sm text-brand-muted">
            {t("settings.integrations.description")}
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {/* OAuth Accounts Integration */}
          <Card className="hover:shadow-md transition-shadow">
            <CardHeader>
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-purple-100 dark:bg-purple-950 rounded-lg">
                  <Key className="h-6 w-6 text-purple-600 dark:text-purple-400" />
                </div>
                <CardTitle>OAuth Accounts</CardTitle>
              </div>
              <CardDescription>
                Connect your Google or Microsoft account for calendar and email access.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline" className="w-full">
                <Link href="/settings/integrations/accounts">
                  Manage Accounts
                </Link>
              </Button>
            </CardContent>
          </Card>

          {/* Calendar Integration */}
          <Card className="hover:shadow-md transition-shadow">
            <CardHeader>
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-sky-100 dark:bg-sky-950 rounded-lg">
                  <CalendarDays className="h-6 w-6 text-sky-600 dark:text-sky-400" />
                </div>
                <CardTitle>{t("settings.integrations.calendar.title")}</CardTitle>
              </div>
              <CardDescription>
                {t("settings.integrations.calendar.description")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild className="w-full">
                <Link href="/settings/integrations/calendar">
                  {t("settings.integrations.calendar.cta")}
                </Link>
              </Button>
            </CardContent>
          </Card>

          {/* Telegram Integration */}
          <Card className="hover:shadow-md transition-shadow">
            <CardHeader>
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-blue-100 dark:bg-blue-950 rounded-lg">
                  <Bot className="h-6 w-6 text-blue-600 dark:text-blue-400" />
                </div>
                <CardTitle>{t("settings.integrations.telegram.title")}</CardTitle>
              </div>
              <CardDescription>
                {t("settings.integrations.telegram.description")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild className="w-full">
                <Link href="/settings/integrations/telegram">
                  {t("settings.integrations.telegram.cta")}
                </Link>
              </Button>
            </CardContent>
          </Card>

          {/* WhatsApp Integration - Coming Soon */}
          <Card className="hover:shadow-md transition-shadow">
            <CardHeader>
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-green-100 dark:bg-green-950 rounded-lg">
                  <MessageSquare className="h-6 w-6 text-green-600 dark:text-green-400" />
                </div>
                <CardTitle>{t("settings.integrations.whatsapp.title")}</CardTitle>
              </div>
              <CardDescription>
                {t("settings.integrations.whatsapp.description")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild className="w-full">
                <Link href="/settings/integrations/whatsapp">
                  {t("settings.integrations.whatsapp.cta")}
                </Link>
              </Button>
            </CardContent>
          </Card>

          {/* Voice Integration - Coming Soon */}
          <Card className="opacity-60">
            <CardHeader>
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-purple-100 dark:bg-purple-950 rounded-lg">
                  <Phone className="h-6 w-6 text-purple-600 dark:text-purple-400" />
                </div>
                <CardTitle>{t("settings.integrations.voice.title")}</CardTitle>
              </div>
              <CardDescription>
                {t("settings.integrations.voice.description")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button disabled variant="secondary" className="w-full">
                {t("common.comingSoon")}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-orange-100 dark:bg-orange-950 rounded-lg">
                  <Mail className="h-6 w-6 text-orange-600 dark:text-orange-400" />
                </div>
                <CardTitle>{t("settings.integrations.email.title")}</CardTitle>
              </div>
              <CardDescription>
                {t("settings.integrations.email.description")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="secondary" className="w-full">
                <Link href="/settings/integrations/email">Conectar caixa de e-mail</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </ProtectedRoute>
  );
}
