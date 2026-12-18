export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-brand-background dark:bg-brand-surface">
      {children}
    </div>
  );
}
