"use client";

import { useState, useCallback } from "react";

type PermissionState = "default" | "granted" | "denied";

function checkNotificationSupport() {
  return typeof window !== "undefined" && "Notification" in window;
}

export function useNotificationPermission() {
  const [isSupported] = useState(() => checkNotificationSupport());
  const [permission, setPermission] = useState<PermissionState>(() =>
    checkNotificationSupport() ? Notification.permission : "default"
  );

  const requestPermission = useCallback(async () => {
    if (!isSupported) {
      console.warn("Browser does not support notifications");
      return false;
    }

    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      return result === "granted";
    } catch (error) {
      console.error("Error requesting notification permission:", error);
      return false;
    }
  }, [isSupported]);

  const showNotification = useCallback(
    (title: string, options?: NotificationOptions) => {
      if (!isSupported || permission !== "granted") {
        return null;
      }

      try {
        const notification = new Notification(title, {
          icon: "/icon-192x192.png",
          badge: "/icon-192x192.png",
          ...options,
        });

        // Vibrate if supported
        if ("vibrate" in navigator) {
          navigator.vibrate([200, 100, 200]);
        }

        return notification;
      } catch (error) {
        console.error("Error showing notification:", error);
        return null;
      }
    },
    [isSupported, permission]
  );

  return {
    permission,
    isSupported,
    isGranted: permission === "granted",
    isDenied: permission === "denied",
    isDefault: permission === "default",
    requestPermission,
    showNotification,
  };
}
