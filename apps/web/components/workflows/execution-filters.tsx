"use client";

import { useState } from "react";
import { Button, Card, CardContent, Label, Input } from "@flowforge/ui";
import { Filter, X } from "lucide-react";
import { useI18n } from "@/providers/i18n-provider";

export interface ExecutionFiltersState {
  workflowId?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
}

interface ExecutionFiltersProps {
  workflows?: Array<{ id: string; name: string }>;
  onFilterChange: (filters: ExecutionFiltersState) => void;
  showWorkflowFilter?: boolean;
}

export function ExecutionFilters({
  workflows = [],
  onFilterChange,
  showWorkflowFilter = true,
}: ExecutionFiltersProps) {
  const { t } = useI18n();
  const [filters, setFilters] = useState<ExecutionFiltersState>({});
  const [isOpen, setIsOpen] = useState(false);

  const handleChange = (key: keyof ExecutionFiltersState, value: string) => {
    const newFilters = { ...filters, [key]: value || undefined };
    setFilters(newFilters);
    onFilterChange(newFilters);
  };

  const handleClear = () => {
    setFilters({});
    onFilterChange({});
  };

  const hasActiveFilters = Object.values(filters).some((v) => v !== undefined && v !== "");

  return (
    <Card className="border-brand-border">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-brand-muted" />
            <h3 className="font-medium text-brand-foreground">
              {t("workflows.executions.filters.title")}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={handleClear}>
                <X className="h-4 w-4 mr-1" />
                {t("workflows.executions.filters.clear")}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsOpen(!isOpen)}
            >
              {isOpen ? t("common.actions.hide") : t("common.actions.show")}
            </Button>
          </div>
        </div>

        {isOpen && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {showWorkflowFilter && workflows.length > 0 && (
              <div>
                <Label htmlFor="workflow">
                  {t("workflows.executions.filters.workflow")}
                </Label>
                <select
                  id="workflow"
                  value={filters.workflowId || ""}
                  onChange={(e) => handleChange("workflowId", e.target.value)}
                  className="w-full px-3 py-2 border border-brand-border rounded-md bg-brand-surface text-brand-foreground focus:outline-none focus:ring-2 focus:ring-brand-primary"
                >
                  <option value="">
                    {t("workflows.executions.filters.allWorkflows")}
                  </option>
                  {workflows.map((workflow) => (
                    <option key={workflow.id} value={workflow.id}>
                      {workflow.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <Label htmlFor="status">
                {t("workflows.executions.filters.status")}
              </Label>
              <select
                id="status"
                value={filters.status || ""}
                onChange={(e) => handleChange("status", e.target.value)}
                className="w-full px-3 py-2 border border-brand-border rounded-md bg-brand-surface text-brand-foreground focus:outline-none focus:ring-2 focus:ring-brand-primary"
              >
                <option value="">
                  {t("workflows.executions.filters.allStatuses")}
                </option>
                <option value="RUNNING">
                  {t("workflows.executions.statuses.RUNNING")}
                </option>
                <option value="QUEUED">
                  {t("workflows.executions.statusLabels.QUEUED")}
                </option>
                <option value="COMPLETED">
                  {t("workflows.executions.statuses.COMPLETED")}
                </option>
                <option value="FAILED">
                  {t("workflows.executions.statuses.FAILED")}
                </option>
                <option value="CANCELLED">
                  {t("workflows.executions.statuses.CANCELLED")}
                </option>
              </select>
            </div>

            <div>
              <Label htmlFor="startDate">
                {t("workflows.executions.filters.startDate")}
              </Label>
              <Input
                id="startDate"
                type="date"
                value={filters.startDate || ""}
                onChange={(e) => handleChange("startDate", e.target.value)}
              />
            </div>

            <div>
              <Label htmlFor="endDate">
                {t("workflows.executions.filters.endDate")}
              </Label>
              <Input
                id="endDate"
                type="date"
                value={filters.endDate || ""}
                onChange={(e) => handleChange("endDate", e.target.value)}
              />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
