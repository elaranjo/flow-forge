"use client";

import { useState } from "react";
import { Button, Input, Label } from "@flowforge/ui";
import { X, Filter } from "lucide-react";
import { useI18n } from "@/providers/i18n-provider";

export interface LeadsFilterState {
  status?: string;
  ownerId?: string;
  search?: string;
  company?: string;
  minScore?: number;
  maxScore?: number;
}

interface LeadsFilterProps {
  onFilterChange: (filters: LeadsFilterState) => void;
  owners?: Array<{ id: string; name: string }>;
}

export function LeadsFilter({ onFilterChange, owners = [] }: LeadsFilterProps) {
  const { t } = useI18n();
  const [filters, setFilters] = useState<LeadsFilterState>({});
  const [isOpen, setIsOpen] = useState(false);

  const handleChange = (key: keyof LeadsFilterState, value: any) => {
    const newFilters = { ...filters, [key]: value || undefined };
    setFilters(newFilters);
    onFilterChange(newFilters);
  };

  const handleClear = () => {
    setFilters({});
    onFilterChange({});
  };

  const hasFilters = Object.values(filters).some((v) => v !== undefined && v !== "");

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setIsOpen(!isOpen)}
          className="gap-2"
        >
          <Filter className="w-4 h-4" />
          {t("crm.leads.filters.toggle")}
          {hasFilters && (
            <span className="ml-1 px-1.5 py-0.5 text-xs bg-blue-600 text-white rounded-full font-medium">
              {Object.values(filters).filter((v) => v !== undefined && v !== "").length}
            </span>
          )}
        </Button>
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={handleClear} className="gap-2">
            <X className="w-4 h-4" />
            {t("crm.leads.filters.clear")}
          </Button>
        )}
      </div>

      {isOpen && (
        <div className="p-4 border border-brand-border rounded-[3px] bg-brand-surface space-y-4 shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="status">{t("crm.leads.filters.status")}</Label>
              <select
                id="status"
                value={filters.status || ""}
                onChange={(e) => handleChange("status", e.target.value)}
                className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary"
              >
                <option value="">{t("crm.leads.filters.allStatuses")}</option>
                <option value="NEW">{t("crm.leads.statuses.NEW")}</option>
                <option value="IN_PROGRESS">{t("crm.leads.statuses.IN_PROGRESS")}</option>
                <option value="CONVERTED">{t("crm.leads.statuses.CONVERTED")}</option>
                <option value="REJECTED">{t("crm.leads.statuses.REJECTED")}</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="ownerId">{t("crm.leads.filters.owner")}</Label>
              <select
                id="ownerId"
                value={filters.ownerId || ""}
                onChange={(e) => handleChange("ownerId", e.target.value)}
                className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary"
              >
                <option value="">{t("crm.leads.filters.allOwners")}</option>
                {owners.map((owner) => (
                  <option key={owner.id} value={owner.id}>
                    {owner.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="company">{t("crm.leads.filters.company")}</Label>
              <Input
                id="company"
                placeholder={t("crm.leads.filters.companyPlaceholder")}
                value={filters.company || ""}
                onChange={(e) => handleChange("company", e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="minScore">{t("crm.leads.filters.minScore")}</Label>
              <Input
                id="minScore"
                type="number"
                placeholder="0"
                value={filters.minScore || ""}
                onChange={(e) => handleChange("minScore", e.target.value ? parseFloat(e.target.value) : undefined)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="maxScore">{t("crm.leads.filters.maxScore")}</Label>
              <Input
                id="maxScore"
                type="number"
                placeholder="999"
                value={filters.maxScore || ""}
                onChange={(e) => handleChange("maxScore", e.target.value ? parseFloat(e.target.value) : undefined)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="search">{t("crm.leads.filters.search")}</Label>
              <Input
                id="search"
                type="text"
                placeholder={t("crm.leads.filters.searchPlaceholder")}
                value={filters.search || ""}
                onChange={(e) => handleChange("search", e.target.value)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
