import type { ReactNode } from "react";
import { ForgeLayout } from "@/components/layout/forge-layout";

export default function Layout({ children }: { children: ReactNode }) {
  return <ForgeLayout>{children}</ForgeLayout>;
}
