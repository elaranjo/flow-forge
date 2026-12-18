export const dynamic = 'force-static';

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <div className="space-y-8">
        <header className="space-y-3">
          <p className="text-sm uppercase tracking-[0.2em] text-muted-foreground">Legal</p>
          <h1 className="text-4xl font-semibold tracking-tight">Terms of Service</h1>
          <p className="text-muted-foreground">
            These default terms govern access to the FlowForge platform until tenant-specific legal text is provided.
          </p>
        </header>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">Acceptable use</h2>
          <p className="text-muted-foreground">
            Users may access the platform only for lawful business operations and may not use it to abuse third-party
            channels, compromise accounts, or interfere with the service.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">Account responsibility</h2>
          <p className="text-muted-foreground">
            Each tenant is responsible for user access, configuration of connected providers, and the data submitted to
            workflows, CRM modules, and messaging channels.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">Service availability</h2>
          <p className="text-muted-foreground">
            The platform is provided on a best-effort basis while production hardening is ongoing. Availability,
            retention, and support commitments should be defined in a separate commercial agreement.
          </p>
        </section>
      </div>
    </main>
  );
}
