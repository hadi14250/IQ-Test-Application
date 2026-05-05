import Link from "next/link";

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-[var(--color-border)]">
        <nav className="max-w-5xl mx-auto px-6 py-5 flex items-center justify-between">
          <Link
            href="/"
            className="text-[var(--color-fg)] tracking-tight font-medium"
          >
            Cogniva
          </Link>
          <div className="flex gap-6 text-sm text-[var(--color-fg-muted)]">
            <Link href="/methodology" className="hover:text-[var(--color-fg)]">
              Methodology
            </Link>
            <Link href="/about" className="hover:text-[var(--color-fg)]">
              About
            </Link>
            <Link href="/sign-in" className="hover:text-[var(--color-fg)]">
              Sign in
            </Link>
          </div>
        </nav>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-[var(--color-border)] mt-24">
        <div className="max-w-5xl mx-auto px-6 py-8 text-xs text-[var(--color-fg-subtle)] flex justify-between">
          <span>
            © {new Date().getFullYear()} Cogniva. A cognitive screening, not a
            clinical diagnosis.
          </span>
          <Link href="/methodology" className="hover:text-[var(--color-fg)]">
            How scoring works
          </Link>
        </div>
      </footer>
    </div>
  );
}
