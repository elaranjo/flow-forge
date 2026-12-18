"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Button, Input, Label, Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@flowforge/ui"
import { AlertCircle, CheckCircle2 } from "lucide-react"
import { checkPasswordStrength, PasswordStrength } from "@/lib/password"
import { useI18n } from "@/providers/i18n-provider";
import { getApiBaseUrl } from "@/lib/env";
import { getRegistrationNextStep } from "@/lib/auth-journey";

export default function RegisterPage() {
  const { t } = useI18n();
  const router = useRouter()

  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [error, setError] = useState("")
  const [success, setSuccess] = useState(false)
  const [deliveryFailed, setDeliveryFailed] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [passwordStrength, setPasswordStrength] = useState<PasswordStrength>({ score: 0, feedback: [], isStrong: false })

  function validatePasswordStrength(pwd: string) {
    const strength = checkPasswordStrength(pwd)
    setPasswordStrength(strength)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setSuccess(false)

    if (password !== confirmPassword) {
      setError(t("legacy.auth.register.errors.passwordMismatch"))
      return
    }

    if (!passwordStrength.isStrong) {
      setError(t("legacy.auth.register.errors.weakPassword") + passwordStrength.feedback.join(", "))
      return
    }

    setIsLoading(true)

    try {
      const apiUrl = getApiBaseUrl()
      const res = await fetch(apiUrl + '/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.message || t("legacy.auth.register.errors.failed"))
      } else {
        const nextStep = getRegistrationNextStep(data.emailDelivery);
        setSuccess(true)
        setDeliveryFailed(nextStep.deliveryFailed)
        window.sessionStorage.setItem('flowforge:pending-verification-email', email.trim().toLowerCase())
        setTimeout(() => {
          router.push(nextStep.href)
        }, 2000)
      }
    } catch (error) {
      setError(t("legacy.auth.common.genericError"))
    } finally {
      setIsLoading(false)
    }
  }

  const getStrengthColor = () => {
    if (passwordStrength.score >= 3) return "bg-green-500"
    if (passwordStrength.score >= 2) return "bg-yellow-500"
    return "bg-red-500"
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl font-bold text-center">
            {t("legacy.auth.register.title")}
          </CardTitle>
          <CardDescription className="text-center">
            {t("legacy.auth.register.description")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3 flex items-start gap-2">
                <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
              </div>
            )}

            {success && (
              <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-3 flex items-start gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-green-600 dark:text-green-400">
                  {t(deliveryFailed ? "legacy.auth.register.deliveryFailed" : "legacy.auth.register.success")}
                </p>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="name">{t("legacy.auth.register.fullName")}</Label>
              <Input
                id="name"
                type="text"
                placeholder={t("legacy.auth.register.namePlaceholder")}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                disabled={isLoading || success}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">{t("fields.email")}</Label>
              <Input
                id="email"
                type="email"
                placeholder={t("legacy.auth.common.emailPlaceholder")}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={isLoading || success}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">{t("legacy.auth.common.password")}</Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  validatePasswordStrength(e.target.value)
                }}
                required
                disabled={isLoading || success}
              />
              {password && (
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
              <Label htmlFor="confirmPassword">{t("legacy.auth.common.confirmPassword")}</Label>
              <Input
                id="confirmPassword"
                type="password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                disabled={isLoading || success}
              />
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={isLoading || success}
            >
              {isLoading
                ? t("legacy.auth.register.creating")
                : t("legacy.auth.register.createAccount")}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="flex flex-col space-y-4">
          <div className="text-sm text-center text-gray-600 dark:text-gray-400">
            {t("legacy.auth.register.haveAccount")}{" "}
            <Link
              href="/login"
              className="text-blue-600 hover:text-blue-700 dark:text-blue-400 font-medium"
            >
              {t("login.signIn")}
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
