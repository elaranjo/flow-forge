"use client";

import { Button, useToast } from "@flowforge/ui";
import { trpc } from "@/lib/trpc";
import { useRolesCache } from "@/hooks/useRolesCache";
import { useI18n } from "@/providers/i18n-provider";
import * as React from "react";
import { useState } from "react";
import type { User, CustomRole, UserGroup } from "@/types/rbac";

// User Modal Component
export function UserModal({ 
  mode, 
  user, 
  onClose 
}: { 
  mode: "create" | "edit"; 
  user?: User; 
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [formData, setFormData] = useState({
    email: user?.email || "",
    name: user?.name || "",
    firstName: "",
    lastName: "",
    roleIds: user?.customRoles?.map((cr) => cr.roleId) || [],
  });

  const utils = trpc.useUtils();
  const { roles } = useRolesCache();
  const { toast } = useToast();
  const { data: userAllRoles } = mode === "edit" && user ? trpc.users.getAllRoles.useQuery({ userId: user.id }) : { data: null };

  const inviteUserMutation = trpc.users.inviteUser.useMutation({
    onSuccess: () => {
      utils.users.listWithRoles.invalidate();
      toast({
        variant: "success",
        title: t("legacy.settings.users.modals.user.toasts.inviteSuccessTitle"),
        description: t("legacy.settings.users.modals.user.toasts.inviteSuccessDescription"),
      });
      onClose();
    },
    onError: (error) => {
      toast({
        variant: "error",
        title: t("legacy.settings.users.modals.user.toasts.inviteErrorTitle"),
        description: error.message,
      });
    },
  });

  const updateUserRolesMutation = trpc.users.updateUserRoles.useMutation({
    onSuccess: () => {
      utils.users.listWithRoles.invalidate();
      utils.users.getAllRoles.invalidate();
      toast({
        variant: "success",
        title: t("legacy.settings.users.modals.user.toasts.rolesUpdatedTitle"),
        description: t("legacy.settings.users.modals.user.toasts.rolesUpdatedDescription"),
      });
      onClose();
    },
    onError: (error) => {
      toast({
        variant: "error",
        title: t("legacy.settings.users.modals.user.toasts.rolesUpdateErrorTitle"),
        description: error.message,
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (mode === "create") {
      // Invite new user
      inviteUserMutation.mutate({
        email: formData.email,
        firstName: formData.firstName,
        lastName: formData.lastName,
        roleIds: formData.roleIds,
      });
    } else if (mode === "edit" && user) {
      // Update user roles
      updateUserRolesMutation.mutate({
        userId: user.id,
        roleIds: formData.roleIds,
      });
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-brand-surface rounded-[3px] shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-brand-border">
          <h2 className="text-xl font-semibold text-brand-foreground">
            {mode === "create"
              ? t("legacy.settings.users.modals.user.titleCreate")
              : t("legacy.settings.users.modals.user.titleEdit")}
          </h2>
        </div>
        
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-brand-foreground mb-2">
              {t("legacy.settings.users.modals.user.email")}
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              disabled={mode === "edit"}
              className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-4 py-2 text-sm text-brand-foreground disabled:opacity-50"
              placeholder={t("legacy.settings.users.modals.user.emailPlaceholder")}
              required
            />
            {mode === "create" && (
              <p className="text-xs text-brand-muted mt-1">
                {t("legacy.settings.users.modals.user.inviteHint")}
              </p>
            )}
          </div>

          {mode === "create" && (
            <>
              <div>
                <label className="block text-sm font-medium text-brand-foreground mb-2">
                  {t("legacy.settings.users.modals.user.firstName")}
                </label>
                <input
                  type="text"
                  value={formData.firstName}
                  onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                  className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-4 py-2 text-sm text-brand-foreground"
                  placeholder={t("legacy.settings.users.modals.user.firstNamePlaceholder")}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-brand-foreground mb-2">
                  {t("legacy.settings.users.modals.user.lastName")}
                </label>
                <input
                  type="text"
                  value={formData.lastName}
                  onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                  className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-4 py-2 text-sm text-brand-foreground"
                  placeholder={t("legacy.settings.users.modals.user.lastNamePlaceholder")}
                />
              </div>
            </>
          )}

          {mode === "edit" && (
            <>
              <div>
                <label className="block text-sm font-medium text-brand-foreground mb-2">
                  {t("legacy.settings.users.modals.user.name")}
                </label>
                <input
                  type="text"
                  value={formData.name}
                  disabled
                  className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-4 py-2 text-sm text-brand-foreground disabled:opacity-50"
                />
              </div>


            </>
          )}

          <div>
            <label className="block text-sm font-medium text-brand-foreground mb-2">
              {t("legacy.settings.users.modals.user.customRoles")}
            </label>
            <div className="space-y-2 max-h-48 overflow-y-auto border border-brand-border rounded-[3px] p-3">
              {roles && roles.length > 0 ? (
                roles.map((role) => (
                  <label key={role.id} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.roleIds.includes(role.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setFormData({ ...formData, roleIds: [...formData.roleIds, role.id] });
                        } else {
                          setFormData({ ...formData, roleIds: formData.roleIds.filter(id => id !== role.id) });
                        }
                      }}
                      className="rounded border-brand-border"
                    />
                    <span className="text-sm text-brand-foreground">{role.name}</span>
                  </label>
                ))
              ) : (
                <p className="text-xs text-brand-muted">{t("legacy.settings.users.modals.user.emptyCustomRoles")}</p>
              )}
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <Button type="button" variant="secondary" onClick={onClose} className="flex-1">
              {t("legacy.settings.users.modals.user.actions.cancel")}
            </Button>
            <Button 
              type="submit" 
              className="flex-1" 
              disabled={inviteUserMutation.isPending || updateUserRolesMutation.isPending}
            >
              {mode === "create" 
                ? (inviteUserMutation.isPending
                  ? t("legacy.settings.users.modals.user.actions.sendingInvite")
                  : t("legacy.settings.users.modals.user.actions.sendInvite"))
                : (updateUserRolesMutation.isPending
                  ? t("legacy.settings.users.modals.user.actions.saving")
                  : t("legacy.settings.users.modals.user.actions.save"))
              }
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

// Role Modal Component
export function RoleModal({ 
  mode, 
  role, 
  onClose 
}: { 
  mode: "create" | "edit"; 
  role?: CustomRole; 
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [formData, setFormData] = useState({
    name: role?.name || "",
    description: role?.description || "",
    permissionIds: role?.permissions?.map((p) => p.permissionId) || [],
  });

  const utils = trpc.useUtils();
  const { data: permissions } = trpc.users.listPermissions.useQuery();
  const { toast } = useToast();
  const { invalidateCache } = useRolesCache();

  const createMutation = trpc.users.createCustomRole.useMutation({
    onSuccess: () => {
      utils.users.listCustomRoles.invalidate();
      invalidateCache();
      toast({
        variant: "success",
        title: t("legacy.settings.users.modals.role.toasts.createTitle"),
        description: t("legacy.settings.users.modals.role.toasts.createDescription"),
      });
      onClose();
    },
    onError: (error) => {
      toast({
        variant: "error",
        title: t("legacy.settings.users.modals.role.toasts.createErrorTitle"),
        description: error.message,
      });
    },
  });

  const updateMutation = trpc.users.updateCustomRole.useMutation({
    onSuccess: () => {
      utils.users.listCustomRoles.invalidate();
      invalidateCache();
      toast({
        variant: "success",
        title: t("legacy.settings.users.modals.role.toasts.updateTitle"),
        description: t("legacy.settings.users.modals.role.toasts.updateDescription"),
      });
      onClose();
    },
    onError: (error) => {
      toast({
        variant: "error",
        title: t("legacy.settings.users.modals.role.toasts.updateErrorTitle"),
        description: error.message,
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (mode === "create") {
      createMutation.mutate(formData);
    } else if (role) {
      updateMutation.mutate({
        roleId: role.id,
        ...formData,
      });
    }
  };

  // Group permissions by category
  const permissionsByCategory = (permissions || []).reduce((acc, perm) => {
    if (!acc[perm.category]) {
      acc[perm.category] = [];
    }
    acc[perm.category]!.push(perm);
    return acc;
  }, {} as Record<string, Array<NonNullable<typeof permissions>[number]>>);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-brand-surface rounded-[3px] shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-brand-border">
          <h2 className="text-xl font-semibold text-brand-foreground">
            {mode === "create"
              ? t("legacy.settings.users.modals.role.titleCreate")
              : t("legacy.settings.users.modals.role.titleEdit")}
          </h2>
        </div>
        
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-brand-foreground mb-2">
              {t("legacy.settings.users.modals.role.name")}
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-4 py-2 text-sm text-brand-foreground"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-brand-foreground mb-2">
              {t("legacy.settings.users.modals.role.description")}
            </label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-4 py-2 text-sm text-brand-foreground"
              rows={3}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-brand-foreground mb-2">
              {t("legacy.settings.users.modals.role.permissions")}
            </label>
            <div className="space-y-4 max-h-96 overflow-y-auto border border-brand-border rounded-[3px] p-4">
              {Object.entries(permissionsByCategory).map(([category, perms]) => (
                <div key={category}>
                  <h3 className="text-sm font-semibold text-brand-foreground mb-2 capitalize">
                    {category}
                  </h3>
                  <div className="space-y-2 pl-2">
                    {(perms as any[]).map((perm) => (
                      <label key={perm.id} className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.permissionIds.includes(perm.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setFormData({ ...formData, permissionIds: [...formData.permissionIds, perm.id] });
                            } else {
                              setFormData({ ...formData, permissionIds: formData.permissionIds.filter(id => id !== perm.id) });
                            }
                          }}
                          className="rounded border-brand-border mt-0.5"
                        />
                        <div>
                          <span className="text-sm text-brand-foreground">{perm.description || perm.name}</span>
                          <p className="text-xs text-brand-muted">{perm.name}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <Button type="button" variant="secondary" onClick={onClose} className="flex-1">
              {t("legacy.settings.users.modals.role.actions.cancel")}
            </Button>
            <Button 
              type="submit" 
              className="flex-1" 
              disabled={createMutation.isPending || updateMutation.isPending}
            >
              {(createMutation.isPending || updateMutation.isPending)
                ? t("legacy.settings.users.modals.role.actions.saving")
                : t("legacy.settings.users.modals.role.actions.save")}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

// Group Modal Component
export function GroupModal({
  mode,
  group,
  onClose,
}: {
  mode: "create" | "edit";
  group?: UserGroup;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const groupRoles = ((group as (UserGroup & { roles?: Array<{ roleId: string }> }) | undefined)?.roles || []);
  const existingRoleIds = groupRoles.map((r) => r.roleId);
  const [formData, setFormData] = useState({
    name: group?.name || "",
    roleIds: existingRoleIds,
  });

  const { roles: profiles, invalidateCache } = useRolesCache();
  const utils = trpc.useUtils();
  const { toast } = useToast();

  const createMutation = trpc.userManagement.createGroup.useMutation();
  const updateMutation = trpc.userManagement.updateGroup.useMutation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (mode === "create") {
      await createMutation.mutateAsync({
        name: formData.name,
        roleIds: formData.roleIds,
      });

      utils.userManagement.listGroups.invalidate();
      toast({
        variant: "success",
        title: t("legacy.settings.users.modals.group.toasts.createTitle"),
        description: t("legacy.settings.users.modals.group.toasts.createDescription"),
      });
      onClose();
      return;
    }

    if (mode === "edit" && group) {
      await updateMutation.mutateAsync({
        groupId: group.id,
        data: { name: formData.name, roleIds: formData.roleIds },
      });

      utils.userManagement.listGroups.invalidate();
      toast({
        variant: "success",
        title: t("legacy.settings.users.modals.group.toasts.updateTitle"),
        description: t("legacy.settings.users.modals.group.toasts.updateDescription"),
      });
      onClose();
    }
  };

  const toggleRole = (roleId: string) => {
    setFormData((prev) => {
      const exists = prev.roleIds.includes(roleId);
      return {
        ...prev,
        roleIds: exists
          ? prev.roleIds.filter((id) => id !== roleId)
          : [...prev.roleIds, roleId],
      };
    });
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-brand-surface rounded-[3px] shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-brand-border">
          <h2 className="text-xl font-semibold text-brand-foreground">
            {mode === "create"
              ? t("legacy.settings.users.modals.group.titleCreate")
              : t("legacy.settings.users.modals.group.titleEdit")}
          </h2>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-brand-foreground mb-2">
              {t("legacy.settings.users.modals.group.name")}
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-4 py-2 text-sm text-brand-foreground"
              placeholder={t("legacy.settings.users.modals.group.namePlaceholder")}
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-brand-foreground mb-2">
              {t("legacy.settings.users.modals.group.selectRoles")}
            </label>
            <div className="space-y-2 max-h-64 overflow-y-auto border border-brand-border rounded-[3px] p-3">
              {profiles?.map((role) => (
                <label
                  key={role.id}
                  className="flex items-center gap-2 cursor-pointer rounded-[3px] px-2 py-1 hover:bg-brand-surface-muted"
                >
                  <input
                    type="checkbox"
                    checked={formData.roleIds.includes(role.id)}
                    onChange={() => toggleRole(role.id)}
                    className="rounded border-brand-border"
                  />
                  <span className="text-sm text-brand-foreground">{role.name}</span>
                </label>
              ))}
              {profiles?.length === 0 && (
                <p className="text-xs text-brand-muted">{t("legacy.settings.users.modals.group.emptyRoles")}</p>
              )}
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <Button type="button" variant="secondary" onClick={onClose} className="flex-1">
              {t("legacy.settings.users.modals.group.actions.cancel")}
            </Button>
            <Button
              type="submit"
              className="flex-1"
              disabled={createMutation.isPending || updateMutation.isPending}
            >
              {createMutation.isPending || updateMutation.isPending
                ? t("legacy.settings.users.modals.group.actions.saving")
                : t("legacy.settings.users.modals.group.actions.save")}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

// Delete Confirmation Modal
export function DeleteConfirmModal({ 
  type, 
  item, 
  onClose 
}: { 
  type: "user" | "role" | "permission" | "group"; 
  item: any; 
  onClose: () => void;
}) {
  const { t } = useI18n();
  const utils = trpc.useUtils();
  const { toast } = useToast();

  const deleteRoleMutation = trpc.users.deleteCustomRole.useMutation({
    onSuccess: () => {
      utils.users.listCustomRoles.invalidate();
      toast({
        variant: "success",
        title: t("legacy.settings.users.modals.delete.toasts.roleDeletedTitle"),
        description: t("legacy.settings.users.modals.delete.toasts.roleDeletedDescription"),
      });
      onClose();
    },
    onError: (error) => {
      toast({
        variant: "error",
        title: t("legacy.settings.users.modals.delete.toasts.roleDeleteErrorTitle"),
        description: error.message,
      });
    },
  });

  const removeRoleMutation = trpc.users.removeRoleFromUser.useMutation({
    onSuccess: () => {
      utils.users.listWithRoles.invalidate();
      toast({
        variant: "success",
        title: t("legacy.settings.users.modals.delete.toasts.rolesRemovedTitle"),
        description: t("legacy.settings.users.modals.delete.toasts.rolesRemovedDescription"),
      });
      onClose();
    },
    onError: (error) => {
      toast({
        variant: "error",
        title: t("legacy.settings.users.modals.delete.toasts.rolesRemoveErrorTitle"),
        description: error.message,
      });
    },
  });

  const handleDelete = () => {
    if (type === "role") {
      deleteRoleMutation.mutate({ roleId: item.id });
    } else if (type === "user" && item.customRoles?.length > 0) {
      // Remove all roles from user
      item.customRoles.forEach((cr: any) => {
        removeRoleMutation.mutate({
          userId: item.id,
          roleId: cr.roleId,
        });
      });
    } else {
      toast({
        variant: "error",
        title: t("legacy.settings.users.modals.delete.toasts.actionUnavailableTitle"),
        description: t("legacy.settings.users.modals.delete.toasts.actionUnavailableDescription"),
      });
      onClose();
    }
  };

  const getItemName = () => {
    if (type === "user") return item.name || item.email;
    if (type === "role") return item.name;
    return item.name;
  };

  const getTypeName = () => {
    if (type === "user") return t("legacy.settings.users.modals.delete.types.user");
    if (type === "role") return t("legacy.settings.users.modals.delete.types.role");
    return t("legacy.settings.users.modals.delete.types.permission");
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-brand-surface rounded-[3px] shadow-xl max-w-md w-full">
        <div className="p-6 border-b border-brand-border">
          <h2 className="text-xl font-semibold text-brand-foreground">
            {t("legacy.settings.users.modals.delete.title")}
          </h2>
        </div>
        
        <div className="p-6">
          <p className="text-brand-foreground mb-4">
            {type === "user"
              ? t("legacy.settings.users.modals.delete.descriptionUser", { name: getItemName() })
              : t("legacy.settings.users.modals.delete.descriptionOther", {
                  type: getTypeName(),
                  name: getItemName(),
                })}
          </p>
          {type === "role" && (
            <p className="text-sm text-brand-muted">
              {t("legacy.settings.users.modals.delete.roleWarning")}
            </p>
          )}
        </div>

        <div className="p-6 border-t border-brand-border flex gap-3">
          <Button type="button" variant="secondary" onClick={onClose} className="flex-1">
            {t("legacy.settings.users.modals.delete.actions.cancel")}
          </Button>
          <Button 
            type="button" 
            onClick={handleDelete}
            className="flex-1 bg-red-600 hover:bg-red-700"
            disabled={deleteRoleMutation.isPending || removeRoleMutation.isPending}
          >
            {(deleteRoleMutation.isPending || removeRoleMutation.isPending)
              ? t("legacy.settings.users.modals.delete.actions.deleting")
              : t("legacy.settings.users.modals.delete.actions.delete")}
          </Button>
        </div>
      </div>
    </div>
  );
}
