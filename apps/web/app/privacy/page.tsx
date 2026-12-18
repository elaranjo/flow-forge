export const dynamic = 'force-static';

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <div className="space-y-8">
        <header className="space-y-3">
          <p className="text-sm uppercase tracking-[0.2em] text-muted-foreground">Legal</p>
          <h1 className="text-4xl font-semibold tracking-tight">Privacy Policy</h1>
          <p className="text-muted-foreground">
            This application processes business and customer data to provide CRM, automation, and communication
            features. The information below summarizes the current default privacy posture of the platform.
          </p>
        </header>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">Data we process</h2>
          <p className="text-muted-foreground">
            Account information, tenant configuration, CRM records, workflow execution data, and channel integration
            metadata required to operate the product.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">How data is used</h2>
          <p className="text-muted-foreground">
            Data is used to authenticate users, render tenant-specific experiences, execute workflows, and operate
            communication features requested by the account owner.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">Security</h2>
          <p className="text-muted-foreground">
            Access is controlled by authenticated sessions and role-based permissions. Sensitive secrets and service
            credentials are expected to be stored outside the repository and injected at runtime.
          </p>
        </section>
      </div>
    </main>
  );
}
