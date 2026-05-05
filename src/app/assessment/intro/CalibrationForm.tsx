"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

type Handedness = "LEFT" | "RIGHT" | "AMBI";

export default function CalibrationForm() {
  const router = useRouter();
  const [age, setAge] = useState<number | "">("");
  const [handedness, setHandedness] = useState<Handedness>("RIGHT");
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (typeof age !== "number") {
      setError("Please enter your age.");
      return;
    }
    if (!agreed) {
      setError("Please confirm you understand this is a screening, not a clinical test.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ageYears: age,
          handedness,
          locale: "en",
          deviceInfo: {
            ua: typeof navigator !== "undefined" ? navigator.userAgent : null,
            screen:
              typeof window !== "undefined"
                ? `${window.screen.width}x${window.screen.height}`
                : null,
          },
        }),
      });
      if (!res.ok) throw new Error(`Server error (${res.status})`);
      const { attemptId } = (await res.json()) as { attemptId: string };
      router.push(`/assessment/${attemptId}/0`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div>
        <label htmlFor="age" className="text-sm text-[var(--color-fg-muted)]">
          Age
        </label>
        <input
          id="age"
          inputMode="numeric"
          type="number"
          min={8}
          max={120}
          value={age}
          onChange={(e) => {
            const v = e.target.valueAsNumber;
            setAge(Number.isFinite(v) ? v : "");
          }}
          className="mt-1 w-full rounded-md bg-[var(--color-bg-elevated)] border border-[var(--color-border)] px-3 py-2 text-[var(--color-fg)] focus:outline-none focus:border-[var(--color-accent)]"
          required
        />
      </div>
      <div>
        <p className="text-sm text-[var(--color-fg-muted)] mb-2">Handedness</p>
        <div className="grid grid-cols-3 gap-2">
          {(["LEFT", "RIGHT", "AMBI"] as const).map((h) => (
            <button
              type="button"
              key={h}
              onClick={() => setHandedness(h)}
              className={`rounded-md border px-3 py-2 text-sm transition-colors ${
                handedness === h
                  ? "border-[var(--color-accent)] text-[var(--color-fg)]"
                  : "border-[var(--color-border)] text-[var(--color-fg-muted)] hover:border-[var(--color-border-strong)]"
              }`}
            >
              {h === "LEFT" ? "Left" : h === "RIGHT" ? "Right" : "Both"}
            </button>
          ))}
        </div>
      </div>
      <label className="flex gap-3 items-start text-sm text-[var(--color-fg-muted)] cursor-pointer">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          className="mt-1 accent-[var(--color-accent)]"
        />
        <span>
          I understand this is a cognitive screening, not a clinical IQ test,
          and that scores are reported with confidence intervals.
        </span>
      </label>
      {error && (
        <p className="text-sm text-[var(--color-danger)]" role="alert">
          {error}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        disabled={submitting}
        className="w-full"
      >
        {submitting ? "Starting…" : "Begin assessment"}
      </Button>
    </form>
  );
}
