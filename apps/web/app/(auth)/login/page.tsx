"use client"

export const dynamic = 'force-dynamic';

import { useState } from "react"
import { signIn } from "next-auth/react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { Button, Input, Label, Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@flowforge/ui"
import { AlertCircle } from "lucide-react"
import { useI18n } from "@/providers/i18n-provider";
import { getLoginFailureKind } from "@/lib/auth-journey";

export default function LoginPage() {
  const { t } = useI18n();
  const router = useRouter()
  const searchParams = useSearchParams()
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard"

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [requiresVerification, setRequiresVerification] = useState(false)
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setRequiresVerification(false)
    setRemainingAttempts(null)
    setIsLoading(true)

    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      })

      if (result?.error) {
        const failureKind = getLoginFailureKind(result.code, result.error);
        const messageKeys = {
          'service-unavailable': 'legacy.auth.login.errors.serviceUnavailable',
          'email-not-verified': 'legacy.auth.login.errors.emailNotVerified',
          'invalid-credentials': 'legacy.auth.login.errors.invalidCredentials',
          'authentication-failed': 'legacy.auth.login.errors.authenticationFailed',
        } as const;
        setError(t(messageKeys[failureKind]));
        setRequiresVerification(failureKind === 'email-not-verified');
      } else if (result?.ok) {
        router.push(callbackUrl)
        router.refresh()
      }
    } catch {
      setError(t("legacy.auth.login.errors.authenticationFailed"))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl font-bold text-center">
            {t("legacy.auth.login.title")}
          </CardTitle>
          <CardDescription className="text-center">
            {t("legacy.auth.login.description")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div role="alert" className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3 flex items-start gap-2">
                <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
                  {requiresVerification && (
                    <Link href="/verify-email" className="mt-1 block text-sm underline">{t("legacy.auth.verify.resend")}</Link>
                  )}
                  {remainingAttempts !== null && remainingAttempts > 0 && (
                    <p className="text-xs text-red-500 dark:text-red-400 mt-1">
                      {remainingAttempts === 1
                        ? t("legacy.auth.login.remainingAttemptSingle", { count: remainingAttempts })
                        : t("legacy.auth.login.remainingAttemptPlural", { count: remainingAttempts })}
                    </p>
                  )}
                </div>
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

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">{t("legacy.auth.common.password")}</Label>
                <Link
                  href="/forgot-password"
                  className="text-sm text-blue-600 hover:text-blue-700 dark:text-blue-400"
                >
                  {t("legacy.auth.login.forgotPassword")}
                </Link>
              </div>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={isLoading}
              />
            </div>

            <p className="px-8 text-center text-sm text-muted-foreground">
              {t("legacy.auth.login.termsPrefix")}{" "}
              <Link
                href="/terms"
                className="underline underline-offset-4 hover:text-primary"
              >
                {t("legacy.auth.login.termsOfService")}
              </Link>{" "}
              {t("legacy.auth.login.and")}{" "}
              <Link
                href="/privacy"
                className="underline underline-offset-4 hover:text-primary"
              >
                {t("legacy.auth.login.privacyPolicy")}
              </Link>
              .
            </p>

            <Button
              type="submit"
              className="w-full"
              disabled={isLoading}
            >
              {isLoading ? t("legacy.auth.login.signingIn") : t("login.signIn")}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="flex flex-col space-y-4">
          <div className="text-sm text-center text-gray-600 dark:text-gray-400">
            <Link
              href="/register"
              className="underline underline-offset-4 hover:text-primary"
            >
              {t("legacy.auth.login.noAccount")}
            </Link>
          </div>
          <Link href="/support" className="text-center text-sm underline underline-offset-4 hover:text-primary">
            {t("legacy.support.contactLink")}
          </Link>
        </CardFooter>
      </Card>
    </div>
  )
}
