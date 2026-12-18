"use client"

import { useState, useEffect, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { Button, Input, Label, Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@flowforge/ui"
import { AlertCircle, CheckCircle2, ArrowLeft, Eye, EyeOff } from "lucide-react"
import { useI18n } from "@/providers/i18n-provider";
import { getApiBaseUrl } from "@/lib/env";

function ResetPasswordForm() {
    const { t } = useI18n();
    const router = useRouter()
    const searchParams = useSearchParams()
    const token = searchParams.get("token")

    const [newPassword, setNewPassword] = useState("")
    const [confirmPassword, setConfirmPassword] = useState("")
    const [showPassword, setShowPassword] = useState(false)
    const [isSubmitted, setIsSubmitted] = useState(false)
    const [error, setError] = useState("")
    const [isLoading, setIsLoading] = useState(false)
    const [passwordStrength, setPasswordStrength] = useState<{ score: number, feedback: string[] }>({ score: 0, feedback: [] })

    useEffect(() => {
        if (!token) {
            setError(t("legacy.auth.reset.errors.invalidToken"))
        }
    }, [token, t])

    function validatePasswordStrength(pwd: string) {
        const feedback: string[] = []
        let score = 0

        if (pwd.length >= 12) score += 1
        if (pwd.length >= 16) score += 1
        if (/[a-z]/.test(pwd)) score += 0.5
        if (/[A-Z]/.test(pwd)) score += 0.5
        if (/\d/.test(pwd)) score += 0.5
        if (/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pwd)) score += 0.5

        if (pwd.length < 12) feedback.push(t("legacy.auth.reset.feedback.minLength"))
        if (!/[a-z]/.test(pwd)) feedback.push(t("legacy.auth.reset.feedback.lowercase"))
        if (!/[A-Z]/.test(pwd)) feedback.push(t("legacy.auth.reset.feedback.uppercase"))
        if (!/\d/.test(pwd)) feedback.push(t("legacy.auth.reset.feedback.numbers"))
        if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pwd)) {
            feedback.push(t("legacy.auth.reset.feedback.special"))
        }

        setPasswordStrength({ score: Math.min(4, Math.floor(score)), feedback })
    }

    const getStrengthColor = () => {
        if (passwordStrength.score >= 3) return "bg-green-500"
        if (passwordStrength.score >= 2) return "bg-yellow-500"
        return "bg-red-500"
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        setError("")
        setIsLoading(true)

        if (newPassword !== confirmPassword) {
            setError(t("legacy.auth.register.errors.passwordMismatch"))
            setIsLoading(false)
            return
        }

        if (passwordStrength.score < 3) {
            setError(t("legacy.auth.register.errors.weakPassword") + passwordStrength.feedback.join(", "))
            setIsLoading(false)
            return
        }

        try {
            const res = await fetch(`${getApiBaseUrl()}/auth/reset-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token, newPassword }),
            })

            if (!res.ok) {
                const data = await res.json()
                throw new Error(data.message || t("legacy.auth.reset.errors.failed"))
            }

            setIsSubmitted(true)
        } catch (err: any) {
            setError(err.message || t("legacy.auth.common.genericError"))
        } finally {
            setIsLoading(false)
        }
    }

    if (isSubmitted) {
        return (
            <div className="space-y-6">
                <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-4 flex flex-col items-center gap-2 text-center">
                    <CheckCircle2 className="h-10 w-10 text-green-600 dark:text-green-400" />
                    <h3 className="font-semibold text-green-900 dark:text-green-100">
                        {t("legacy.auth.reset.successTitle")}
                    </h3>
                    <p className="text-sm text-green-700 dark:text-green-300">
                        {t("legacy.auth.reset.successDescription")}
                    </p>
                </div>
                <Button className="w-full" onClick={() => router.push("/login")}>
                    {t("legacy.auth.reset.goToLogin")}
                </Button>
            </div>
        )
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3 flex items-start gap-2">
                    <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
                </div>
            )}

            <div className="space-y-2">
                <Label htmlFor="new-password">{t("legacy.auth.reset.newPassword")}</Label>
                <div className="relative">
                    <Input
                        id="new-password"
                        type={showPassword ? "text" : "password"}
                        placeholder="••••••••"
                        value={newPassword}
                        onChange={(e) => {
                            setNewPassword(e.target.value)
                            validatePasswordStrength(e.target.value)
                        }}
                        required
                        disabled={isLoading || !token}
                    />
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                        onClick={() => setShowPassword(!showPassword)}
                        disabled={isLoading || !token}
                    >
                        {showPassword ? (
                            <EyeOff className="h-4 w-4 text-gray-500" />
                        ) : (
                            <Eye className="h-4 w-4 text-gray-500" />
                        )}
                        <span className="sr-only">
                            {showPassword ? t("legacy.auth.reset.hidePassword") : t("legacy.auth.reset.showPassword")}
                        </span>
                    </Button>
                </div>
                {newPassword && (
                    <div className="space-y-1">
                        <div className="flex gap-1">
                            {[0, 1, 2, 3].map((i) => (
                                <div
                                    key={i}
                                    className={`h-1 flex-1 rounded ${i < passwordStrength.score ? getStrengthColor() : "bg-gray-200 dark:bg-gray-700"}`}
                                />
                            ))}
                        </div>
                        {passwordStrength.feedback.length > 0 && (
                            <p className="text-xs text-gray-600 dark:text-gray-400">
                                {passwordStrength.feedback.join(", ")}
                            </p>
                        )}
                    </div>
                )}
            </div>

            <div className="space-y-2">
                <Label htmlFor="confirm-password">{t("legacy.auth.common.confirmPassword")}</Label>
                <Input
                    id="confirm-password"
                    type="password"
                    placeholder="••••••••"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    disabled={isLoading || !token}
                />
            </div>

            <Button
                type="submit"
                className="w-full"
                disabled={isLoading || !token}
            >
                {isLoading ? t("legacy.auth.reset.resetting") : t("legacy.auth.reset.reset")}
            </Button>
        </form>
    )
}

export default function ResetPasswordPage() {
    const { t } = useI18n();

    return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 p-4">
            <Card className="w-full max-w-md">
                <CardHeader className="space-y-1">
                    <CardTitle className="text-2xl font-bold text-center">
                        {t("legacy.auth.reset.title")}
                    </CardTitle>
                    <CardDescription className="text-center">
                        {t("legacy.auth.reset.description")}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Suspense fallback={<div className="text-center p-4">{t("common.loading")}</div>}>
                        <ResetPasswordForm />
                    </Suspense>
                </CardContent>
                <CardFooter className="flex flex-col gap-4">
                    <Link
                        href="/login"
                        className="flex items-center text-sm text-gray-600 dark:text-gray-400 hover:text-primary transition-colors"
                    >
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        {t("legacy.auth.common.backToLogin")}
                    </Link>
                    <Link href="/support" className="text-center text-sm underline underline-offset-4 hover:text-primary">
                        {t("legacy.support.contactLink")}
                    </Link>
                </CardFooter>
            </Card>
        </div>
    )
}
