"use client";

import { useState, useEffect } from "react";
import { User, Shield, Globe, Loader2 } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Button, Tabs, TabsList, TabsTrigger, useToast } from "@flowforge/ui";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { trpc } from "@/lib/trpc";
import { useSession } from "next-auth/react";
import { useI18n } from "@/providers/i18n-provider";
import { checkPasswordStrength, PasswordStrength } from "@/lib/password";

type Tab = "profile" | "security" | "preferences";

export default function ProfilePage() {
    const { data: session, update: updateSession } = useSession();
    const [activeTab, setActiveTab] = useState<Tab>("profile");
    const { t } = useI18n();
    const { toast } = useToast();

    // Fetch user data
    const { data: user, isLoading, refetch } = trpc.users.get.useQuery(
        { id: session?.user?.id || "" },
        { enabled: !!session?.user?.id }
    );

    // Update user mutation
    const updateUserMutation = trpc.users.update.useMutation({
        onSuccess: async (data: any) => {
            toast({
                title: t('settings.profile.toasts.successTitle'),
                description: t('settings.profile.toasts.successDescription'),
                variant: "success",
            });
            await updateSession(); // Refresh session to reflect changes if needed
            refetch();
        },
        onError: (error: any) => {
            toast({
                title: t('settings.profile.toasts.errorTitle'),
                description: t('settings.profile.toasts.errorDescription'),
                variant: "error",
            });
        },
    });

    if (isLoading || !user) {
        return (
            <ProtectedRoute>
                <div className="flex items-center justify-center h-full p-8">
                    <Loader2 className="h-8 w-8 animate-spin text-brand-primary" />
                </div>
            </ProtectedRoute>
        );
    }

    return (
        <ProtectedRoute>
            <div className="p-4 space-y-6 max-w-4xl mx-auto">
                {/* Header */}
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight">{t('settings.profile.title')}</h1>
                    <p className="text-sm text-brand-muted">
                        {t('settings.profile.description')}
                    </p>
                </div>

                {/* Tabs */}
                <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as Tab)}>
                    <TabsList variant="line">
                        <TabsTrigger value="profile">
                            <User className="h-4 w-4" />
                            {t('settings.profile.tabs.profile')}
                        </TabsTrigger>
                        <TabsTrigger value="security">
                            <Shield className="h-4 w-4" />
                            {t('settings.profile.tabs.security')}
                        </TabsTrigger>
                        <TabsTrigger value="preferences">
                            <Globe className="h-4 w-4" />
                            {t('settings.profile.tabs.preferences')}
                        </TabsTrigger>
                    </TabsList>
                </Tabs>

                {/* Content */}
                <div className="space-y-6">

                    {/* Profile Tab */}
                    {activeTab === "profile" && (
                        <ProfileTab user={user} updateUser={updateUserMutation.mutate} isUpdating={updateUserMutation.isPending} />
                    )}

                    {/* Security Tab */}
                    {activeTab === "security" && (
                        <SecurityTab user={user} updateUser={updateUserMutation.mutate} isUpdating={updateUserMutation.isPending} toast={toast} />
                    )}

                    {/* Preferences Tab */}
                    {activeTab === "preferences" && (
                        <PreferencesTab user={user} updateUser={updateUserMutation.mutate} isUpdating={updateUserMutation.isPending} />
                    )}
                </div>
            </div>
        </ProtectedRoute>
    );
}

function ProfileTab({ user, updateUser, isUpdating }: { user: any, updateUser: any, isUpdating: boolean }) {
    const [name, setName] = useState(user.name || "");
    const [imageUrl, setImageUrl] = useState(user.image || "");

    const { t } = useI18n();

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional state sync from external data source
        setName(user.name || "");
        setImageUrl(user.image || "");
    }, [user]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        updateUser({
            id: user.id,
            data: { name, image: imageUrl }
        });
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('settings.profile.personalInfo.title')}</CardTitle>
                <CardDescription>{t('settings.profile.personalInfo.description')}</CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="flex items-center gap-6">
                        <div className="relative h-20 w-20 rounded-full bg-brand-muted/10 overflow-hidden border border-brand-border">
                            {imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={imageUrl} alt={user.name} className="h-full w-full object-cover" />
                            ) : (
                                <div className="flex h-full w-full items-center justify-center text-brand-muted">
                                    <User className="h-8 w-8" />
                                </div>
                            )}
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                                {t('settings.profile.personalInfo.imageLabel')}
                            </label>
                            <input
                                type="text"
                                value={imageUrl}
                                onChange={(e) => setImageUrl(e.target.value)}
                                placeholder={t('settings.profile.personalInfo.imagePlaceholder')}
                                className="flex h-9 w-full rounded-md border border-brand-border bg-brand-surface px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-brand-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-primary"
                            />
                            <p className="text-xs text-brand-muted">
                                {t('settings.profile.personalInfo.imageHelp')}
                            </p>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">{t('settings.profile.personalInfo.nameLabel')}</label>
                        <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="flex h-9 w-full rounded-md border border-brand-border bg-brand-surface px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-brand-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-primary"
                        />
                    </div>

                    <div className="space-y-2">
                        <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">{t('settings.profile.personalInfo.emailLabel')}</label>
                        <input
                            type="email"
                            value={user.email}
                            disabled
                            className="flex h-9 w-full rounded-md border border-brand-border bg-brand-surface-muted px-3 py-1 text-sm shadow-sm opacity-50 cursor-not-allowed"
                        />
                        <p className="text-xs text-brand-muted">
                            {t('settings.profile.personalInfo.emailHelp')}
                        </p>
                    </div>

                    <div className="pt-4 flex justify-end">
                        <Button type="submit" disabled={isUpdating}>
                            {isUpdating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {t('settings.profile.personalInfo.save')}
                        </Button>
                    </div>
                </form>
            </CardContent>
        </Card>
    );
}

function SecurityTab({ user, updateUser, isUpdating, toast }: { user: any, updateUser: any, isUpdating: boolean, toast: any }) {
    const { t } = useI18n();
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [passwordStrength, setPasswordStrength] = useState<PasswordStrength>({ score: 0, feedback: [], isStrong: false });

    const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value;
        setPassword(val);
        setPasswordStrength(checkPasswordStrength(val));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (password !== confirmPassword) {
            toast({
                title: t('settings.profile.toasts.errorTitle'),
                description: t('settings.profile.toasts.passwordMismatch'),
                variant: "destructive",
            });
            return;
        }
        if (password.length < 8) {
            // Removed simple check in favor of strength check (though kept as simple guard if needed)
        }

        if (!passwordStrength.isStrong) {
            toast({
                title: t('settings.profile.toasts.errorTitle'),
                description: passwordStrength.feedback.join(", ") || t('settings.profile.toasts.passwordLength'),
                variant: "destructive",
            });
            return;
        }

        updateUser({
            id: user.id,
            data: { password }
        });
        setPassword("");
        setConfirmPassword("");
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('settings.profile.security.title')}</CardTitle>
                <CardDescription>{t('settings.profile.security.description')}</CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-2">
                        <label className="text-sm font-medium leading-none">{t('settings.profile.security.passwordLabel')}</label>
                        <input
                            type="password"
                            value={password}
                            onChange={handlePasswordChange}
                            className="flex h-9 w-full rounded-md border border-brand-border bg-brand-surface px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-brand-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-primary"
                        />
                        {password && (
                            <div className="space-y-1 mt-1">
                                <div className="flex gap-1 h-1">
                                    {[0, 1, 2, 3].map((i) => (
                                        <div
                                            key={i}
                                            className={`flex-1 rounded ${i < passwordStrength.score
                                                ? (passwordStrength.score >= 3 ? "bg-green-500" : passwordStrength.score >= 2 ? "bg-yellow-500" : "bg-red-500")
                                                : "bg-gray-200 dark:bg-gray-700"}`}
                                        />
                                    ))}
                                </div>
                                {passwordStrength.feedback.length > 0 && (
                                    <p className="text-xs text-brand-muted">
                                        {passwordStrength.feedback.join(", ")}
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                    <div className="space-y-2">
                        <label className="text-sm font-medium leading-none">{t('settings.profile.security.confirmPasswordLabel')}</label>
                        <input
                            type="password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            className="flex h-9 w-full rounded-md border border-brand-border bg-brand-surface px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-brand-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-primary"
                        />
                    </div>

                    <div className="pt-4 flex justify-end">
                        <Button type="submit" disabled={isUpdating || !password || !passwordStrength.isStrong}>
                            {isUpdating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {t('settings.profile.security.save')}
                        </Button>
                    </div>
                </form>
            </CardContent>
        </Card>
    );
}

function PreferencesTab({ user, updateUser, isUpdating }: { user: any, updateUser: any, isUpdating: boolean }) {
    const { t, setLocale } = useI18n();
    const [language, setLanguage] = useState(user.language || "pt-BR");

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        const mappedLocale = language.startsWith('pt')
          ? 'pt'
          : language.startsWith('es')
            ? 'es'
            : 'en';
        setLocale(mappedLocale);

        updateUser({
            id: user.id,
            data: { language }
        });
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('settings.profile.preferences.title')}</CardTitle>
                <CardDescription>{t('settings.profile.preferences.description')}</CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-2">
                        <label className="text-sm font-medium leading-none">{t('settings.profile.preferences.languageLabel')}</label>
                        <select
                            value={language}
                            onChange={(e) => setLanguage(e.target.value)}
                            className="flex h-9 w-full items-center justify-between rounded-[3px] border border-brand-border bg-brand-surface text-brand-foreground px-3 py-2 text-sm shadow-sm ring-offset-brand-surface placeholder:text-brand-muted focus:outline-none focus:ring-1 focus:ring-brand-primary disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <option value="en">{t('legacy.settings.profile.preferences.languages.en')}</option>
                            <option value="pt-BR">{t('legacy.settings.profile.preferences.languages.pt')}</option>
                            <option value="es">{t('legacy.settings.profile.preferences.languages.es')}</option>
                            {/* Add more supported languages here */}
                        </select>
                        <p className="text-xs text-brand-muted">
                            {t('settings.profile.preferences.languageHelp')}
                        </p>
                    </div>

                    <div className="pt-4 flex justify-end">
                        <Button type="submit" disabled={isUpdating}>
                            {isUpdating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {t('settings.profile.preferences.save')}
                        </Button>
                    </div>
                </form>
            </CardContent>
        </Card>
    );
}
