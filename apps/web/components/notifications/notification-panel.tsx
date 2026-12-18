"use client";

import { useState, useRef, useEffect } from "react";
import { Bell, Check, CheckCheck, X, BellRing } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { formatDistanceToNow } from "date-fns";
import { enUS, ptBR } from "date-fns/locale";
import { useNotificationPermission } from "@/hooks/use-notification-permission";
import Link from "next/link";
import { useI18n } from "@/providers/i18n-provider";

type NotificationType = 
  | "BOOKING_CREATED"
  | "BOOKING_UPDATED"
  | "BOOKING_CANCELED"
  | "HANDOVER_REQUESTED"
  | "HANDOVER_ACCEPTED"
  | "HANDOVER_COMPLETED"
  | "JOB_FAILED";

interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  createdAt: Date;
  actionUrl?: string | null;
  user?: {
    id: string;
    name: string | null;
    email: string;
  } | null;
}

const notificationIcons: Record<NotificationType, string> = {
  BOOKING_CREATED: "📅",
  BOOKING_UPDATED: "✏️",
  BOOKING_CANCELED: "❌",
  HANDOVER_REQUESTED: "🤝",
  HANDOVER_ACCEPTED: "✅",
  HANDOVER_COMPLETED: "🎉",
  JOB_FAILED: "⚠️",
};

const notificationColors: Record<NotificationType, string> = {
  BOOKING_CREATED: "bg-green-500/10 text-green-600 border-green-500/20",
  BOOKING_UPDATED: "bg-blue-500/10 text-blue-600 border-blue-500/20",
  BOOKING_CANCELED: "bg-red-500/10 text-red-600 border-red-500/20",
  HANDOVER_REQUESTED: "bg-yellow-500/10 text-yellow-600 border-yellow-500/20",
  HANDOVER_ACCEPTED: "bg-green-500/10 text-green-600 border-green-500/20",
  HANDOVER_COMPLETED: "bg-purple-500/10 text-purple-600 border-purple-500/20",
  JOB_FAILED: "bg-orange-500/10 text-orange-600 border-orange-500/20",
};

export function NotificationPanel() {
  const { t, locale } = useI18n();
  const dateLocale = locale === "pt" ? ptBR : enUS;
  const [isOpen, setIsOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const [lastNotificationId, setLastNotificationId] = useState<string | null>(null);

  // Notification permission hook
  const { 
    isSupported, 
    isGranted, 
    isDefault, 
    requestPermission, 
    showNotification 
  } = useNotificationPermission();

  // Queries
  const { data: notifications = [], refetch } = trpc.notifications.getNotifications.useQuery(
    { unreadOnly: false, limit: 20 },
    { refetchInterval: 30000 } // Poll every 30s
  );

  const { data: unreadCount = 0 } = trpc.notifications.getUnreadCount.useQuery(
    undefined,
    { refetchInterval: 30000 }
  );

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

  // Show browser notification for new notifications
  useEffect(() => {
    if (!notifications || notifications.length === 0) return;

    const latestNotification = notifications[0];
    
    // Check if this is a new notification
    if (lastNotificationId && latestNotification.id !== lastNotificationId) {
      // Show push notification if granted
      if (isGranted && !latestNotification.read) {
        const notification = showNotification(latestNotification.title, {
          body: latestNotification.message,
          tag: latestNotification.id,
          requireInteraction: false,
          silent: false,
        });

        // Handle notification click
        if (notification) {
          notification.onclick = () => {
            window.focus();
            if (latestNotification.actionUrl) {
              window.location.assign(latestNotification.actionUrl);
            }
            notification.close();
          };
        }
      }
    }

    // Update last notification ID
    if (latestNotification) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional state sync from external data source
      setLastNotificationId(latestNotification.id);
    }
  }, [notifications, lastNotificationId, isGranted, showNotification]);

  // Close panel when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleEscape);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen]);

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.read) {
      markAsReadMutation.mutate({ notificationId: notification.id });
    }

    if (notification.actionUrl) {
      window.location.assign(notification.actionUrl);
    }
  };

  const handleMarkAllAsRead = () => {
    markAllAsReadMutation.mutate();
  };

  return (
    <div className="relative" ref={panelRef}>
      {/* Notification Bell Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="relative rounded-md border border-brand-border px-3 py-2 text-sm text-brand-foreground transition-colors hover:bg-brand-surface-muted"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {/* Notification Panel */}
      {isOpen && (
        <div className="absolute right-0 top-full z-[9999] mt-2 w-96 rounded-lg border border-brand-border bg-brand-surface shadow-lg">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-brand-border px-4 py-3">
            <h3 className="text-sm font-semibold text-brand-foreground">
              {t("notificationsPanel.title")}
            </h3>
            <div className="flex items-center gap-2">
              {isSupported && isDefault && (
                <button
                  type="button"
                  onClick={requestPermission}
                  className="text-xs text-brand-muted hover:text-brand-foreground"
                  title={t("notificationsPanel.requestPermissionTitle")}
                >
                  <BellRing className="h-4 w-4" />
                </button>
              )}
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllAsRead}
                  className="text-xs text-brand-muted hover:text-brand-foreground"
                  disabled={markAllAsReadMutation.isPending}
                  title={t("notificationsPanel.markAllReadTitle")}
                >
                  <CheckCheck className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="text-brand-muted hover:text-brand-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Push Notification Banner */}
          {isSupported && isDefault && (
            <div className="border-b border-brand-border bg-blue-500/10 px-4 py-2">
              <div className="flex items-center gap-2 text-xs">
                <BellRing className="h-3 w-3 text-blue-600" />
                <p className="flex-1 text-blue-600">
                  {t("notificationsPanel.banner.message")}
                </p>
                <button
                  type="button"
                  onClick={requestPermission}
                  className="rounded bg-blue-600 px-2 py-1 text-xs font-medium text-white hover:bg-blue-700"
                >
                  {t("notificationsPanel.banner.cta")}
                </button>
              </div>
            </div>
          )}

          {/* Notification List */}
          <div className="max-h-[400px] overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Bell className="mb-2 h-8 w-8 text-brand-muted" />
                <p className="text-sm text-brand-muted">
                  {t("notificationsPanel.empty")}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-brand-border">
                {notifications.map((notification) => (
                  <div
                    key={notification.id}
                    onClick={() => handleNotificationClick(notification)}
                    className={`cursor-pointer px-4 py-3 transition-colors hover:bg-brand-surface-muted ${
                      !notification.read ? "bg-brand-surface-muted/50" : ""
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {/* Icon */}
                      <div
                        className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border ${
                          notificationColors[notification.type]
                        }`}
                      >
                        <span className="text-sm">
                          {notificationIcons[notification.type]}
                        </span>
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-brand-foreground">
                            {notification.title}
                          </p>
                          {!notification.read && (
                            <div className="h-2 w-2 flex-shrink-0 rounded-full bg-blue-500" />
                          )}
                        </div>
                        <p className="mt-1 text-xs text-brand-muted line-clamp-2">
                          {notification.message}
                        </p>
                        <p className="mt-1 text-xs text-brand-muted">
                          {formatDistanceToNow(new Date(notification.createdAt), {
                            addSuffix: true,
                            locale: dateLocale,
                          })}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          {notifications.length > 0 && (
            <div className="border-t border-brand-border px-4 py-2">
              <Link
                href="/notifications"
                className="block w-full text-center text-xs text-brand-muted hover:text-brand-foreground transition-colors"
                onClick={() => setIsOpen(false)}
              >
                {t("notificationsPanel.viewAll")} →
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
