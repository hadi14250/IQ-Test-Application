export default function MethodologyPage() {
  return (
    <article className="max-w-2xl mx-auto px-6 pt-20 pb-24 leading-relaxed">
      <h1 className="text-3xl tracking-tight font-medium">
        How Cogniva scoring works
      </h1>

      <p className="mt-6 text-[var(--color-fg-muted)]">
        This page explains, in plain language, how we estimate a composite IQ
        score and why we always show a confidence interval rather than a single
        precise number. A more technical section is at the bottom.
      </p>

      <h2 className="mt-12 text-xl font-medium">The six subtests</h2>
      <ul className="mt-4 space-y-2 text-[var(--color-fg-muted)]">
        <li>
          <strong className="text-[var(--color-fg)]">Matrix reasoning</strong> —
          abstract pattern completion. Anchor of the assessment.
        </li>
        <li>
          <strong className="text-[var(--color-fg)]">Spatial reasoning</strong>{" "}
          — mental rotation and paper folding.
        </li>
        <li>
          <strong className="text-[var(--color-fg)]">
            Numerical reasoning
          </strong>{" "}
          — number-series completion.
        </li>
        <li>
          <strong className="text-[var(--color-fg)]">Verbal reasoning</strong> —
          analogies and odd-one-out.
        </li>
        <li>
          <strong className="text-[var(--color-fg)]">Working memory</strong> —
          digit span and 2-back.
        </li>
        <li>
          <strong className="text-[var(--color-fg)]">Processing speed</strong>{" "}
          — symbol matching against a key.
        </li>
      </ul>

      <h2 className="mt-12 text-xl font-medium">Why a confidence interval</h2>
      <p className="mt-4 text-[var(--color-fg-muted)]">
        A short test cannot pin down ability with single-point precision.
        Cogniva estimates your ability and reports a range — typically{" "}
        <em>±7 IQ points</em> at the 95% level. A test that gives you a single
        integer is, statistically, lying about its certainty.
      </p>

      <h2 className="mt-12 text-xl font-medium">What this is not</h2>
      <p className="mt-4 text-[var(--color-fg-muted)]">
        Cogniva is a <em>screening</em>. It is not a clinical IQ test. Clinical
        assessments (e.g., WAIS-IV) take 2–3 hours, are administered in person
        by a licensed psychologist, and use proprietary norms developed across
        decades. Use Cogniva for self-knowledge or curiosity, not for clinical,
        legal, or admissions purposes.
      </p>

      <details className="mt-12 border border-[var(--color-border)] rounded-md p-5 text-sm text-[var(--color-fg-muted)]">
        <summary className="cursor-pointer text-[var(--color-fg)] font-medium">
          Technical detail (Item Response Theory)
        </summary>
        <div className="mt-4 space-y-3">
          <p>
            We use a 1-parameter (Rasch) IRT model. Each item has a difficulty
            parameter <em>b</em> on a logit scale; each examinee has an ability
            estimate <em>θ</em>. After each response, θ is updated by maximum
            likelihood. The next item is selected to be informative at the
            current θ. The subtest stops when the standard error of θ falls
            below a threshold or the item cap is reached.
          </p>
          <p>
            Subtest θ values are linearly transformed to an IQ-like scale (mean
            100, SD 15) using a synthetic norm table generated from 1,000
            simulated examinees with abilities drawn from the standard normal.
            <strong className="text-[var(--color-fg)]">
              {" "}
              Cogniva is not norm-referenced against a real population.
            </strong>{" "}
            Real norming requires thousands of human examinees stratified by
            age and demographics.
          </p>
          <p>
            The composite IQ is a weighted average across subtests
            (matrix 30%, numerical / spatial / verbal / working memory 15% each,
            processing speed 10%). The 95% confidence interval is propagated
            from per-subtest standard errors.
          </p>
          <p>
            <strong className="text-[var(--color-fg)]">Age norming:</strong> we
            collect age but do not yet adjust scores for it. This is a Phase 2
            item.
          </p>
        </div>
      </details>
    </article>
  );
}
