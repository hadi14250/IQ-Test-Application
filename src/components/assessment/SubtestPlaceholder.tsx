"use client";

import { useRouter } from "next/navigation";

export default function SubtestPlaceholder({
  attemptId,
  subtestIndex,
  label,
  totalSubtests,
}: {
  attemptId: string;
  subtestIndex: number;
  label: string;
  totalSubtests: number;
}) {
  const router = useRouter();

  async function advance() {
    const next = subtestIndex + 1;
    if (next >= totalSubtests) {
      try {
        await fetch(`/api/attempts/${attemptId}/finalize`, { method: "POST" });
      } catch {
        // non-fatal
      }
      router.push(`/results/${attemptId}`);
      return;
    }
    router.push(`/assessment/${attemptId}/${next}`);
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-6">
      <div className="max-w-md w-full text-center">
        <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
          {label} · {subtestIndex + 1} / {totalSubtests}
        </p>
        <h1 className="mt-3 text-2xl font-medium tracking-tight">
          Coming next milestone
        </h1>
        <p className="mt-3 text-sm text-[var(--color-fg-muted)] leading-relaxed">
          This subtest is scaffolded but not yet active. Phase 1A ships matrix
          reasoning end-to-end; the rest land in subsequent passes.
        </p>
        <button
          onClick={advance}
          className="mt-8 inline-flex items-center justify-center rounded-md bg-[var(--color-accent)] px-5 py-3 text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent-strong)] transition-colors"
        >
          Skip and continue →
        </button>
      </div>
    </div>
  );
}
