import CalibrationForm from "./CalibrationForm";

export default function CalibrationPage() {
  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-12">
      <div className="max-w-md w-full">
        <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
          Before we start
        </p>
        <h1 className="mt-3 text-2xl tracking-tight font-medium">
          Quick setup, then we begin
        </h1>
        <p className="mt-3 text-sm text-[var(--color-fg-muted)] leading-relaxed">
          The full assessment takes about 50 minutes across six subtests. Find
          a quiet space, silence notifications, and don&apos;t leave the
          tab — repeated interruptions will flag your attempt.
        </p>
        <div className="mt-8">
          <CalibrationForm />
        </div>
      </div>
    </div>
  );
}
