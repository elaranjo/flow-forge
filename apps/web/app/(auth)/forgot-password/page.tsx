"use client"

import { useState } from "react"
import Link from "next/link"
import { Button, Input, Label, Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@flowforge/ui"
import { AlertCircle, CheckCircle2, ArrowLeft } from "lucide-react"
import { useI18n } from "@/providers/i18n-provider";
import { getApiBaseUrl } from "@/lib/env";

export default function ForgotPasswordPage() {
    const { t } = useI18n();
    const [email, setEmail] = useState("")
    const [isSubmitted, setIsSubmitted] = useState(false)
    const [error, setError] = useState("")
    const [isLoading, setIsLoading] = useState(false)

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        setError("")
        setIsLoading(true)

        try {
            const res = await fetch(`${getApiBaseUrl()}/auth/forgot-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email }),
            })

            if (!res.ok) {
                const data = await res.json()
                throw new Error(data.message || t("legacy.auth.forgot.errors.requestFailed"))
            }

            setIsSubmitted(true)
        } catch (err: any) {
            setError(err.message || t("legacy.auth.common.genericError"))
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 p-4">
            <Card className="w-full max-w-md">
                <CardHeader className="space-y-1">
                    <CardTitle className="text-2xl font-bold text-center">
                        {t("legacy.auth.forgot.title")}
                    </CardTitle>
                    <CardDescription className="text-center">
                        {!isSubmitted
                            ? t("legacy.auth.forgot.description")
                            : t("legacy.auth.forgot.checkDescription")
                        }
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {!isSubmitted ? (
                        <form onSubmit={handleSubmit} className="space-y-4">
                            {error && (
                                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3 flex items-start gap-2">
                                    <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
                                    <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
                                </div>
                            )}

                            <div className="space-y-2">
                                <Label htmlFor="email">{t("fields.email")}</Label>
                                <Input
                                    id="email"
                                    type="email"
                                    placeholder={t("legacy.auth.common.emailPlaceholder")}
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    required
                                    disabled={isLoading}
                                />
                            </div>

                            <Button
                                type="submit"
                                className="w-full"
                                disabled={isLoading}
                            >
                                {isLoading
                                    ? t("legacy.auth.forgot.sending")
                                    : t("legacy.auth.forgot.sendLink")}
                            </Button>
                        </form>
                    ) : (
                        <div className="space-y-6">
                            <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-4 flex flex-col items-center gap-2 text-center">
                                <CheckCircle2 className="h-10 w-10 text-green-600 dark:text-green-400" />
                                <h3 className="font-semibold text-green-900 dark:text-green-100">
                                    {t("legacy.auth.forgot.checkEmailTitle")}
                                </h3>
                                <p className="text-sm text-green-700 dark:text-green-300">
                                    {t("legacy.auth.forgot.checkEmailMessage", { email })}
                                </p>
                            </div>

                            <Button
                                variant="outline"
                                className="w-full"
                                onClick={() => setIsSubmitted(false)}
                            >
                                {t("legacy.auth.forgot.tryAnother")}
                            </Button>
                        </div>
                    )}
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
