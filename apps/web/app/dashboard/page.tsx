"use client";

import * as React from "react";
import Link from "next/link";

import { ProtectedRoute } from "@/components/auth/protected-route";
import { trpc } from "@/lib/trpc";
import { formatCurrencyDecimal } from "@/lib/format-currency";
import { useI18n } from "@/providers/i18n-provider";
import {
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@flowforge/ui";

export default function DashboardPage() {
  const { data: metrics, isLoading } = trpc.dashboard.getMetrics.useQuery();
  const { t, locale } = useI18n();
  const { data: tenantData } = trpc.tenant.getTenant.useQuery();
  const tenantPlan = (tenantData?.tenant?.plan as string | undefined) ?? undefined;

  const numberFormatter = React.useMemo(
    () => new Intl.NumberFormat(locale === "pt" ? "pt-BR" : "en-US"),
    [locale],
  );
  const formatNumber = (value: number) => numberFormatter.format(value);
  const formatCurrency = (value: string | null | undefined, currencyCode: string | null | undefined) =>
    value == null || currencyCode == null
      ? "—"
      : formatCurrencyDecimal(value, currencyCode, locale === "pt" ? "pt-BR" : "en-US");

  const leads = metrics?.leads;
  const deals = metrics?.deals;
  const companies = metrics?.companies;
  const contacts = metrics?.contacts;
  const tasks = metrics?.tasks;
  const conversations = metrics?.conversations;

  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="flex items-center justify-center h-96">
          <p className="text-brand-muted">{t("dashboard.loading")}</p>
        </div>
      </ProtectedRoute>
    );
  }

  const defaultKpis = [
    {
      key: "leads",
      title: t("dashboard.kpis.leads.title"),
      value: formatNumber(leads?.total ?? 0),
      footer: t("dashboard.kpis.leads.footer", { count: formatNumber(leads?.new ?? 0) }),
    },
    {
      key: "conversion",
      title: t("dashboard.kpis.conversion.title"),
      value: `${(leads?.conversionRate ?? 0).toFixed(1)}%`,
      footer: t("dashboard.kpis.conversion.footer", {
        count: formatNumber(leads?.converted ?? 0),
      }),
    },
    {
      key: "deals",
      title: t("dashboard.kpis.deals.title"),
      value: formatNumber(deals?.total ?? 0),
      footer: t("dashboard.kpis.deals.footer", {
        won: formatNumber(deals?.won ?? 0),
        lost: formatNumber(deals?.lost ?? 0),
      }),
    },
    {
      key: "value",
      title: t("dashboard.kpis.value.title"),
      value: formatCurrency(deals?.totalValue, deals?.currencyCode),
      footer: t("dashboard.kpis.value.footer", {
        value: formatCurrency(deals?.wonValue, deals?.currencyCode),
      }),
    },
    {
      key: "companies",
      title: t("dashboard.kpis.companies.title"),
      value: formatNumber(companies?.total ?? 0),
      footer: t("dashboard.kpis.companies.footer", {
        count: formatNumber(companies?.active ?? 0),
      }),
    },
    {
      key: "contacts",
      title: t("dashboard.kpis.contacts.title"),
      value: formatNumber(contacts?.total ?? 0),
      footer: t("dashboard.kpis.contacts.footer"),
    },
    {
      key: "tasks",
      title: t("dashboard.kpis.tasks.title"),
      value: formatNumber(tasks?.pending ?? 0),
      footer: t("dashboard.kpis.tasks.footer", {
        count: formatNumber(tasks?.overdue ?? 0),
      }),
    },
    {
      key: "dealsInProgress",
      title: t("dashboard.kpis.dealsInProgress.title"),
      value: formatNumber(deals?.inProgress ?? 0),
      footer: t("dashboard.kpis.dealsInProgress.footer"),
    },
  ];

  const conversationKpis = [
    {
      key: "conversationsActive",
      title: t("dashboard.kpis.conversations.totalActive.title"),
      value: formatNumber(conversations?.totalActive ?? 0),
      footer: t("dashboard.kpis.conversations.totalActive.footer"),
    },
    {
      key: "conversationsWithBot",
      title: t("dashboard.kpis.conversations.withBot.title"),
      value: formatNumber(conversations?.withBot ?? 0),
      footer: t("dashboard.kpis.conversations.withBot.footer"),
    },
    {
      key: "conversationsWithHuman",
      title: t("dashboard.kpis.conversations.withHuman.title"),
      value: formatNumber(conversations?.withHuman ?? 0),
      footer: t("dashboard.kpis.conversations.withHuman.footer"),
    },
    {
      key: "waitingForResponse",
      title: t("dashboard.kpis.conversations.waitingForResponse.title"),
      value: formatNumber(conversations?.waitingForResponse ?? 0),
      footer: t("dashboard.kpis.conversations.waitingForResponse.footer"),
    },
    {
      key: "newConversationsToday",
      title: t("dashboard.kpis.conversations.newToday.title"),
      value: formatNumber(conversations?.newToday ?? 0),
      footer: t("dashboard.kpis.conversations.newToday.footer", {
        count: formatNumber(conversations?.newToday ?? 0),
      }),
    },
  ];

  const kpis = tenantPlan === "ESSENTIAL" ? conversationKpis : defaultKpis;

  return (
    <ProtectedRoute>
      <div className="p-4 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{t("dashboard.title")}</h1>
            <p className="text-sm text-brand-muted">{t("dashboard.description")}</p>
          </div>

          <Button size="sm" variant="ghost" asChild>
            <Link href="/settings">{t("navigation.settings")}</Link>
          </Button>
        </div>

        <section className="grid gap-4 md:grid-cols-4">
          {kpis.map((card) => (
            <Card key={card.key}>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium">{card.title}</CardTitle>
                <CardDescription className="text-2xl font-semibold text-brand-foreground-strong">
                  {card.value}
                </CardDescription>
              </CardHeader>
              <CardFooter className="pt-0">
                <div className="text-xs text-brand-muted">{card.footer}</div>
              </CardFooter>
            </Card>
          ))}
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          {tenantPlan !== "ESSENTIAL" && (
            <Card>
              <CardHeader>
                <CardTitle>{t("dashboard.summary.leads.title")}</CardTitle>
                <CardDescription>{t("dashboard.summary.leads.description")}</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <div className="text-xs text-brand-muted">
                    {t("dashboard.summary.leads.stats.new")}
                  </div>
                  <div className="text-xl font-semibold">{formatNumber(leads?.new ?? 0)}</div>
                </div>
                <div>
                  <div className="text-xs text-brand-muted">
                    {t("dashboard.summary.leads.stats.conversion")}
                  </div>
                  <div className="text-xl font-semibold">
                    {(leads?.conversionRate ?? 0).toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-xs text-brand-muted">
                    {t("dashboard.summary.leads.stats.total")}
                  </div>
                  <div className="text-xl font-semibold">{formatNumber(leads?.total ?? 0)}</div>
                </div>
                <div>
                  <div className="text-xs text-brand-muted">
                    {t("dashboard.summary.leads.stats.converted")}
                  </div>
                  <div className="text-xl font-semibold">{formatNumber(leads?.converted ?? 0)}</div>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>{t("dashboard.summary.tasks.title")}</CardTitle>
              <CardDescription>{t("dashboard.summary.tasks.description")}</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <div className="text-xs text-brand-muted">
                  {t("dashboard.summary.tasks.stats.pending")}
                </div>
                <div className="text-xl font-semibold">{formatNumber(tasks?.pending ?? 0)}</div>
              </div>
              <div>
                <div className="text-xs text-brand-muted">
                  {t("dashboard.summary.tasks.stats.overdue")}
                </div>
                <div className="text-xl font-semibold text-brand-danger">
                  {formatNumber(tasks?.overdue ?? 0)}
                </div>
              </div>
              <div>
                <div className="text-xs text-brand-muted">
                  {t("dashboard.summary.tasks.stats.total")}
                </div>
                <div className="text-xl font-semibold">{formatNumber(tasks?.total ?? 0)}</div>
              </div>
              <div>
                <div className="text-xs text-brand-muted">
                  {t("dashboard.summary.tasks.stats.completed")}
                </div>
                <div className="text-xl font-semibold text-brand-success">
                  {formatNumber(tasks?.completed ?? 0)}
                </div>
              </div>
            </CardContent>
          </Card>
        </section>
      </div>
    </ProtectedRoute>
  );
}
