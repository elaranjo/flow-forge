"use client"

import { Suspense, useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { AlertCircle, CheckCircle2, Mail } from "lucide-react"
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } from "@flowforge/ui"
import { getApiBaseUrl } from "@/lib/env"
import { useI18n } from "@/providers/i18n-provider"
import { getResendFeedback, getVerificationPageState } from "@/lib/auth-journey"

type VerificationState = "pending" | "verifying" | "verified" | "invalid" | "error"

function VerifyEmailContent() {
  const { t } = useI18n()
  const params = useSearchParams()
  const token = params.get("token")
  const deliveryFailed = params.get("delivery") === "failed"
  const attemptedToken = useRef<string | null>(null)
  const [state, setState] = useState<VerificationState>(token ? "verifying" : "pending")
  const [email, setEmail] = useState("")
  const [destination, setDestination] = useState("")
  const [resending, setResending] = useState(false)
  const [resendMessage, setResendMessage] = useState("")

  useEffect(() => {
    const pendingEmail = window.sessionStorage.getItem('flowforge:pending-verification-email')
    if (!pendingEmail) return
    setEmail(pendingEmail)
    const [local, domain] = pendingEmail.split('@')
    if (local && domain) setDestination(`${local[0]}***@${domain}`)
  }, [])

  useEffect(() => {
    if (!token || attemptedToken.current === token) return
    attemptedToken.current = token

    async function verify() {
      try {
        const response = await fetch(`${getApiBaseUrl()}/auth/verify-email`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        })
        setState(getVerificationPageState({ ok: response.ok, status: response.status }))
      } catch {
        setState("error")
      } finally {
        const url = new URL(window.location.href)
        url.searchParams.delete("token")
        window.history.replaceState(null, "", `${url.pathname}${url.search}`)
      }
    }

    void verify()
  }, [token])

  async function resend(event: React.FormEvent) {
    event.preventDefault()
    setResendMessage("")
    setResending(true)
    try {
      const response = await fetch(`${getApiBaseUrl()}/auth/resend-verification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      })
      if (response.status === 429) {
        const result = await response.json().catch(() => ({}))
        const feedback = getResendFeedback(response.status, result?.error?.metadata?.retryAfterSeconds)
        setResendMessage(t("legacy.auth.verify.rateLimited", { minutes: feedback.retryAfterMinutes ?? 1 }))
      } else {
        const feedback = getResendFeedback(response.status)
        setResendMessage(t(feedback.kind === 'sent' ? "legacy.auth.verify.resent" : "legacy.auth.verify.sendFailed"))
      }
    } catch {
      setResendMessage(t("legacy.auth.verify.sendFailed"))
    } finally {
      setResending(false)
    }
  }

  const message = state === "verified"
    ? t("legacy.auth.verify.verified")
    : state === "invalid"
      ? t("legacy.auth.verify.invalid")
      : state === "error"
        ? t("legacy.auth.verify.sendFailed")
        : state === "verifying"
          ? t("legacy.auth.verify.verifying")
          : t(deliveryFailed ? "legacy.auth.verify.deliveryFailed" : "legacy.auth.verify.pending")

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4 dark:bg-gray-950">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle>{t("legacy.auth.verify.title")}</CardTitle>
          <CardDescription>{t("legacy.auth.verify.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-start gap-3 rounded-md border p-4" role="status" aria-live="polite">
            {state === "verified" ? <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600" />
              : state === "invalid" || state === "error" || deliveryFailed ? <AlertCircle className="h-5 w-5 shrink-0 text-amber-600" />
                : <Mail className="h-5 w-5 shrink-0 text-blue-600" />}
            <p className="text-sm">{message}{destination && state !== 'verified' ? ` ${t('legacy.auth.verify.destination', { email: destination })}` : ''}</p>
          </div>
          {state !== "verified" && (
            <form onSubmit={resend} className="space-y-3">
              <Label htmlFor="verification-email">{t("legacy.auth.verify.email")}</Label>
              <Input id="verification-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} disabled={resending} />
              <Button className="w-full" type="submit" disabled={resending}>{t(resending ? "legacy.auth.verify.sending" : "legacy.auth.verify.resend")}</Button>
              {resendMessage && <p className="text-sm" role="status">{resendMessage}</p>}
            </form>
          )}
          <Button asChild variant="outline" className="w-full"><Link href="/login">{t("legacy.auth.verify.goToLogin")}</Link></Button>
          <Link href="/forgot-password" className="block text-center text-sm underline">{t("legacy.auth.login.forgotPassword")}</Link>
          <Link href="/support" className="block text-center text-sm underline">{t("legacy.support.contactLink")}</Link>
        </CardContent>
      </Card>
    </div>
  )
}

export default function VerifyEmailPage() {
  return <Suspense fallback={null}><VerifyEmailContent /></Suspense>
}
