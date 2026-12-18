"use client";

import * as React from "react";
import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Users, Shield, Plus, Search, Edit, Trash2, MoreVertical } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Button, Tabs, TabsList, TabsTrigger } from "@flowforge/ui";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { trpc } from "@/lib/trpc";
import { useRolesCache } from "@/hooks/useRolesCache";
import { useI18n } from "@/providers/i18n-provider";
import { UserModal, RoleModal, GroupModal, DeleteConfirmModal } from "./modals";

type Tab = "users" | "roles" | "groups";

type ModalState = {
  type: "create" | "edit" | "delete" | null;
  target: "user" | "role" | "group" | null;
  data?: any;
};

export default function UsersSettingsPage() {
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<Tab>("users");
  const [searchQuery, setSearchQuery] = useState("");
  const [modalState, setModalState] = useState<ModalState>({ type: null, target: null });

  // Carrega roles em memória assim que a página é aberta
  useRolesCache();

  // Suporte a query params para navegação direta
  useEffect(() => {
    const tab = searchParams.get("tab") as Tab | null;
    const action = searchParams.get("action");

    if (tab && ["users", "roles", "groups"].includes(tab)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional state sync from external data source
      setActiveTab(tab);
    }

    if (action === "create") {
      const target = tab === "roles" ? "role" : tab === "groups" ? "group" : "user";
      setModalState({ type: "create", target });
    }
  }, [searchParams]);

  const handleOpenModal = (type: ModalState["type"], target: ModalState["target"], data?: any) => {
    setModalState({ type, target, data });
  };

  const handleCloseModal = () => {
    setModalState({ type: null, target: null, data: undefined });
  };

  return (
    <ProtectedRoute>
      <div className="p-4 space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("legacy.settings.users.page.title")}</h1>
          <p className="text-sm text-brand-muted">
            {t("legacy.settings.users.page.description")}
          </p>
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as Tab)}>
          <TabsList variant="line">
            <TabsTrigger value="users">
              <Users className="h-4 w-4" />
              {t("legacy.settings.users.page.tabs.users")}
            </TabsTrigger>
            <TabsTrigger value="roles">
              <Shield className="h-4 w-4" />
              {t("legacy.settings.users.page.tabs.roles")}
            </TabsTrigger>
            <TabsTrigger value="groups">
              <Users className="h-4 w-4" />
              {t("legacy.settings.users.page.tabs.groups")}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* Content */}
        <div className="space-y-4">
          {/* Search and Actions */}
          <div className="flex items-center justify-between gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted" />
              <input
                type="text"
                placeholder={
                  activeTab === "users"
                    ? t("legacy.settings.users.page.search.users")
                    : activeTab === "roles"
                    ? t("legacy.settings.users.page.search.roles")
                    : t("legacy.settings.users.page.search.groups")
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-brand-border bg-brand-surface pl-10 pr-4 py-2 text-sm text-brand-foreground placeholder:text-brand-muted focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <Button onClick={() => handleOpenModal("create", activeTab === "users" ? "user" : activeTab === "roles" ? "role" : "group")}>
              <Plus className="h-4 w-4 mr-2" />
              {activeTab === "users" && t("legacy.settings.users.page.create.user")}
              {activeTab === "roles" && t("legacy.settings.users.page.create.role")}
              {activeTab === "groups" && t("legacy.settings.users.page.create.group")}
            </Button>
          </div>

          {/* Tab Content */}
          {activeTab === "users" && <UsersTab searchQuery={searchQuery} onEdit={(user) => handleOpenModal("edit", "user", user)} onDelete={(user) => handleOpenModal("delete", "user", user)} />}
          {activeTab === "roles" && <RolesTab searchQuery={searchQuery} onEdit={(role) => handleOpenModal("edit", "role", role)} onDelete={(role) => handleOpenModal("delete", "role", role)} />}
          {activeTab === "groups" && <GroupsTab searchQuery={searchQuery} onEdit={(group) => handleOpenModal("edit", "group", group)} onDelete={(group) => handleOpenModal("delete", "group", group)} />}
        </div>

        {/* Modals */}
        {modalState.type === "create" && modalState.target === "user" && (
          <UserModal mode="create" onClose={handleCloseModal} />
        )}
        {modalState.type === "edit" && modalState.target === "user" && modalState.data && (
          <UserModal mode="edit" user={modalState.data} onClose={handleCloseModal} />
        )}
        {modalState.type === "create" && modalState.target === "role" && (
          <RoleModal mode="create" onClose={handleCloseModal} />
        )}
        {modalState.type === "edit" && modalState.target === "role" && modalState.data && (
          <RoleModal mode="edit" role={modalState.data} onClose={handleCloseModal} />
        )}
        {modalState.type === "delete" && modalState.data && (
          <DeleteConfirmModal
            type={modalState.target!}
            item={modalState.data}
            onClose={handleCloseModal}
          />
        )}
        {modalState.type === "create" && modalState.target === "group" && (
          <GroupModal mode="create" onClose={handleCloseModal} />
        )}
        {modalState.type === "edit" && modalState.target === "group" && modalState.data && (
          <GroupModal mode="edit" group={modalState.data} onClose={handleCloseModal} />
        )}
      </div>
    </ProtectedRoute>
  );
}

// Users Tab Component
function UsersTab({ 
  searchQuery, 
  onEdit, 
  onDelete 
}: { 
  searchQuery: string;
  onEdit: (user: any) => void;
  onDelete: (user: any) => void;
}) {
  const { t, locale } = useI18n();
  // Fetch real data from backend
  const { data: users, isLoading } = trpc.users.listWithRoles.useQuery();

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-brand-muted">
          {t("legacy.settings.users.page.loading.users")}
        </CardContent>
      </Card>
    );
  }

  const filteredUsers = (users || []).filter(
    (user) =>
      user.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <Card>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-brand-border bg-brand-surface-muted">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider">
                  {t("legacy.settings.users.page.table.user")}
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider">
                  {t("legacy.settings.users.page.table.role")}
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider">
                  {t("legacy.settings.users.page.table.status")}
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider">
                  {t("legacy.settings.users.page.table.lastAccess")}
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-brand-muted uppercase tracking-wider">
                  {t("legacy.settings.users.page.table.actions")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-brand-muted">
                    {t("legacy.settings.users.page.table.emptyUsers")}
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const roleNames = user.customRoles?.map(cr => cr.role.name).join(", ") || user.role;
                  const dateLocale = locale === "pt" ? "pt-BR" : locale === "es" ? "es-ES" : "en-US";
                  const formattedDate = user.updatedAt ? new Date(user.updatedAt).toLocaleDateString(dateLocale) : "-";
                  
                  return (
                    <tr key={user.id} className="hover:bg-brand-surface-muted transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div>
                          <div className="text-sm font-medium text-brand-foreground">
                            {user.name || t("legacy.settings.users.page.table.fallbackName")}
                          </div>
                          <div className="text-sm text-brand-muted">{user.email}</div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/10 text-blue-600 border border-blue-500/20">
                          {roleNames}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/10 text-green-600 border border-green-500/20">
                          {t("legacy.settings.users.page.table.active")}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-brand-muted">
                        {formattedDate}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onEdit(user)}
                            className="text-brand-muted hover:text-brand-foreground transition-colors"
                            title={t("legacy.settings.users.page.actions.edit")}
                          >
                            <Edit className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(user)}
                            className="text-brand-muted hover:text-red-600 transition-colors"
                            title={t("legacy.settings.users.page.actions.delete")}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

// Roles Tab Component
function RolesTab({ 
  searchQuery,
  onEdit,
  onDelete
}: { 
  searchQuery: string;
  onEdit: (role: any) => void;
  onDelete: (role: any) => void;
}) {
  const { t } = useI18n();
  // Fetch real data from backend
  const { data: roles, isLoading } = trpc.users.listCustomRoles.useQuery();

  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardContent className="p-8 text-center text-brand-muted">
            {t("legacy.settings.users.page.loading.roles")}
          </CardContent>
        </Card>
      </div>
    );
  }

  const filteredRoles = (roles || []).filter((role) =>
    role.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {filteredRoles.map((role) => (
        <Card key={role.id}>
          <CardHeader>
            <div className="flex items-start justify-between">
              <div>
                <CardTitle className="text-lg">{role.name}</CardTitle>
                <CardDescription className="mt-1">{role.description}</CardDescription>
              </div>
              <button
                type="button"
                className="text-brand-muted hover:text-brand-foreground transition-colors"
              >
                <MoreVertical className="h-4 w-4" />
              </button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-brand-muted">
              <Users className="h-4 w-4" />
              <span>{t("legacy.settings.users.page.roles.usersCount", { count: role._count?.users || 0 })}</span>
            </div>
            <div>
              <p className="text-xs font-medium text-brand-muted uppercase tracking-wider mb-2">
                {t("legacy.settings.users.page.roles.permissions")}
              </p>
              <div className="space-y-1">
                {role.permissions.slice(0, 3).map((perm) => (
                  <div key={perm.id} className="flex items-center gap-2 text-sm text-brand-foreground">
                    <div className="h-1.5 w-1.5 rounded-full bg-green-500" />
                    {perm.permission.description || perm.permission.name}
                  </div>
                ))}
                {role.permissions.length > 3 && (
                  <p className="text-xs text-brand-muted">
                    {t("legacy.settings.users.page.roles.more", { count: role.permissions.length - 3 })}
                  </p>
                )}
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="secondary" size="sm" className="flex-1" onClick={() => onEdit(role)}>
                <Edit className="h-3 w-3 mr-1" />
                {t("legacy.settings.users.page.actions.edit")}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => onDelete(role)}>
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// Groups Tab Component
function GroupsTab({ 
  searchQuery,
  onEdit,
  onDelete
}: { 
  searchQuery: string;
  onEdit: (group: any) => void;
  onDelete: (group: any) => void;
}) {
  const { t } = useI18n();
  const [menuOpenId, setMenuOpenId] = React.useState<string | null>(null);
  
  // Fetch real data from backend
  const { data: groups, isLoading } = trpc.userManagement.listGroups.useQuery();

  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardContent className="p-8 text-center text-brand-muted">
            {t("legacy.settings.users.page.loading.groups")}
          </CardContent>
        </Card>
      </div>
    );
  }

  const filteredGroups = (groups || []).filter((group) =>
    group.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {filteredGroups.map((group) => (
        <Card key={group.id}>
          <CardHeader>
            <div className="flex items-start justify-between">
              <div>
                <CardTitle className="text-lg">{group.name}</CardTitle>
              </div>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpenId(menuOpenId === group.id ? null : group.id)}
                  className="text-brand-muted hover:text-brand-foreground transition-colors"
                >
                  <MoreVertical className="h-4 w-4" />
                </button>
                {menuOpenId === group.id && (
                  <div className="absolute right-0 mt-2 w-48 bg-brand-surface border border-brand-border rounded-lg shadow-lg z-10">
                    <button
                      type="button"
                      onClick={() => {
                        onEdit(group);
                        setMenuOpenId(null);
                      }}
                      className="w-full text-left px-4 py-2 text-sm text-brand-foreground hover:bg-brand-surface-muted transition-colors flex items-center gap-2"
                    >
                      <Edit className="h-4 w-4" />
                      {t("legacy.settings.users.page.roles.editGroup")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(group);
                        setMenuOpenId(null);
                      }}
                      className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-brand-surface-muted transition-colors flex items-center gap-2 border-t border-brand-border"
                    >
                      <Trash2 className="h-4 w-4" />
                      {t("legacy.settings.users.page.roles.deleteGroup")}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-brand-muted">
              <Users className="h-4 w-4" />
              <span>{t("legacy.settings.users.page.roles.membersCount", { count: group.members?.length || 0 })}</span>
            </div>
            <div>
              <p className="text-xs font-medium text-brand-muted uppercase tracking-wider mb-2">
                {t("legacy.settings.users.page.roles.rolesLabel")}
              </p>
              <div className="space-y-1">
                {group.roles && group.roles.length > 0 ? (
                  group.roles.slice(0, 3).map((gr) => (
                    <div key={gr.roleId} className="flex items-center gap-2 text-sm text-brand-foreground">
                      <div className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                      {gr.role?.name}
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-brand-muted">{t("legacy.settings.users.page.roles.emptyRole")}</p>
                )}
                {group.roles && group.roles.length > 3 && (
                  <p className="text-xs text-brand-muted">
                    {t("legacy.settings.users.page.roles.more", { count: group.roles.length - 3 })}
                  </p>
                )}
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button variant="secondary" size="sm" className="flex-1" onClick={() => onEdit(group)}>
                <Edit className="h-3 w-3 mr-1" />
                {t("legacy.settings.users.page.actions.edit")}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => onDelete(group)}>
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
