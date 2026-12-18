import type { ReactNode } from "react";
import { BackofficeLayout } from "@/components/layout/backoffice-layout";

export default function Layout({ children }: { children: ReactNode }) {
  return <BackofficeLayout>{children}</BackofficeLayout>;
}
