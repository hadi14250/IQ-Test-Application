import Link from "next/link";

export default function LandingPage() {
  return (
    <div className="max-w-3xl mx-auto px-6 pt-24 pb-16">
      <h1 className="text-4xl sm:text-5xl tracking-tight font-medium leading-[1.1]">
        A serious cognitive assessment.
        <br />
        <span className="text-[var(--color-fg-muted)]">
          In about 50 minutes.
        </span>
      </h1>

      <p className="mt-6 text-lg text-[var(--color-fg-muted)] max-w-xl leading-relaxed">
        Six adaptive subtests — matrix reasoning, spatial, numerical, verbal,
        working memory, and processing speed — produce a composite score with a
        confidence interval and a per-domain breakdown.
      </p>

      <div className="mt-10 flex flex-wrap items-center gap-4">
        <Link
          href="/assessment/intro"
          className="inline-flex items-center justify-center rounded-md bg-[var(--color-accent)] px-5 py-3 text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent-strong)] transition-colors"
        >
          Begin assessment
        </Link>
        <Link
          href="/methodology"
          className="text-sm text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"
        >
          How does scoring work? →
        </Link>
      </div>

      <div className="mt-20 border border-[var(--color-border)] rounded-lg p-6 text-sm text-[var(--color-fg-muted)] leading-relaxed">
        <strong className="text-[var(--color-fg)]">
          This is a screening, not a clinical diagnosis.
        </strong>{" "}
        Clinical IQ assessments require a licensed psychologist, take 2–3 hours,
        and use proprietary norm-referenced instruments. Cogniva produces an{" "}
        <em>estimated</em> score with a confidence interval — never a single
        precise number.
      </div>
    </div>
  );
}
