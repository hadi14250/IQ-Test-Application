"use client";

import { useEffect, useState } from "react";

export interface DigitSpanProps {
  digits: number[];
  direction: "FORWARD" | "BACKWARD";
  disabled?: boolean;
  onSubmit: (response: number[]) => void;
}

// Length-aware pacing: short sequences are boring at 1s/digit, long ones
// race past at the same rate. Below 6 digits, run at 800ms; at 6+ keep 1000ms.
function digitIntervalMs(length: number): number {
  return length <= 5 ? 800 : 1000;
}
const POST_SEQUENCE_PAUSE_MS = 500;

type Phase = "presentation" | "input";

export function DigitSpan({
  digits,
  direction,
  disabled,
  onSubmit,
}: DigitSpanProps) {
  const [phase, setPhase] = useState<Phase>("presentation");
  const [shownIdx, setShownIdx] = useState(0);
  const [entry, setEntry] = useState<number[]>([]);

  useEffect(() => {
    setPhase("presentation");
    setShownIdx(0);
    setEntry([]);
    const interval = digitIntervalMs(digits.length);
    const id = setInterval(() => {
      setShownIdx((i) => {
        const next = i + 1;
        if (next >= digits.length) {
          clearInterval(id);
          setTimeout(() => setPhase("input"), POST_SEQUENCE_PAUSE_MS);
        }
        return next;
      });
    }, interval);
    return () => clearInterval(id);
  }, [digits]);

  function pushDigit(d: number) {
    if (entry.length >= digits.length) return;
    setEntry((e) => [...e, d]);
  }
  function backspace() {
    setEntry((e) => e.slice(0, -1));
  }
  function clear() {
    setEntry([]);
  }
  function submit() {
    if (disabled || entry.length === 0) return;
    onSubmit(entry);
  }

  return (
    <div className="text-center select-none">
      {phase === "presentation" && (
        <div>
          <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
            {direction === "FORWARD"
              ? "Memorize the digits in order"
              : "Memorize the digits — you'll type them backward"}
          </p>
          <div className="mt-12 h-32 flex items-center justify-center">
            <span className="font-mono text-7xl text-[var(--color-fg)]">
              {shownIdx < digits.length ? digits[shownIdx] : ""}
            </span>
          </div>
          <p className="mt-8 text-xs text-[var(--color-fg-subtle)]">
            {shownIdx + 1} / {digits.length}
          </p>
        </div>
      )}

      {phase === "input" && (
        <div>
          <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
            {direction === "FORWARD"
              ? "Type the digits in order"
              : "Type the digits in reverse order"}
          </p>
          <div className="mt-6 h-12 flex items-center justify-center">
            <span className="font-mono text-3xl text-[var(--color-fg)] tabular-nums tracking-widest">
              {entry.length === 0 ? (
                <span className="text-[var(--color-fg-subtle)]">_</span>
              ) : (
                entry.join(" ")
              )}
            </span>
          </div>
          <div className="mt-8 grid grid-cols-3 gap-2 max-w-xs mx-auto">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => pushDigit(d)}
                disabled={disabled}
                className="rounded-md border border-[var(--color-border)] py-4 font-mono text-xl text-[var(--color-fg)] hover:border-[var(--color-border-strong)]"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={clear}
              disabled={disabled}
              className="rounded-md border border-[var(--color-border)] py-4 text-xs text-[var(--color-fg-muted)] hover:border-[var(--color-border-strong)]"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => pushDigit(0)}
              disabled={disabled}
              className="rounded-md border border-[var(--color-border)] py-4 font-mono text-xl text-[var(--color-fg)] hover:border-[var(--color-border-strong)]"
            >
              0
            </button>
            <button
              type="button"
              onClick={backspace}
              disabled={disabled}
              className="rounded-md border border-[var(--color-border)] py-4 text-xs text-[var(--color-fg-muted)] hover:border-[var(--color-border-strong)]"
            >
              ←
            </button>
          </div>
          <button
            type="button"
            onClick={submit}
            disabled={disabled || entry.length === 0}
            className="mt-6 inline-flex items-center justify-center rounded-md bg-[var(--color-accent)] px-5 py-3 text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent-strong)] disabled:opacity-50 disabled:pointer-events-none transition-colors"
          >
            Submit
          </button>
        </div>
      )}
    </div>
  );
}
