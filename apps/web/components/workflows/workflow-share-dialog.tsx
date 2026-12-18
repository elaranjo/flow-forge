"use client";

import { useState } from "react";
import { Users, UserPlus, Trash2, Shield } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  Button,
  Label,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  useToast,
  Badge,
} from "@flowforge/ui";
import { trpc } from "@/lib/trpc";
import { formatDistanceToNow } from "date-fns";
import { ptBR, es, enUS } from "date-fns/locale";
import { useI18n } from "@/providers/i18n-provider";

type WorkflowSharePermission = "VIEW" | "EDIT" | "EXECUTE" | "MANAGE";

interface WorkflowShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workflowId: string;
  workflowName: string;
}

export function WorkflowShareDialog({
  open,
  onOpenChange,
  workflowId,
  workflowName,
}: WorkflowShareDialogProps) {
  const { t, locale } = useI18n();
  const { toast } = useToast();
  const utils = trpc.useUtils();

  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [selectedPermission, setSelectedPermission] = useState<WorkflowSharePermission>("VIEW");
  const [shareType, setShareType] = useState<"user" | "group">("user");

  const { data: shares = [], isLoading: isLoadingShares } =
    trpc.workflowOwnership.listWorkflowShares.useQuery(
      { workflowId },
      { enabled: open }
    );

  const { data: ownership } = trpc.workflowOwnership.getOwnership.useQuery(
    { workflowId },
    { enabled: open }
  );

  const { data: users = [] } = trpc.users.listWithRoles.useQuery(undefined, {
    enabled: open,
  });

  const { data: groups = [] } = trpc.userManagement.listGroups.useQuery(undefined, {
    enabled: open,
  });

  const shareWorkflowMutation = trpc.workflowOwnership.shareWorkflow.useMutation({
    onSuccess: () => {
      utils.workflowOwnership.listWorkflowShares.invalidate({ workflowId });
      toast({
        title: t("legacy.workflows.share.toasts.sharedTitle"),
        description: t("legacy.workflows.share.toasts.sharedDescription"),
        variant: "default",
      });
      setSelectedUserId("");
      setSelectedGroupId("");
      setSelectedPermission("VIEW");
    },
    onError: (error) => {
      toast({
        title: t("legacy.workflows.share.toasts.shareErrorTitle"),
        description: error.message,
        variant: "error",
      });
    },
  });

  const unshareWorkflowMutation = trpc.workflowOwnership.unshareWorkflow.useMutation({
    onSuccess: () => {
      utils.workflowOwnership.listWorkflowShares.invalidate({ workflowId });
      toast({
        title: t("legacy.workflows.share.toasts.unsharedTitle"),
        description: t("legacy.workflows.share.toasts.unsharedDescription"),
        variant: "default",
      });
    },
    onError: (error) => {
      toast({
        title: t("legacy.workflows.share.toasts.unshareErrorTitle"),
        description: error.message,
        variant: "error",
      });
    },
  });

  const handleShare = () => {
    if (shareType === "user" && !selectedUserId) {
      toast({
        title: t("legacy.workflows.share.validation.selectUserTitle"),
        description: t("legacy.workflows.share.validation.selectUserDescription"),
        variant: "error",
      });
      return;
    }

    if (shareType === "group" && !selectedGroupId) {
      toast({
        title: t("legacy.workflows.share.validation.selectGroupTitle"),
        description: t("legacy.workflows.share.validation.selectGroupDescription"),
        variant: "error",
      });
      return;
    }

    shareWorkflowMutation.mutate({
      workflowId,
      userId: shareType === "user" ? selectedUserId : undefined,
      userGroupId: shareType === "group" ? selectedGroupId : undefined,
      permission: selectedPermission,
    });
  };

  const handleUnshare = (shareId: string) => {
    if (confirm(t("legacy.workflows.share.confirmUnshare"))) {
      unshareWorkflowMutation.mutate({ shareId });
    }
  };

  const getPermissionBadgeVariant = (permission: string) => {
    switch (permission) {
      case "MANAGE":
        return "default";
      case "EDIT":
        return "secondary";
      case "EXECUTE":
        return "outline";
      case "VIEW":
        return "outline";
      default:
        return "outline";
    }
  };

  const getPermissionLabel = (permission: string) => {
    switch (permission) {
      case "MANAGE":
        return t("legacy.workflows.share.permissions.manage");
      case "EDIT":
        return t("legacy.workflows.share.permissions.edit");
      case "EXECUTE":
        return t("legacy.workflows.share.permissions.execute");
      case "VIEW":
        return t("legacy.workflows.share.permissions.view");
      default:
        return permission;
    }
  };

  const distanceLocale = locale === "pt" ? ptBR : locale === "es" ? es : enUS;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("legacy.workflows.share.title")}</DialogTitle>
          <DialogDescription>
            {t("legacy.workflows.share.description", { name: workflowName })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Owner */}
          {ownership && (
            <div className="border-b pb-4">
              <Label className="text-sm font-medium mb-2 block">{t("legacy.workflows.share.owner")}</Label>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-brand-muted" />
                  <span className="text-sm">{ownership.owner.name || ownership.owner.email}</span>
                </div>
                <Badge variant="default">{t("legacy.workflows.share.ownerBadge")}</Badge>
              </div>
            </div>
          )}

          {/* Add new share */}
          <div className="space-y-4">
            <Label className="text-sm font-medium">{t("legacy.workflows.share.addAccess")}</Label>

            <div className="flex gap-2">
              <Button
                type="button"
                variant={shareType === "user" ? "default" : "outline"}
                size="sm"
                onClick={() => setShareType("user")}
              >
                <UserPlus className="h-4 w-4 mr-2" />
                {t("legacy.workflows.share.user")}
              </Button>
              <Button
                type="button"
                variant={shareType === "group" ? "default" : "outline"}
                size="sm"
                onClick={() => setShareType("group")}
              >
                <Users className="h-4 w-4 mr-2" />
                {t("legacy.workflows.share.group")}
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {shareType === "user" ? (
                <div>
                  <Label htmlFor="user">{t("legacy.workflows.share.user")}</Label>
                  <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                    <SelectTrigger id="user">
                      <SelectValue placeholder={t("legacy.workflows.share.selectUser")} />
                    </SelectTrigger>
                    <SelectContent>
                      <p className="px-2 py-1.5 text-sm text-brand-muted">
                        {t("legacy.workflows.share.helperText")}
                      </p>
                      {users.map((user: any) => (
                        <SelectItem key={user.id} value={user.id}>
                          {user.name || user.email}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <div>
                  <Label htmlFor="group">{t("legacy.workflows.share.group")}</Label>
                  <Select value={selectedGroupId} onValueChange={setSelectedGroupId}>
                    <SelectTrigger id="group">
                      <SelectValue placeholder={t("legacy.workflows.share.selectGroup")} />
                    </SelectTrigger>
                    <SelectContent>
                      {groups.map((group: any) => (
                        <SelectItem key={group.id} value={group.id}>
                          {group.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div>
                <Label htmlFor="permission">{t("legacy.workflows.share.permission")}</Label>
                <Select
                  value={selectedPermission}
                  onValueChange={(value) => setSelectedPermission(value as WorkflowSharePermission)}
                >
                  <SelectTrigger id="permission">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="VIEW">{t("legacy.workflows.share.permissions.view")}</SelectItem>
                    <SelectItem value="EXECUTE">{t("legacy.workflows.share.permissions.execute")}</SelectItem>
                    <SelectItem value="EDIT">{t("legacy.workflows.share.permissions.edit")}</SelectItem>
                    <SelectItem value="MANAGE">{t("legacy.workflows.share.permissions.manage")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Button
              onClick={handleShare}
              disabled={shareWorkflowMutation.isPending}
              className="w-full"
            >
              {shareWorkflowMutation.isPending
                ? t("legacy.workflows.share.sharing")
                : t("legacy.workflows.share.share")}
            </Button>
          </div>

          {/* Existing shares */}
          {shares.length > 0 && (
            <div className="space-y-3">
              <Label className="text-sm font-medium">{t("legacy.workflows.share.sharedWith")}</Label>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {shares.map((share: any) => (
                  <div
                    key={share.id}
                    className="flex items-center justify-between p-3 border rounded-lg"
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        {share.user ? (
                          <>
                            <UserPlus className="h-4 w-4 text-brand-muted" />
                            <span className="text-sm font-medium">
                              {share.user.name || share.user.email}
                            </span>
                          </>
                        ) : (
                          <>
                            <Users className="h-4 w-4 text-brand-muted" />
                            <span className="text-sm font-medium">{share.userGroup?.name}</span>
                          </>
                        )}
                        <Badge variant={getPermissionBadgeVariant(share.permission) as any}>
                          {getPermissionLabel(share.permission)}
                        </Badge>
                      </div>
                      <p className="text-xs text-brand-muted mt-1">
                        {t("legacy.workflows.share.sharedBy", {
                          user: share.sharedByUser.name || share.sharedByUser.email,
                          when: formatDistanceToNow(new Date(share.createdAt), {
                            addSuffix: true,
                            locale: distanceLocale,
                          }),
                        })}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleUnshare(share.id)}
                      disabled={unshareWorkflowMutation.isPending}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Permission explanation */}
          <div className="bg-brand-muted/10 p-4 rounded-lg text-sm space-y-2">
            <p className="font-medium">{t("legacy.workflows.share.permissionLevels")}</p>
            <ul className="space-y-1 text-brand-muted">
              <li>{t("legacy.workflows.share.levels.view")}</li>
              <li>{t("legacy.workflows.share.levels.execute")}</li>
              <li>{t("legacy.workflows.share.levels.edit")}</li>
              <li>{t("legacy.workflows.share.levels.manage")}</li>
            </ul>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.actions.close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
