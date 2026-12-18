"use client";

import * as React from "react";
import { useState } from "react";
import { Shield, Plus, Search, Edit, Trash2, Users, Lock } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Button, Input, Label, Badge, useToast, Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@flowforge/ui";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { trpc } from "@/lib/trpc";
import { useI18n } from "@/providers/i18n-provider";

type ResourceType = "PIPELINE" | "WORKFLOW" | "DASHBOARD" | "REPORT";
type PermissionLevel = "VIEW" | "EDIT" | "DELETE" | "EXECUTE" | "MANAGE";

type PermissionModalState = {
  isOpen: boolean;
  mode: "create" | "edit";
  data?: {
    id?: string;
    userId?: string;
    groupId?: string;
    resourceType: ResourceType;
    resourceId: string;
    permission: PermissionLevel;
  };
};

export default function PermissionsPage() {
  const { t } = useI18n();
  const { toast } = useToast();
  const utils = trpc.useUtils();
  const [searchQuery, setSearchQuery] = useState("");
  const [filterResourceType, setFilterResourceType] = useState<ResourceType | "ALL">("ALL");
  const [modalState, setModalState] = useState<PermissionModalState>({ isOpen: false, mode: "create" });

  const { data: tenantData } = trpc.tenant.getTenant.useQuery();
  const tenantPlan = tenantData?.tenant?.plan as string | undefined;
  const isEssentialPlan = tenantPlan === "ESSENTIAL";

  // Fetch permissions - usando endpoint que será criado
  const { data: permissions = [], isLoading } = trpc.rbac.listPermissions.useQuery(
    { resourceType: filterResourceType === "ALL" ? undefined : filterResourceType },
    { enabled: !isEssentialPlan }
  );

  const { data: users = [] } = trpc.users.listWithRoles.useQuery();
  const { data: groups = [] } = trpc.userManagement.listGroups.useQuery();

  const grantPermission = trpc.rbac.grantPermission.useMutation({
    onSuccess: () => {
      utils.rbac.listPermissions.invalidate();
      setModalState({ isOpen: false, mode: "create" });
      toast({
        variant: "success",
        title: t("settings.permissions.toasts.grantedTitle"),
        description: t("settings.permissions.toasts.grantedDescription"),
      });
    },
    onError: (error) => {
      toast({
        variant: "error",
        title: t("settings.permissions.toasts.grantError"),
        description: error.message,
      });
    },
  });

  const revokePermission = trpc.rbac.revokePermission.useMutation({
    onSuccess: () => {
      utils.rbac.listPermissions.invalidate();
      toast({
        variant: "success",
        title: t("settings.permissions.toasts.revokedTitle"),
        description: t("settings.permissions.toasts.revokedDescription"),
      });
    },
    onError: (error) => {
      toast({
        variant: "error",
        title: t("settings.permissions.toasts.revokeError"),
        description: error.message,
      });
    },
  });

  const handleOpenModal = (mode: "create" | "edit", data?: PermissionModalState["data"]) => {
    setModalState({ isOpen: true, mode, data });
  };

  const handleCloseModal = () => {
    setModalState({ isOpen: false, mode: "create" });
  };

  const filteredPermissions = permissions.filter((perm: any) =>
    perm.resourceId?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    perm.permission?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (isEssentialPlan) {
    return (
      <ProtectedRoute>
        <div className="p-4 space-y-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{t("settings.permissions.title")}</h1>
            <p className="text-sm text-brand-muted">{t("settings.planGate.unavailableDescription")}</p>
          </div>
          <Card>
            <CardContent className="p-8 text-center">
              <Shield className="h-12 w-12 mx-auto mb-4 text-brand-muted" />
              <p className="text-brand-muted">{t("settings.planGate.unavailableDescription")}</p>
            </CardContent>
          </Card>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="p-4 space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("settings.permissions.title")}</h1>
          <p className="text-sm text-brand-muted">
            {t("settings.permissions.subtitle")}
          </p>
        </div>

        {/* Stats Cards */}
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-sky-500/10 border border-sky-500/20 rounded-[3px]">
                  <Shield className="h-6 w-6 text-sky-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-brand-foreground">{permissions.length}</p>
                  <p className="text-sm text-brand-muted">{t("settings.permissions.stats.activePermissions")}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-[3px]">
                  <Users className="h-6 w-6 text-emerald-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-brand-foreground">{users.length}</p>
                  <p className="text-sm text-brand-muted">{t("settings.permissions.stats.users")}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-[3px]">
                  <Lock className="h-6 w-6 text-purple-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-brand-foreground">{groups.length}</p>
                  <p className="text-sm text-brand-muted">{t("settings.permissions.stats.groups")}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters and Actions */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted" />
              <Input
                type="text"
                placeholder={t("settings.permissions.filters.searchPlaceholder")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={filterResourceType} onValueChange={(value) => setFilterResourceType(value as ResourceType | "ALL")}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder={t("settings.permissions.filters.resourceType")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t("settings.permissions.filters.allTypes")}</SelectItem>
                <SelectItem value="PIPELINE">{t("settings.permissions.filters.pipeline")}</SelectItem>
                <SelectItem value="WORKFLOW">{t("settings.permissions.filters.workflow")}</SelectItem>
                <SelectItem value="DASHBOARD">{t("settings.permissions.filters.dashboard")}</SelectItem>
                <SelectItem value="REPORT">{t("settings.permissions.filters.report")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button onClick={() => handleOpenModal("create")}>
            <Plus className="h-4 w-4 mr-2" />
            {t("settings.permissions.actions.newPermission")}
          </Button>
        </div>

        {/* Permissions Table */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-8 text-center text-brand-muted">{t("settings.permissions.table.loading")}</div>
            ) : filteredPermissions.length === 0 ? (
              <div className="p-8 text-center text-brand-muted">
                <Shield className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>{t("settings.permissions.table.empty")}</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b border-brand-border bg-brand-surface-muted">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider">
                        {t("settings.permissions.table.userGroup")}
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider">
                        {t("settings.permissions.table.resourceType")}
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider">
                        {t("settings.permissions.table.resourceId")}
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider">
                        {t("settings.permissions.table.permission")}
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-brand-muted uppercase tracking-wider">
                        {t("settings.permissions.table.actions")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {filteredPermissions.map((perm: any) => (
                      <tr key={perm.id} className="hover:bg-brand-surface-muted transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            {perm.userId ? (
                              <>
                                <Users className="h-4 w-4 text-blue-600" />
                                <span className="text-sm font-medium">
                                  {users.find(u => u.id === perm.userId)?.name || perm.userId}
                                </span>
                              </>
                            ) : (
                              <>
                                <Shield className="h-4 w-4 text-purple-600" />
                                <span className="text-sm font-medium">
                                  {groups.find(g => g.id === perm.groupId)?.name || perm.groupId}
                                </span>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <Badge variant="indigo">
                            {perm.resourceType}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-brand-muted font-mono">
                          {perm.resourceId}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <Badge variant={
                            perm.permission === "MANAGE" || perm.permission === "DELETE"
                              ? "destructive"
                              : perm.permission === "EDIT"
                              ? "warning"
                              : "success"
                          }>
                            {perm.permission}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <button
                            type="button"
                            onClick={() => revokePermission.mutate({
                              userId: perm.userId,
                              userGroupId: perm.groupId,
                              resourceType: perm.resourceType,
                              resourceId: perm.resourceId,
                              permission: perm.permission,
                            })}
                            className="text-brand-muted hover:text-red-600 transition-colors"
                            title={t("settings.permissions.actions.revoke")}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Create/Edit Modal */}
        {modalState.isOpen && (
          <PermissionModal
            mode={modalState.mode}
            data={modalState.data}
            users={users}
            groups={groups}
            onClose={handleCloseModal}
            onSubmit={(data) => {
              grantPermission.mutate(data);
            }}
          />
        )}
      </div>
    </ProtectedRoute>
  );
}

// Permission Modal Component
function PermissionModal({
  mode,
  data,
  users,
  groups,
  onClose,
  onSubmit,
}: {
  mode: "create" | "edit";
  data?: PermissionModalState["data"];
  users: any[];
  groups: any[];
  onClose: () => void;
  onSubmit: (data: any) => void;
}) {
  const { t } = useI18n();
  const [targetType, setTargetType] = useState<"user" | "group">("user");
  const [userId, setUserId] = useState(data?.userId || "");
  const [groupId, setGroupId] = useState(data?.groupId || "");
  const [resourceType, setResourceType] = useState<ResourceType>(data?.resourceType || "WORKFLOW");
  const [resourceId, setResourceId] = useState(data?.resourceId || "");
  const [permission, setPermission] = useState<PermissionLevel>(data?.permission || "VIEW");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      userId: targetType === "user" ? userId : undefined,
      groupId: targetType === "group" ? groupId : undefined,
      resourceType,
      resourceId,
      permission,
    });
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{mode === "create" ? t("settings.permissions.modal.createTitle") : t("settings.permissions.modal.editTitle")}</CardTitle>
          <CardDescription>
            {t("settings.permissions.modal.description")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>{t("settings.permissions.modal.grantTo")}</Label>
              <div className="flex gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    checked={targetType === "user"}
                    onChange={() => setTargetType("user")}
                    className="text-blue-600"
                  />
                  <span className="text-sm">{t("settings.permissions.modal.user")}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    checked={targetType === "group"}
                    onChange={() => setTargetType("group")}
                    className="text-blue-600"
                  />
                  <span className="text-sm">{t("settings.permissions.modal.group")}</span>
                </label>
              </div>
            </div>

            {targetType === "user" ? (
              <div className="space-y-2">
                <Label htmlFor="userId">{t("settings.permissions.modal.user")}</Label>
                <Select value={userId} onValueChange={setUserId}>
                  <SelectTrigger id="userId">
                    <SelectValue placeholder={t("settings.permissions.modal.selectUser")} />
                  </SelectTrigger>
                  <SelectContent>
                    {users.map((user) => (
                      <SelectItem key={user.id} value={user.id}>
                        {user.name || user.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="groupId">{t("settings.permissions.modal.group")}</Label>
                <Select value={groupId} onValueChange={setGroupId}>
                  <SelectTrigger id="groupId">
                    <SelectValue placeholder={t("settings.permissions.modal.selectGroup")} />
                  </SelectTrigger>
                  <SelectContent>
                    {groups.map((group) => (
                      <SelectItem key={group.id} value={group.id}>
                        {group.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="resourceType">{t("settings.permissions.modal.resourceType")}</Label>
              <select
                id="resourceType"
                value={resourceType}
                onChange={(e) => setResourceType(e.target.value as ResourceType)}
                className="w-full rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                required
              >
                <option value="PIPELINE">{t("settings.permissions.filters.pipeline")}</option>
                <option value="WORKFLOW">{t("settings.permissions.filters.workflow")}</option>
                <option value="DASHBOARD">{t("settings.permissions.filters.dashboard")}</option>
                <option value="REPORT">{t("settings.permissions.filters.report")}</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="resourceId">{t("settings.permissions.modal.resourceId")}</Label>
              <Input
                id="resourceId"
                value={resourceId}
                onChange={(e) => setResourceId(e.target.value)}
                placeholder={t("settings.permissions.modal.resourceIdPlaceholder")}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="permission">{t("settings.permissions.modal.permissionLevel")}</Label>
              <select
                id="permission"
                value={permission}
                onChange={(e) => setPermission(e.target.value as PermissionLevel)}
                className="w-full rounded-lg border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                required
              >
                <option value="VIEW">{t("settings.permissions.modal.levels.view")}</option>
                <option value="EDIT">{t("settings.permissions.modal.levels.edit")}</option>
                <option value="DELETE">{t("settings.permissions.modal.levels.delete")}</option>
                <option value="EXECUTE">{t("settings.permissions.modal.levels.execute")}</option>
                <option value="MANAGE">{t("settings.permissions.modal.levels.manage")}</option>
              </select>
            </div>

            <div className="flex gap-2 pt-4">
              <Button type="button" variant="secondary" onClick={onClose} className="flex-1">
                {t("settings.permissions.actions.cancel")}
              </Button>
              <Button type="submit" className="flex-1">
                {mode === "create" ? t("settings.permissions.actions.grant") : t("settings.permissions.actions.update")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
