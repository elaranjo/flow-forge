// apps/web/app/(dashboard)/settings/billing/page.tsx
'use client';

import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@flowforge/ui';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { trpc } from '@/lib/trpc';
import { getBillingFeedback, getSubscriptionStatusLabel } from '@/lib/billing-view';

export default function BillingPage() {
  const searchParams = useSearchParams();
  const [loadingCheckout, setLoadingCheckout] = useState(false);
  const [loadingPortal, setLoadingPortal] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);
  const checkoutReturn = searchParams.has('session_id')
    ? 'success'
    : searchParams.get('checkout') === 'cancelled'
      ? 'cancelled'
      : null;

  useEffect(() => {
    if (!searchParams.has('session_id')) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('session_id');
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  }, [searchParams]);

  const billingStatusQuery = trpc.stripe.getBillingStatus.useQuery(undefined, { refetchInterval: 10_000 });
  const offersQuery = trpc.stripe.getOffers.useQuery();
  const billingStatus = billingStatusQuery.data;

  // Mutation to create Stripe Checkout session
  const createCheckoutSessionMutation = trpc.stripe.createCheckoutSession.useMutation({
    onSuccess: async (data) => {
      if (data.url) {
        setLoadingCheckout(false);
        window.location.assign(data.url);
      } else {
        setBillingError('O checkout não retornou um link. Tente novamente ou procure o suporte.');
        setLoadingCheckout(false);
      }
    },
    onError: () => {
      setBillingError('Não foi possível iniciar a contratação. Tente novamente; se o problema persistir, procure o suporte.');
      setLoadingCheckout(false);
    },
  });

  // Mutation to create Stripe Billing Portal session
  const createBillingPortalSessionMutation = trpc.stripe.createBillingPortalSession.useMutation({
    onSuccess: async (data) => {
      if (data.url) {
        setLoadingPortal(false);
        window.location.assign(data.url);
      } else {
        setBillingError('O portal de cobrança não retornou um link. Tente novamente ou procure o suporte.');
        setLoadingPortal(false);
      }
    },
    onError: () => {
      setBillingError('Não foi possível abrir o portal de cobrança. Tente novamente; se o problema persistir, procure o suporte.');
      setLoadingPortal(false);
    },
  });

  const handleSubscribe = (offerCode: string) => {
    setBillingError(null);
    setLoadingCheckout(true);
    createCheckoutSessionMutation.mutate({ offerCode });
  };

  const handleManageSubscription = () => {
    setBillingError(null);
    setLoadingPortal(true);
    createBillingPortalSessionMutation.mutate({});
  };

  const currentPlan = billingStatus?.plan ?? 'Nenhum';
  const currentPlanLabel = billingStatus?.subscriptionOfferName ?? (currentPlan === 'ESSENTIAL' ? 'Gratuito' : currentPlan === 'PRO' ? 'Pro' : currentPlan === 'ENTERPRISE' ? 'Enterprise' : currentPlan);
  const subscriptionStatus = getSubscriptionStatusLabel(billingStatus?.subscriptionStatus, currentPlan);
  const billingFeedback = getBillingFeedback({
    checkoutReturn,
    plan: currentPlan,
    subscriptionStatus: billingStatus?.subscriptionStatus,
    pendingCheckout: billingStatus?.pendingCheckout?.status,
  });
  const hasCustomer = Boolean(billingStatus?.hasStripeCustomer);
  const isBillingAdmin = Boolean(billingStatus?.isBillingAdmin);

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-medium">Gerenciamento de Assinatura</h3>
        <p className="text-sm text-muted-foreground">
          Gerencie seu plano de assinatura, métodos de pagamento e histórico de faturamento.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Status da Assinatura</CardTitle>
          <CardDescription>Visualize e gerencie seu plano atual.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {billingError && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{billingError}</p>}
          {billingStatusQuery.isLoading && <p>Consultando o estado da assinatura…</p>}
          {billingStatusQuery.error && <p role="alert">Não foi possível consultar a assinatura. Tente atualizar a página.</p>}
          {offersQuery.error && <p role="alert">Não foi possível consultar as ofertas. Tente atualizar a página.</p>}
          {billingFeedback === 'cancelled' && (
            <p role="status" className="rounded-md border p-3 text-sm">Você saiu do checkout. Nenhum plano foi ativado. Escolha a mesma oferta para retomar a sessão, se ela ainda estiver aberta.</p>
          )}
          {billingFeedback === 'confirmation-pending' && (
            <p role="status" className="rounded-md border p-3 text-sm">O retorno do checkout foi recebido, mas a assinatura ainda não foi confirmada. Atualize a página em instantes; se continuar assim, procure o suporte. O CRM permanece indisponível.</p>
          )}
          {billingFeedback === 'confirmed' && (
            <p role="status" className="rounded-md border p-3 text-sm">Assinatura confirmada. O acesso CRM está ativo para este tenant.</p>
          )}
          {(billingFeedback === 'checkout-creating' || billingFeedback === 'checkout-open') && (
            <p role="status" className="rounded-md border p-3 text-sm">
              {billingFeedback === 'checkout-creating'
                ? 'Estamos preparando o checkout. Aguarde alguns instantes e tente novamente.'
                : 'A contratação está pendente. Conclua o checkout ou aguarde a confirmação do pagamento. O CRM será liberado somente após a confirmação da assinatura.'}
            </p>
          )}
          <p>
            Plano Atual: <span className="font-semibold">{currentPlanLabel}</span>
          </p>
          <p>
            Status: <span className="font-semibold">{subscriptionStatus}</span>
          </p>
          {billingStatus?.currentPeriodEnd && (
            <p>Período atual até: <span className="font-semibold">{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(new Date(billingStatus.currentPeriodEnd))}</span></p>
          )}
          {billingStatus?.cancelAtPeriodEnd && billingStatus.currentPeriodEnd && (
            <p role="status" className="text-sm text-muted-foreground">
              Cancelamento agendado. O acesso ao CRM permanece ativo até {new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(new Date(billingStatus.currentPeriodEnd))}.
            </p>
          )}
          {billingStatus?.hasSubscriptionLink && currentPlan === 'ESSENTIAL' && (
            <p className="text-sm text-muted-foreground">Para regularizar ou contratar novamente, abra o portal de cobrança. Se o portal não oferecer essa opção, procure o suporte.</p>
          )}
          {!isBillingAdmin && <p className="text-sm text-muted-foreground">Somente um administrador deste tenant pode contratar ou gerenciar a assinatura.</p>}
          {offersQuery.data?.offers.length === 0 && !offersQuery.error && (
            <p className="text-sm text-muted-foreground">A contratação online ainda não está disponível para esta conta.</p>
          )}
          {offersQuery.data?.offers.map((offer) => {
            const intervalLabel = offer.billingInterval === 'year'
              ? 'anual'
              : offer.billingIntervalCount === 6 ? 'semestral' : 'mensal';
            const cycleLabel = offer.billingInterval === 'year'
              ? '12 meses'
              : `${offer.billingIntervalCount} ${offer.billingIntervalCount === 1 ? 'mês' : 'meses'}`;
            const formatAmount = (amount: number) => new Intl.NumberFormat('pt-BR', {
              style: 'currency', currency: offer.currency,
            }).format(amount / 10 ** offer.currencyExponent);
            return (
              <div key={offer.code} className="flex items-center justify-between rounded-md border p-3">
                <div>
                  <p className="font-medium">{offer.displayName} · {intervalLabel}</p>
                  <p className="text-sm text-muted-foreground">{formatAmount(offer.unitAmount)} / {cycleLabel}</p>
                  {offer.trialPeriodDays > 0 && (
                    <p className="text-sm text-muted-foreground">Teste grátis de {offer.trialPeriodDays} dias.</p>
                  )}
                  {offer.firstInvoiceDiscountAmount > 0 && (
                    <p className="text-sm text-muted-foreground">Primeira mensalidade após o teste: {formatAmount(offer.unitAmount - offer.firstInvoiceDiscountAmount)}.</p>
                  )}
                </div>
                <Button onClick={() => handleSubscribe(offer.code)} disabled={loadingCheckout || !isBillingAdmin || Boolean(billingStatus?.hasSubscriptionLink)}>
                  {loadingCheckout ? 'Processando...' : 'Escolher plano'}
                </Button>
              </div>
            );
          })}
          <div className="flex space-x-2">
            <Button
              variant="outline"
              onClick={handleManageSubscription}
              disabled={loadingPortal || !hasCustomer || !isBillingAdmin}
            >
              {loadingPortal ? 'Carregando...' : 'Gerenciar Assinatura'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
