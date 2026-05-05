export default function AboutPage() {
  return (
    <div className="max-w-2xl mx-auto px-6 pt-20 pb-16 prose-invert">
      <h1 className="text-3xl tracking-tight font-medium">About Cogniva</h1>
      <p className="mt-6 text-[var(--color-fg-muted)] leading-relaxed">
        Cogniva is a free, research-grade cognitive screening. It exists because
        the free IQ tests on the open web are short, untimed, and easy to game —
        none of which is true of real assessments.
      </p>
      <p className="mt-4 text-[var(--color-fg-muted)] leading-relaxed">
        We use procedurally generated items, strict timing, adaptive item
        selection (computerized adaptive testing), and report scores with
        honest confidence intervals.
      </p>
    </div>
  );
}
