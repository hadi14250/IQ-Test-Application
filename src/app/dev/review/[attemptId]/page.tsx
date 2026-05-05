// Dev-only review page. Lists every item answered in an attempt with its
// snapshot, your answer, and the correct answer. Returns 404 in production.
//
// Open at: /dev/review/<attemptId>

import { notFound } from "next/navigation";
import { headers } from "next/headers";
import Link from "next/link";
import { hatchDefsSVG } from "@/lib/assessment/subtests/matrix";
import { ReviewItem } from "./ReviewItem";

type ReviewResponse = {
  attemptId: string;
  status: string;
  subtests: Array<{
    type: string;
    startedAt: string;
    completedAt: string | null;
    theta: number | null;
    thetaSE: number | null;
    responses: Array<{
      id: string;
      servedAt: string;
      answeredAt: string | null;
      difficultyB: number;
      userAnswer: unknown;
      isCorrect: boolean | null;
      timedOut: boolean;
      snapshot: unknown;
    }>;
  }>;
};

export default async function ReviewPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const { attemptId } = await params;
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const proto =
    process.env.NODE_ENV === "development" ? "http" : "https";
  const res = await fetch(`${proto}://${host}/api/attempts/${attemptId}/review`, {
    cache: "no-store",
  });
  if (!res.ok) notFound();
  const data = (await res.json()) as ReviewResponse;

  const totalAnswered = data.subtests.reduce(
    (n, s) => n + s.responses.filter((r) => r.answeredAt).length,
    0,
  );
  const totalCorrect = data.subtests.reduce(
    (n, s) => n + s.responses.filter((r) => r.isCorrect === true).length,
    0,
  );

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
      <div dangerouslySetInnerHTML={{ __html: hatchDefsSVG() }} />
      <div className="flex items-baseline justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
            Dev review · {data.status}
          </p>
          <h1 className="mt-2 text-2xl font-medium tracking-tight">
            Attempt {attemptId.slice(0, 8)}…
          </h1>
        </div>
        <div className="text-right text-sm font-mono text-[var(--color-fg-muted)]">
          {totalCorrect} / {totalAnswered} correct
        </div>
      </div>

      {data.subtests.map((s) => (
        <section
          key={s.type}
          className="mt-10 border border-[var(--color-border)] rounded-lg overflow-hidden"
        >
          <header className="px-4 py-3 bg-[var(--color-bg-elevated)] border-b border-[var(--color-border)] flex items-center justify-between">
            <h2 className="text-sm font-medium">{s.type}</h2>
            <div className="text-xs font-mono text-[var(--color-fg-muted)]">
              θ = {s.theta?.toFixed(2) ?? "—"} · SE ={" "}
              {s.thetaSE?.toFixed(2) ?? "—"} · {s.responses.length} items
            </div>
          </header>
          <div className="divide-y divide-[var(--color-border)]">
            {s.responses.length === 0 && (
              <div className="px-4 py-6 text-sm text-[var(--color-fg-subtle)]">
                No items.
              </div>
            )}
            {s.responses.map((r, i) => (
              <ReviewItem key={r.id} index={i + 1} response={r} />
            ))}
          </div>
        </section>
      ))}

      <div className="mt-12 text-sm">
        <Link
          href="/dashboard"
          className="text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"
        >
          ← Dashboard
        </Link>
      </div>
    </div>
  );
}
