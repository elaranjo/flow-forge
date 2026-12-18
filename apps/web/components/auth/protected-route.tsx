"use client";

import type { ReactNode } from "react";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useI18n } from "@/providers/i18n-provider";

export function ProtectedRoute({
  children,
  requiredPermissions,
}: {
  children: ReactNode;
  requiredPermissions?: string[];
}) {
  void requiredPermissions;
  const { data: session, status } = useSession();
  const router = useRouter();
  const { t } = useI18n();

  useEffect(() => {
    if (status === "loading") return;
    if (status === "unauthenticated") {
      router.replace("/login");
    }
  }, [status, router]);

  if (status === "loading" || status === "unauthenticated") {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-muted-foreground text-sm">
        {t("auth.verifying")}
      </div>
    );
  }

  return <>{children}</>;
}
