import Link from "next/link";
import { signIn } from "@/lib/auth";

export default function SignInPage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string; sent?: string }>;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center px-6">
      <div className="max-w-sm w-full">
        <h1 className="text-2xl font-medium tracking-tight">Sign in</h1>
        <p className="mt-2 text-sm text-[var(--color-fg-muted)]">
          Magic-link sign-in. We&apos;ll email you a one-time link.
        </p>

        <SignInOutcome promise={searchParams} />

        <form
          action={async (formData: FormData) => {
            "use server";
            const email = String(formData.get("email") ?? "");
            if (!email) return;
            await signIn("resend", {
              email,
              redirectTo: "/dashboard",
            });
          }}
          className="mt-8 space-y-3"
        >
          <input
            type="email"
            name="email"
            placeholder="you@example.com"
            required
            autoComplete="email"
            className="w-full rounded-md bg-[var(--color-bg-elevated)] border border-[var(--color-border)] px-3 py-2 text-[var(--color-fg)] focus:outline-none focus:border-[var(--color-accent)]"
          />
          <button
            type="submit"
            className="w-full rounded-md bg-[var(--color-accent)] py-2.5 text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent-strong)]"
          >
            Email me a sign-in link
          </button>
        </form>

        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/dashboard" });
          }}
          className="mt-3"
        >
          <button
            type="submit"
            className="w-full rounded-md border border-[var(--color-border)] py-2.5 text-sm text-[var(--color-fg)] hover:border-[var(--color-border-strong)]"
          >
            Continue with Google
          </button>
        </form>

        <p className="mt-6 text-xs text-[var(--color-fg-subtle)]">
          New to Cogniva?{" "}
          <Link href="/sign-up" className="text-[var(--color-accent)]">
            Create an account
          </Link>{" "}
          — same magic-link flow.
        </p>

        <p className="mt-3 text-xs text-[var(--color-fg-subtle)]">
          Or{" "}
          <Link href="/assessment/intro" className="text-[var(--color-accent)]">
            take the test as a guest
          </Link>
          .
        </p>
      </div>
    </div>
  );
}

async function SignInOutcome({
  promise,
}: {
  promise?: Promise<{ error?: string; sent?: string }>;
}) {
  const sp = (await promise) ?? {};
  if (sp.sent) {
    return (
      <p className="mt-4 text-sm text-[var(--color-success)]">
        Check your inbox for a sign-in link.
      </p>
    );
  }
  if (sp.error) {
    return (
      <p className="mt-4 text-sm text-[var(--color-danger)]">
        Sign-in failed: {sp.error}.
      </p>
    );
  }
  return null;
}
