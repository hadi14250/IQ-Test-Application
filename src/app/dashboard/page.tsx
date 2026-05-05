import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { AttemptStatus } from "@prisma/client";

function formatDate(d: Date) {
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export default async function DashboardPage() {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) {
    redirect("/sign-in");
  }

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { lockedUntil: true, name: true, email: true },
  });

  const attempts = await db.testAttempt.findMany({
    where: { userId: session.user.id },
    orderBy: { startedAt: "desc" },
    select: {
      id: true,
      status: true,
      startedAt: true,
      completedAt: true,
      compositeIQ: true,
      compositeIQLow: true,
      compositeIQHigh: true,
      flagged: true,
    },
  });

  const isLocked = user?.lockedUntil && user.lockedUntil > new Date();
  const lockDays =
    isLocked && user?.lockedUntil
      ? Math.ceil(
          (user.lockedUntil.getTime() - Date.now()) / (24 * 60 * 60 * 1000),
        )
      : 0;

  // Group attempts by day for date headers.
  const grouped = attempts.reduce<Record<string, typeof attempts>>((acc, a) => {
    const k = dayKey(a.startedAt);
    (acc[k] ??= []).push(a);
    return acc;
  }, {});
  const dayKeys = Object.keys(grouped);

  return (
    <div className="max-w-3xl mx-auto px-6 py-12 sm:py-16">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
            Dashboard
          </p>
          <h1 className="mt-2 text-2xl tracking-tight font-medium">
            {user?.name ? `Hi, ${user.name.split(" ")[0]}` : "Your assessments"}
          </h1>
        </div>
        {isLocked ? (
          <div className="text-right">
            <p className="text-xs text-[var(--color-fg-subtle)]">Retake unlocks in</p>
            <p className="text-sm text-[var(--color-warning)] font-mono">
              {lockDays} day{lockDays === 1 ? "" : "s"}
            </p>
          </div>
        ) : (
          <Link
            href="/assessment/intro"
            className="text-sm rounded-md bg-[var(--color-accent)] text-[var(--color-bg)] px-4 py-2 hover:bg-[var(--color-accent-strong)] whitespace-nowrap"
          >
            New assessment
          </Link>
        )}
      </div>

      {attempts.length === 0 ? (
        <div className="mt-16 border border-dashed border-[var(--color-border)] rounded-lg p-10 text-center">
          <p className="text-sm text-[var(--color-fg-muted)]">
            No assessments yet.
          </p>
          <Link
            href="/assessment/intro"
            className="mt-4 inline-flex items-center justify-center rounded-md bg-[var(--color-accent)] text-[var(--color-bg)] px-5 py-3 text-sm font-medium hover:bg-[var(--color-accent-strong)]"
          >
            Take the assessment →
          </Link>
        </div>
      ) : (
        <div className="mt-10 space-y-8">
          {dayKeys.map((k) => (
            <section key={k}>
              <h2 className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)] mb-3">
                {formatDate(grouped[k]![0]!.startedAt)}
              </h2>
              <ul className="border border-[var(--color-border)] rounded-lg divide-y divide-[var(--color-border)]">
                {grouped[k]!.map((a) => (
                  <li key={a.id} className="p-4 sm:p-5">
                    <AttemptRow attempt={a} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function AttemptRow({
  attempt: a,
}: {
  attempt: {
    id: string;
    status: AttemptStatus;
    startedAt: Date;
    compositeIQ: number | null;
    compositeIQLow: number | null;
    compositeIQHigh: number | null;
    flagged: boolean;
  };
}) {
  const time = a.startedAt.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  const statusLabel = (() => {
    switch (a.status) {
      case AttemptStatus.IN_PROGRESS:
        return "In progress";
      case AttemptStatus.COMPLETED:
        return "Completed";
      case AttemptStatus.FLAGGED:
        return "Completed (flagged)";
      case AttemptStatus.ABANDONED:
        return "Abandoned";
    }
  })();
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm text-[var(--color-fg)]">{time}</span>
          <span className="text-xs text-[var(--color-fg-subtle)]">·</span>
          <span className="text-xs text-[var(--color-fg-muted)]">
            {statusLabel}
          </span>
          {a.flagged && (
            <span className="text-[10px] font-mono uppercase tracking-widest px-1.5 py-0.5 rounded border border-[var(--color-warning)] text-[var(--color-warning)]">
              flagged
            </span>
          )}
        </div>
        {a.compositeIQ !== null &&
          a.compositeIQLow !== null &&
          a.compositeIQHigh !== null && (
            <p className="mt-1 text-xs text-[var(--color-fg-subtle)] font-mono">
              IQ {Math.round(a.compositeIQ)} · 95% CI{" "}
              {Math.round(a.compositeIQLow)}–{Math.round(a.compositeIQHigh)}
            </p>
          )}
      </div>
      <div className="flex items-center gap-3 text-xs">
        {a.compositeIQ === null ? (
          <Link
            href={`/assessment/${a.id}/0`}
            className="rounded-md bg-[var(--color-accent)] text-[var(--color-bg)] px-3 py-1.5 hover:bg-[var(--color-accent-strong)]"
          >
            Resume
          </Link>
        ) : (
          <>
            <a
              href={`/api/attempts/${a.id}/pdf`}
              className="text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"
            >
              PDF
            </a>
            <a
              href={`/api/attempts/${a.id}/og`}
              target="_blank"
              rel="noreferrer"
              className="text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"
            >
              Card
            </a>
            <Link
              href={`/results/${a.id}`}
              className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-[var(--color-fg)] hover:border-[var(--color-border-strong)]"
            >
              View →
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
