'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { AlertCircle, CheckCircle2, Headphones } from 'lucide-react';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label, Textarea } from '@flowforge/ui';
import { getApiBaseUrl } from '@/lib/env';
import { useI18n } from '@/providers/i18n-provider';

type SupportCaseResult = { protocol: string };

export default function SupportPage() {
  const { t } = useI18n();
  const { data: session, status } = useSession();
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SupportCaseResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    const form = new FormData(event.currentTarget);
    const authenticated = status === 'authenticated' && Boolean(session?.accessToken);
    try {
      const response = await fetch(`${getApiBaseUrl()}${authenticated ? '/support/cases/authenticated' : '/support/cases'}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authenticated ? { Authorization: `Bearer ${session.accessToken}` } : {}),
        },
        body: JSON.stringify({
          name: authenticated ? (session.user.name || session.user.email || 'Cliente') : form.get('name'),
          email: authenticated ? session.user.email : form.get('email'),
          subject: form.get('subject'),
          category: form.get('category'),
          message: form.get('message'),
          website: form.get('website'),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(response.status === 429 ? t('legacy.support.rateLimited') : t('legacy.support.submitFailed'));
        return;
      }
      if (payload.protocol) setResult({ protocol: payload.protocol });
      else setError(t('legacy.support.submitFailed'));
    } catch {
      setError(t('legacy.support.submitFailed'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 p-4 dark:bg-gray-950">
      <Card className="w-full max-w-xl">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Headphones aria-hidden="true" />
          </div>
          <CardTitle>{t('legacy.support.title')}</CardTitle>
          <CardDescription>{t('legacy.support.description')}</CardDescription>
        </CardHeader>
        <CardContent>
          {result ? (
            <div className="space-y-4" role="status" aria-live="polite">
              <div className="flex items-start gap-3 rounded-md border border-green-600/30 bg-green-600/5 p-4">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-700" aria-hidden="true" />
                <p className="text-sm">{t('legacy.support.submitted')}</p>
              </div>
              <p className="rounded-md bg-muted p-3 text-center font-mono text-sm">
                {t('legacy.support.protocol')}: <strong>{result.protocol}</strong>
              </p>
              <Button asChild variant="outline" className="w-full"><Link href="/login">{t('legacy.auth.verify.goToLogin')}</Link></Button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              {error && <div role="alert" className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div>}
              {status === 'authenticated' ? (
                <p className="rounded-md bg-muted p-3 text-sm">{t('legacy.support.signedInAs')}: <strong>{session?.user.email}</strong></p>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="support-name">{t('legacy.support.name')}</Label>
                    <Input id="support-name" name="name" autoComplete="name" required minLength={2} maxLength={160} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="support-email">{t('legacy.support.email')}</Label>
                    <Input id="support-email" name="email" type="email" autoComplete="email" required maxLength={254} />
                  </div>
                </>
              )}
              <div className="space-y-2">
                <Label htmlFor="support-category">{t('legacy.support.category')}</Label>
                <select id="support-category" name="category" required defaultValue="ACCESS" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                  <option value="ACCESS">{t('legacy.support.categories.access')}</option>
                  <option value="BILLING">{t('legacy.support.categories.billing')}</option>
                  <option value="BUG">{t('legacy.support.categories.bug')}</option>
                  <option value="DATA_REQUEST">{t('legacy.support.categories.dataRequest')}</option>
                  <option value="INTEGRATION">{t('legacy.support.categories.integration')}</option>
                  <option value="OTHER">{t('legacy.support.categories.other')}</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="support-subject">{t('legacy.support.subject')}</Label>
                <Input id="support-subject" name="subject" required minLength={3} maxLength={180} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="support-message">{t('legacy.support.message')}</Label>
                <Textarea id="support-message" name="message" required minLength={10} maxLength={8000} rows={6} />
              </div>
              <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
                <Label htmlFor="support-website">Website</Label>
                <Input id="support-website" name="website" tabIndex={-1} autoComplete="off" />
              </div>
              <Button type="submit" className="w-full" disabled={submitting}>
                {t(submitting ? 'legacy.support.sending' : 'legacy.support.submit')}
              </Button>
              <p className="text-center text-sm text-muted-foreground">
                <Link className="underline" href="/privacy">{t('legacy.auth.login.privacyPolicy')}</Link>
              </p>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
