"use client";

import { useState } from "react";
import { Bell, Filter, Search, CheckCheck } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { formatDistanceToNow } from "date-fns";
import { enUS, es, ptBR } from "date-fns/locale";
import { useI18n } from "@/providers/i18n-provider";

type NotificationType =
  | "BOOKING_CREATED"
  | "BOOKING_UPDATED"
  | "BOOKING_CANCELED"
  | "HANDOVER_REQUESTED"
  | "HANDOVER_ACCEPTED"
  | "HANDOVER_COMPLETED";

interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  createdAt: Date | string;
  actionUrl?: string | null;
}

const notificationIcons: Record<NotificationType, string> = {
  BOOKING_CREATED: "📅",
  BOOKING_UPDATED: "✏️",
  BOOKING_CANCELED: "❌",
  HANDOVER_REQUESTED: "🤝",
  HANDOVER_ACCEPTED: "✅",
  HANDOVER_COMPLETED: "🎉",
};

const notificationColors: Record<NotificationType, string> = {
  BOOKING_CREATED: "bg-green-500/10 text-green-600 border-green-500/20",
  BOOKING_UPDATED: "bg-blue-500/10 text-blue-600 border-blue-500/20",
  BOOKING_CANCELED: "bg-red-500/10 text-red-600 border-red-500/20",
  HANDOVER_REQUESTED: "bg-yellow-500/10 text-yellow-600 border-yellow-500/20",
  HANDOVER_ACCEPTED: "bg-green-500/10 text-green-600 border-green-500/20",
  HANDOVER_COMPLETED: "bg-purple-500/10 text-purple-600 border-purple-500/20",
};

export default function NotificationsPage() {
  const { t, locale } = useI18n();
  const dateLocale = locale === "pt" ? ptBR : locale === "es" ? es : enUS;
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [typeFilter, setTypeFilter] = useState<NotificationType | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const notificationTypeLabels: Record<NotificationType, string> = {
    BOOKING_CREATED: t("legacy.notifications.page.types.BOOKING_CREATED"),
    BOOKING_UPDATED: t("legacy.notifications.page.types.BOOKING_UPDATED"),
    BOOKING_CANCELED: t("legacy.notifications.page.types.BOOKING_CANCELED"),
    HANDOVER_REQUESTED: t("legacy.notifications.page.types.HANDOVER_REQUESTED"),
    HANDOVER_ACCEPTED: t("legacy.notifications.page.types.HANDOVER_ACCEPTED"),
    HANDOVER_COMPLETED: t("legacy.notifications.page.types.HANDOVER_COMPLETED"),
  };

  // Queries
  const { data: notificationsData, refetch, isLoading } = trpc.notifications.getNotifications.useQuery({
    unreadOnly: filter === "unread",
    limit: 100,
  });

  const notifications = (notificationsData as unknown as Notification[]) || [];

  const { data: unreadCount = 0 } = trpc.notifications.getUnreadCount.useQuery();

  // Mutations
  const markAsReadMutation = trpc.notifications.markAsRead.useMutation({
    onSuccess: () => {
      refetch();
    },
  });

  const markAllAsReadMutation = trpc.notifications.markAllAsRead.useMutation({
    onSuccess: () => {
      refetch();
    },
  });

  // Filter notifications
  const filteredNotifications = notifications.filter((notification) => {
    // Type filter
    if (typeFilter !== "all" && notification.type !== typeFilter) {
      return false;
    }

    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      return (
        notification.title.toLowerCase().includes(query) ||
        notification.message.toLowerCase().includes(query)
      );
    }

    return true;
  });

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.read) {
      markAsReadMutation.mutate({ notificationId: notification.id });
    }

    if (notification.actionUrl) {
      window.location.assign(notification.actionUrl);
    }
  };

  return (
    <div className="container mx-auto max-w-5xl px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <Bell className="h-8 w-8 text-brand-foreground" />
          <h1 className="text-3xl font-bold text-brand-foreground">
            {t("legacy.notifications.page.title")}
          </h1>
        </div>
        <p className="text-brand-muted">
          {t("legacy.notifications.page.description")}
        </p>
      </div>

      {/* Filters and Actions */}
      <div className="mb-6 space-y-4">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted" />
          <input
            type="text"
            placeholder={t("legacy.notifications.page.searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-[3px] border border-brand-border bg-brand-surface pl-10 pr-4 py-2 text-sm text-brand-foreground placeholder:text-brand-muted focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
          />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Read/Unread Filter */}
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-brand-muted" />
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as "all" | "unread")}
              className="rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            >
              <option value="all">{t("legacy.notifications.page.filters.all")}</option>
              <option value="unread">{t("legacy.notifications.page.filters.unread")}</option>
            </select>
          </div>

          {/* Type Filter */}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as NotificationType | "all")}
            className="rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
          >
            <option value="all">{t("legacy.notifications.page.filters.allTypes")}</option>
            {Object.entries(notificationTypeLabels).map(([type, label]) => (
              <option key={type} value={type}>
                {label}
              </option>
            ))}
          </select>

          {/* Mark All as Read */}
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => markAllAsReadMutation.mutate()}
              disabled={markAllAsReadMutation.isPending}
              className="ml-auto flex items-center gap-2 rounded-[3px] border border-brand-border bg-brand-surface px-4 py-2 text-sm text-brand-foreground transition-colors hover:bg-brand-surface-muted disabled:opacity-50"
            >
              <CheckCheck className="h-4 w-4" />
              {t("legacy.notifications.page.markAllRead")}
            </button>
          )}
        </div>
      </div>

      {/* Notifications List */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-brand-muted">{t("legacy.notifications.page.loading")}</div>
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[3px] border border-brand-border bg-brand-surface py-12">
            <Bell className="mb-4 h-12 w-12 text-brand-muted" />
            <p className="text-brand-muted">
              {searchQuery || typeFilter !== "all"
                ? t("legacy.notifications.page.empty.filtered")
                : filter === "unread"
                  ? t("legacy.notifications.page.empty.unread")
                  : t("legacy.notifications.page.empty.none")}
            </p>
          </div>
        ) : (
          filteredNotifications.map((notification) => (
            <div
              key={notification.id}
              onClick={() => handleNotificationClick(notification)}
              className={`cursor-pointer rounded-[3px] border border-brand-border bg-brand-surface p-4 transition-all hover:bg-brand-surface-muted/50 ${!notification.read ? "bg-brand-primary/5 border-brand-primary/30" : ""
                }`}
            >
              <div className="flex items-start gap-4">
                {/* Icon */}
                <div
                  className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[3px] border ${notificationColors[notification.type]
                    }`}
                >
                  <span className="text-lg">
                    {notificationIcons[notification.type]}
                  </span>
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-4 mb-2">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-semibold text-brand-foreground">
                          {notification.title}
                        </h3>
                        {!notification.read && (
                          <div className="h-2 w-2 rounded-[2px] bg-brand-primary" />
                        )}
                      </div>
                      <span className="text-xs text-brand-muted">
                        {notificationTypeLabels[notification.type]}
                      </span>
                    </div>
                    <span className="text-xs text-brand-muted whitespace-nowrap font-mono">
                      {formatDistanceToNow(new Date(notification.createdAt), {
                        addSuffix: true,
                        locale: dateLocale,
                      })}
                    </span>
                  </div>
                  <p className="text-sm text-brand-muted">
                    {notification.message}
                  </p>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Results Count */}
      {filteredNotifications.length > 0 && (
        <div className="mt-6 text-center text-sm text-brand-muted">
          {t("legacy.notifications.page.resultCount", {
            filtered: filteredNotifications.length,
            total: notifications.length,
          })}
        </div>
      )}
    </div>
  );
}
