import { Badge } from "@flowforge/ui";
import { useI18n } from "@/providers/i18n-provider";
import type { LeadStatus } from "@flowforge/types";

interface LeadStatusBadgeProps {
  status: LeadStatus;
  className?: string;
}

const statusVariantMap: Record<LeadStatus, "cyan" | "warning" | "success" | "secondary" | "destructive"> = {
  NEW: "cyan",
  IN_PROGRESS: "warning",
  CONVERTED: "success",
  ARCHIVED: "secondary",
  REJECTED: "destructive",
};

export function LeadStatusBadge({ status, className = "" }: LeadStatusBadgeProps) {
  const { t } = useI18n();

  return (
    <Badge
      variant={statusVariantMap[status] || "secondary"}
      className={className}
    >
      {t(`crm.leads.statuses.${status}`)}
    </Badge>
  );
}
