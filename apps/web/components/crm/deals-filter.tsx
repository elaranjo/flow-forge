"use client";

import { useState } from "react";
import { Button, Input, Label, Badge } from "@flowforge/ui";
import { X, Filter } from "lucide-react";
import { useI18n } from "@/providers/i18n-provider";

export interface DealsFilterState {
  status?: string;
  ownerId?: string;
  minValue?: string;
  maxValue?: string;
  search?: string;
}

interface DealsFilterProps {
  onFilterChange: (filters: DealsFilterState) => void;
  owners?: Array<{ id: string; name: string }>;
}

export function DealsFilter({ onFilterChange, owners = [] }: DealsFilterProps) {
  const { t } = useI18n();
  const [filters, setFilters] = useState<DealsFilterState>({});
  const [isOpen, setIsOpen] = useState(false);

  const handleChange = (key: keyof DealsFilterState, value: any) => {
    const newFilters = { ...filters, [key]: value || undefined };
    setFilters(newFilters);
    onFilterChange(newFilters);
  };

  const handleClear = () => {
    setFilters({});
    onFilterChange({});
  };

  const activeFiltersCount = Object.values(filters).filter((v) => v !== undefined && v !== "").length;
  const hasFilters = activeFiltersCount > 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setIsOpen(!isOpen)}
          className="gap-2 rounded-[3px]"
        >
          <Filter className="w-3.5 h-3.5" />
          <span>{t("crm.deals.filters.toggle")}</span>
          {hasFilters && (
            <Badge variant="cyan" className="ml-1 text-[10px] px-1.5 py-0">
              {activeFiltersCount}
            </Badge>
          )}
        </Button>
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={handleClear} className="gap-1.5 rounded-[3px] text-xs text-brand-muted hover:text-brand-foreground">
            <X className="w-3.5 h-3.5" />
            <span>{t("crm.deals.filters.clear")}</span>
          </Button>
        )}
      </div>

      {isOpen && (
        <div className="p-4 border border-brand-border rounded-[3px] bg-brand-surface shadow-md space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="status" className="text-xs font-medium text-brand-foreground">
                {t("crm.deals.filters.status")}
              </Label>
              <select
                id="status"
                value={filters.status || ""}
                onChange={(e) => handleChange("status", e.target.value)}
                className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
              >
                <option value="">{t("crm.deals.filters.allStatuses")}</option>
                <option value="QUALIFIED">{t("crm.deals.stages.QUALIFIED")}</option>
                <option value="PROPOSAL">{t("crm.deals.stages.PROPOSAL")}</option>
                <option value="NEGOTIATION">{t("crm.deals.stages.NEGOTIATION")}</option>
                <option value="WON">{t("crm.deals.stages.WON")}</option>
                <option value="LOST">{t("crm.deals.stages.LOST")}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ownerId" className="text-xs font-medium text-brand-foreground">
                {t("crm.deals.filters.owner")}
              </Label>
              <select
                id="ownerId"
                value={filters.ownerId || ""}
                onChange={(e) => handleChange("ownerId", e.target.value)}
                className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
              >
                <option value="">{t("crm.deals.filters.allOwners")}</option>
                {owners.map((owner) => (
                  <option key={owner.id} value={owner.id}>
                    {owner.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="minValue" className="text-xs font-medium text-brand-foreground">
                {t("crm.deals.filters.minValue")}
              </Label>
              <Input
                id="minValue"
                type="number"
                step="0.0001"
                placeholder="0"
                value={filters.minValue ?? ""}
                onChange={(e) => handleChange("minValue", e.target.value || undefined)}
                className="rounded-[3px] border-brand-border bg-brand-surface"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="maxValue" className="text-xs font-medium text-brand-foreground">
                {t("crm.deals.filters.maxValue")}
              </Label>
              <Input
                id="maxValue"
                type="number"
                step="0.0001"
                placeholder="999999"
                value={filters.maxValue ?? ""}
                onChange={(e) => handleChange("maxValue", e.target.value || undefined)}
                className="rounded-[3px] border-brand-border bg-brand-surface"
              />
            </div>

            <div className="space-y-1.5 md:col-span-2 lg:col-span-3">
              <Label htmlFor="search" className="text-xs font-medium text-brand-foreground">
                {t("crm.deals.filters.search")}
              </Label>
              <Input
                id="search"
                type="text"
                placeholder={t("crm.deals.filters.searchPlaceholder")}
                value={filters.search || ""}
                onChange={(e) => handleChange("search", e.target.value)}
                className="rounded-[3px] border-brand-border bg-brand-surface"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
