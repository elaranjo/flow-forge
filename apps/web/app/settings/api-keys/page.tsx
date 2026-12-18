"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Key, Plus, Copy, Eye, EyeOff, Trash2, AlertCircle, Filter, X } from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  useToast,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  Input,
  Label,
  Textarea,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Badge,
} from "@flowforge/ui";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { trpc } from "@/lib/trpc";
import { useI18n } from "@/providers/i18n-provider";
import { formatDistanceToNow } from "date-fns";

type ApiKeyScope = "READ" | "WRITE" | "EXECUTE" | "ADMIN";

interface ApiKeyFilters {
  isActive?: boolean;
  scope?: ApiKeyScope;
  search?: string;
}

interface CreateApiKeyForm {
  name: string;
  description: string;
  scopes: ApiKeyScope[];
  expiresAt?: Date;
}

export default function ApiKeysPage() {
  return (
    <ProtectedRoute>
      <ApiKeysContent />
    </ProtectedRoute>
  );
}

function ApiKeysContent() {
  const { t } = useI18n();
  const { toast } = useToast();
  const utils = trpc.useUtils();
  const searchParams = useSearchParams();

  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [newApiKey, setNewApiKey] = useState<string | null>(null);
  const [showNewKey, setShowNewKey] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<ApiKeyFilters>({});

  // Suporte a query param action=create
  useEffect(() => {
    const action = searchParams.get("action");
    if (action === "create") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional state sync from external data source
      setIsCreateDialogOpen(true);
    }
  }, [searchParams]);

  const { data: apiKeys = [], isLoading } = trpc.apiKey.listMyApiKeys.useQuery(filters);

  const createApiKeyMutation = trpc.apiKey.createApiKey.useMutation({
    onSuccess: (data) => {
      setNewApiKey(data.plainKey);
      setShowNewKey(true);
      utils.apiKey.listMyApiKeys.invalidate();
      toast({
        title: t("settings.apiKeys.toasts.create.successTitle"),
        description: t("settings.apiKeys.toasts.create.successDescription"),
        variant: "default",
      });
    },
    onError: (error) => {
      toast({
        title: t("settings.apiKeys.toasts.create.errorTitle"),
        description: error.message,
        variant: "error",
      });
    },
  });

  const revokeApiKeyMutation = trpc.apiKey.revokeApiKey.useMutation({
    onSuccess: () => {
      utils.apiKey.listMyApiKeys.invalidate();
      toast({
        title: t("settings.apiKeys.toasts.revoke.successTitle"),
        description: t("settings.apiKeys.toasts.revoke.successDescription"),
        variant: "default",
      });
    },
    onError: (error) => {
      toast({
        title: t("settings.apiKeys.toasts.revoke.errorTitle"),
        description: error.message,
        variant: "error",
      });
    },
  });

  const deleteApiKeyMutation = trpc.apiKey.deleteApiKey.useMutation({
    onSuccess: () => {
      utils.apiKey.listMyApiKeys.invalidate();
      toast({
        title: t("settings.apiKeys.toasts.delete.successTitle"),
        description: t("settings.apiKeys.toasts.delete.successDescription"),
        variant: "default",
      });
    },
    onError: (error) => {
      toast({
        title: t("settings.apiKeys.toasts.delete.errorTitle"),
        description: error.message,
        variant: "error",
      });
    },
  });

  const handleCreateApiKey = (form: CreateApiKeyForm) => {
    createApiKeyMutation.mutate({
      name: form.name,
      description: form.description,
      scopes: form.scopes,
      expiresAt: form.expiresAt,
    });
  };

  const handleCopyKey = (key: string) => {
    navigator.clipboard.writeText(key);
    toast({
      title: t("settings.apiKeys.toasts.copy.title"),
      description: t("settings.apiKeys.toasts.copy.description"),
      variant: "default",
    });
  };

  const handleRevokeKey = (apiKeyId: string) => {
    if (confirm(t("settings.apiKeys.confirm.revoke"))) {
      revokeApiKeyMutation.mutate({ apiKeyId });
    }
  };

  const handleDeleteKey = (apiKeyId: string) => {
    if (confirm(t("settings.apiKeys.confirm.delete"))) {
      deleteApiKeyMutation.mutate({ apiKeyId });
    }
  };

  const statusFilterOptions = [
    { value: "all", label: t("settings.apiKeys.filters.statusOptions.all") },
    { value: "active", label: t("settings.apiKeys.filters.statusOptions.active") },
    { value: "inactive", label: t("settings.apiKeys.filters.statusOptions.inactive") },
  ];

  const scopeFilterOptions = [
    { value: "all", label: t("settings.apiKeys.filters.scopeOptions.all") },
    { value: "READ", label: t("settings.apiKeys.filters.scopeOptions.READ") },
    { value: "WRITE", label: t("settings.apiKeys.filters.scopeOptions.WRITE") },
    { value: "EXECUTE", label: t("settings.apiKeys.filters.scopeOptions.EXECUTE") },
    { value: "ADMIN", label: t("settings.apiKeys.filters.scopeOptions.ADMIN") },
  ];

  const handleClearFilters = () => {
    setFilters({});
  };

  const hasActiveFilters = Object.keys(filters).length > 0;

  return (
    <div className="p-4 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("settings.apiKeys.title")}</h1>
          <p className="text-sm text-brand-muted">{t("settings.apiKeys.description")}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setShowFilters(!showFilters)}>
            <Filter className="h-4 w-4 mr-2" />
            {t("settings.apiKeys.buttons.filters")}
            {hasActiveFilters && (
              <Badge variant="default" className="ml-2">
                {Object.keys(filters).length}
              </Badge>
            )}
          </Button>
          <Button onClick={() => setIsCreateDialogOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            {t("settings.apiKeys.buttons.new")}
          </Button>
        </div>
      </div>

      {showFilters && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t("settings.apiKeys.filters.title")}</CardTitle>
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={handleClearFilters}>
                  <X className="h-4 w-4 mr-2" />
                  {t("settings.apiKeys.buttons.clearFilters")}
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <Label htmlFor="filter-search">{t("settings.apiKeys.filters.searchLabel")}</Label>
                <Input
                  id="filter-search"
                  placeholder={t("settings.apiKeys.filters.searchPlaceholder")}
                  value={filters.search || ""}
                  onChange={(e) =>
                    setFilters({ ...filters, search: e.target.value || undefined })
                  }
                />
              </div>

              <div>
                <Label htmlFor="filter-status">{t("settings.apiKeys.filters.statusLabel")}</Label>
                <Select
                  value={
                    filters.isActive === undefined
                      ? "all"
                      : filters.isActive
                      ? "active"
                      : "inactive"
                  }
                  onValueChange={(value) =>
                    setFilters({
                      ...filters,
                      isActive:
                        value === "all"
                          ? undefined
                          : value === "active"
                          ? true
                          : false,
                    })
                  }
                >
                  <SelectTrigger id="filter-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {statusFilterOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="filter-scope">{t("settings.apiKeys.filters.scopeLabel")}</Label>
                <Select
                  value={filters.scope || "all"}
                  onValueChange={(value) =>
                    setFilters({
                      ...filters,
                      scope: value === "all" ? undefined : (value as ApiKeyScope),
                    })
                  }
                >
                  <SelectTrigger id="filter-scope">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {scopeFilterOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-brand-muted">{t("settings.apiKeys.list.loading")}</p>
          </CardContent>
        </Card>
      ) : apiKeys.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center">
            <Key className="h-12 w-12 mx-auto mb-4 text-brand-muted" />
            <p className="text-brand-muted mb-4">{t("settings.apiKeys.list.emptyTitle")}</p>
            <Button onClick={() => setIsCreateDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              {t("settings.apiKeys.buttons.createFirst")}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {apiKeys.map((apiKey: any) => (
            <Card key={apiKey.id}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <CardTitle className="flex items-center gap-2">
                      {apiKey.name}
                      {!apiKey.isActive && (
                        <Badge variant="destructive">
                          {t("settings.apiKeys.buttons.revokedBadge")}
                        </Badge>
                      )}
                    </CardTitle>
                    {apiKey.description && <CardDescription>{apiKey.description}</CardDescription>}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRevokeKey(apiKey.id)}
                      disabled={!apiKey.isActive}
                    >
                      <AlertCircle className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteKey(apiKey.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label className="text-xs text-brand-muted">{t("settings.apiKeys.list.keyPrefix")}</Label>
                  <div className="flex items-center gap-2 mt-1">
                    <code className="text-sm bg-brand-muted/10 px-2 py-1 rounded">
                      {apiKey.keyPrefix}...
                    </code>
                  </div>
                </div>

                <div>
                  <Label className="text-xs text-brand-muted">{t("settings.apiKeys.list.scopes")}</Label>
                  <div className="flex flex-wrap gap-2 mt-1">
                    {apiKey.scopes.map((scope: string) => (
                      <Badge key={scope} variant={getScopeBadgeVariant(scope) as any}>
                        {scope}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <Label className="text-xs text-brand-muted">{t("settings.apiKeys.list.created")}</Label>
                    <p>{formatDistanceToNow(new Date(apiKey.createdAt), { addSuffix: true })}</p>
                  </div>
                  {apiKey.lastUsedAt && (
                    <div>
                      <Label className="text-xs text-brand-muted">
                        {t("settings.apiKeys.list.lastUsed")}
                      </Label>
                      <p>{formatDistanceToNow(new Date(apiKey.lastUsedAt), { addSuffix: true })}</p>
                    </div>
                  )}
                  {apiKey.expiresAt && (
                    <div>
                      <Label className="text-xs text-brand-muted">{t("settings.apiKeys.list.expires")}</Label>
                      <p>{formatDistanceToNow(new Date(apiKey.expiresAt), { addSuffix: true })}</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <CreateApiKeyDialog
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
        onSubmit={handleCreateApiKey}
        isLoading={createApiKeyMutation.isPending}
      />

      <NewApiKeyDialog
        open={showNewKey}
        onOpenChange={setShowNewKey}
        apiKey={newApiKey || ""}
        onCopy={() => handleCopyKey(newApiKey || "")}
      />
    </div>
  );
}

function getScopeBadgeVariant(scope: string) {
  switch (scope) {
    case "ADMIN":
      return "destructive";
    case "WRITE":
      return "default";
    case "EXECUTE":
      return "secondary";
    case "READ":
      return "outline";
    default:
      return "outline";
  }
}

function CreateApiKeyDialog({
  open,
  onOpenChange,
  onSubmit,
  isLoading,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (form: CreateApiKeyForm) => void;
  isLoading: boolean;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState<CreateApiKeyForm>({
    name: "",
    description: "",
    scopes: ["READ"],
  });

  const handleSubmit = () => {
    if (!form.name || form.scopes.length === 0) {
      return;
    }
    onSubmit(form);
    onOpenChange(false);
    setForm({ name: "", description: "", scopes: ["READ"] });
  };

  const toggleScope = (scope: ApiKeyScope) => {
    setForm((prev) => ({
      ...prev,
      scopes: prev.scopes.includes(scope)
        ? prev.scopes.filter((s) => s !== scope)
        : [...prev.scopes, scope],
    }));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("settings.apiKeys.dialog.create.title")}</DialogTitle>
          <DialogDescription>
            {t("settings.apiKeys.dialog.create.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label htmlFor="name">{t("settings.apiKeys.dialog.create.nameLabel")}</Label>
            <Input
              id="name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={t("settings.apiKeys.dialog.create.namePlaceholder")}
            />
          </div>

          <div>
            <Label htmlFor="description">{t("settings.apiKeys.dialog.create.descriptionLabel")}</Label>
            <Textarea
              id="description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder={t("settings.apiKeys.dialog.create.descriptionPlaceholder")}
              rows={3}
            />
          </div>

          <div>
            <Label>{t("settings.apiKeys.dialog.create.scopesLabel")}</Label>
            <div className="flex flex-wrap gap-2 mt-2">
              {(["READ", "WRITE", "EXECUTE", "ADMIN"] as ApiKeyScope[]).map((scope) => (
                <Button
                  key={scope}
                  type="button"
                  variant={form.scopes.includes(scope) ? "default" : "outline"}
                  size="sm"
                  onClick={() => toggleScope(scope)}
                >
                  {scope}
                </Button>
              ))}
            </div>
            <p className="text-xs text-brand-muted mt-2">
              {t("settings.apiKeys.dialog.create.scopesHelper")}
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("settings.apiKeys.dialog.create.cancel")}
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={isLoading || !form.name || form.scopes.length === 0}
          >
            {isLoading
              ? t("settings.apiKeys.dialog.create.creating")
              : t("settings.apiKeys.dialog.create.create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NewApiKeyDialog({
  open,
  onOpenChange,
  apiKey,
  onCopy,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  apiKey: string;
  onCopy: () => void;
}) {
  const { t } = useI18n();
  const [showKey, setShowKey] = useState(false);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("settings.apiKeys.dialog.newKey.title")}</DialogTitle>
          <DialogDescription>
            {t("settings.apiKeys.dialog.newKey.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label>{t("settings.apiKeys.dialog.newKey.label")}</Label>
            <div className="flex items-center gap-2 mt-2">
              <Input
                value={apiKey}
                readOnly
                type={showKey ? "text" : "password"}
                className="font-mono text-sm"
              />
              <Button variant="ghost" size="sm" onClick={() => setShowKey(!showKey)}>
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
              <Button variant="outline" size="sm" onClick={onCopy}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="bg-yellow-50 dark:bg-yellow-900/20 p-4 rounded-lg">
            <p className="text-sm text-yellow-800 dark:text-yellow-200">
              <strong>{t("settings.apiKeys.dialog.newKey.warningTitle")}</strong> {t(
                "settings.apiKeys.dialog.newKey.warningBody"
              )}
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>{t("settings.apiKeys.dialog.newKey.close")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
