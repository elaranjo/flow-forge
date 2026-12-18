"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

import { MainLayout } from "@/components/layout/main-layout";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  // Rotas que gerenciam seus próprios layouts ou são públicas
  const isDedicatedSpaceOrPublic =
    !pathname ||
    pathname === "/" ||
    pathname.startsWith("/backoffice") ||
    pathname.startsWith("/forge") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/register") ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/reset-password") ||
    pathname.startsWith("/verify-email") ||
    pathname.startsWith("/support") ||
    pathname.startsWith("/privacy") ||
    pathname.startsWith("/terms") ||
    pathname.startsWith("/docs");

  if (isDedicatedSpaceOrPublic) {
    return <>{children}</>;
  }

  return <MainLayout>{children}</MainLayout>;
}

