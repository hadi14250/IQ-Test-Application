import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { computeComposite } from "@/lib/scoring/composite";
import { iqToPercentile } from "@/lib/scoring/iq";
import { generateNarrative } from "@/lib/scoring/narrative";
import { SUBTEST_CONFIG } from "@/lib/assessment/config";
import { DomainRadar } from "@/components/results/RadarChart";
import type { SubtestType } from "@prisma/client";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}): Promise<Metadata> {
  const { attemptId } = await params;
  return {
    title: "Cogniva results",
    openGraph: {
      images: [`/api/attempts/${attemptId}/og`],
    },
    twitter: {
      card: "summary_large_image",
      images: [`/api/attempts/${attemptId}/og`],
    },
  };
}

export default async function ResultsPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;
  const attempt = await db.testAttempt.findUnique({
    where: { id: attemptId },
    include: { subtests: true },
  });
  if (!attempt) notFound();

  const composite = await computeComposite(
    attempt.subtests.map((s) => ({
      type: s.subtestType,
      theta: s.theta,
      thetaSE: s.thetaSE,
    })),
  );

  const radarData = (Object.keys(composite.perSubtest) as SubtestType[]).map(
    (t) => ({
      domain: SUBTEST_CONFIG[t].label.replace(" Reasoning", ""),
      iq: composite.perSubtest[t].iq,
    }),
  );

  const narrative = generateNarrative({
    iqLow: composite.iqLow,
    iqHigh: composite.iqHigh,
    perSubtest: composite.perSubtest,
  });

  const flagged = attempt.flagged;
  const incomplete = !composite.complete;

  return (
    <div className="max-w-3xl mx-auto px-6 py-12 sm:py-16">
      <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
        Your results
      </p>
      <h1 className="mt-3 text-3xl tracking-tight font-medium">
        Estimated IQ: {Math.round(composite.iq)}
      </h1>
      <p className="mt-2 text-[var(--color-fg-muted)]">
        95% confidence interval:{" "}
        <span className="font-mono text-[var(--color-fg)]">
          {Math.round(composite.iqLow)}–{Math.round(composite.iqHigh)}
        </span>
        {" · "}~{iqToPercentile(composite.iq).toFixed(0)}th percentile
      </p>

      {flagged && (
        <div className="mt-6 border border-[var(--color-warning)] rounded-md p-4 text-sm text-[var(--color-warning)]">
          This attempt was flagged for repeated full-screen exits or tab
          switches. The score is shown for your reference but should not be
          relied on.
        </div>
      )}
      {incomplete && (
        <div className="mt-6 border border-[var(--color-border)] rounded-md p-4 text-sm text-[var(--color-fg-muted)]">
          You completed {composite.contributing} of 6 subtests. The composite
          is computed on the available subtests and is less precise than a
          full attempt.
        </div>
      )}

      <section className="mt-10">
        <h2 className="text-sm uppercase tracking-widest text-[var(--color-fg-subtle)]">
          Domain breakdown
        </h2>
        <div className="mt-4">
          <DomainRadar data={radarData} />
        </div>
      </section>

      <section className="mt-10 border border-[var(--color-border)] rounded-lg divide-y divide-[var(--color-border)]">
        {(Object.keys(composite.perSubtest) as SubtestType[]).map((t) => {
          const cfg = SUBTEST_CONFIG[t];
          const score = composite.perSubtest[t];
          return (
            <div
              key={t}
              className="p-4 sm:p-5 flex items-center justify-between text-sm"
            >
              <div>
                <p className="text-[var(--color-fg)] font-medium">
                  {cfg.label}
                </p>
                <p className="mt-0.5 text-[var(--color-fg-subtle)] text-xs">
                  Weight: {(cfg.weight * 100).toFixed(0)}%
                </p>
              </div>
              <div className="text-right font-mono text-[var(--color-fg-muted)]">
                {score.iq === null ? (
                  <span className="text-[var(--color-fg-subtle)]">—</span>
                ) : (
                  <span className="text-[var(--color-fg)]">
                    {Math.round(score.iq)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </section>

      <section className="mt-10">
        <h2 className="text-sm uppercase tracking-widest text-[var(--color-fg-subtle)]">
          Interpretation
        </h2>
        <p className="mt-3 text-[var(--color-fg-muted)] leading-relaxed">
          {narrative}
        </p>
      </section>

      <section className="mt-10 border border-[var(--color-border)] rounded-md p-5 text-xs text-[var(--color-fg-subtle)] leading-relaxed">
        <strong className="text-[var(--color-fg)]">Reminder.</strong> Cogniva is
        a cognitive screening, not a clinical IQ test. Scores are derived from{" "}
        {composite.usedNormTable ? (
          <>a synthetic norm table</>
        ) : (
          <>a linear θ-to-IQ transform (no norm table)</>
        )}
        , not a population-stratified sample. See{" "}
        <Link href="/methodology" className="text-[var(--color-accent)]">
          /methodology
        </Link>{" "}
        for details.
      </section>

      <div className="mt-10 flex flex-wrap gap-4 text-sm">
        <Link
          href={`/api/attempts/${attempt.id}/pdf`}
          className="text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"
        >
          Download PDF →
        </Link>
        <Link
          href="/"
          className="text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"
        >
          Back to home
        </Link>
      </div>
    </div>
  );
}
