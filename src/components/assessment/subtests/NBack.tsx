"use client";

import { useEffect, useRef, useState } from "react";

export interface NBackProps {
  stimuli: string[];
  soaMs: number;
  level: number;
  disabled?: boolean;
  onSubmit: (response: { pressedIndices: number[] }) => void;
}

type Phase = "ready" | "running" | "done";

export function NBack({
  stimuli,
  soaMs,
  level,
  disabled,
  onSubmit,
}: NBackProps) {
  const [phase, setPhase] = useState<Phase>("ready");
  const [idx, setIdx] = useState(-1);
  const pressedRef = useRef<Set<number>>(new Set());
  const [pressedThis, setPressedThis] = useState(false);

  useEffect(() => {
    if (phase !== "running") return;
    setIdx(0);
    setPressedThis(false);
    const id = setInterval(() => {
      let finished = false;
      setIdx((i) => {
        const next = i + 1;
        if (next >= stimuli.length) {
          finished = true;
          return i;
        }
        return next;
      });
      if (finished) {
        clearInterval(id);
        // Defer parent-affecting state updates out of the interval tick so
        // React doesn't see setState-during-render on the parent.
        queueMicrotask(() => {
          setPhase("done");
          onSubmit({ pressedIndices: [...pressedRef.current] });
        });
      } else {
        setPressedThis(false);
      }
    }, soaMs);
    return () => clearInterval(id);
    // onSubmit intentionally excluded — fires once on completion.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, stimuli, soaMs]);

  function press() {
    if (phase !== "running" || pressedThis || idx < 0) return;
    pressedRef.current.add(idx);
    setPressedThis(true);
  }

  return (
    <div className="text-center select-none">
      {phase === "ready" && (
        <div>
          <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
            2-back · 24 letters · ~72 seconds
          </p>
          <h2 className="mt-3 text-2xl font-medium tracking-tight">
            Press <span className="text-[var(--color-accent)]">MATCH</span> when
            the current letter is the same as the one shown {level} steps
            earlier.
          </h2>
          <button
            type="button"
            onClick={() => setPhase("running")}
            disabled={disabled}
            className="mt-8 inline-flex items-center justify-center rounded-md bg-[var(--color-accent)] px-6 py-4 text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent-strong)] transition-colors"
          >
            Start
          </button>
        </div>
      )}

      {phase === "running" && (
        <div>
          <div className="h-40 flex items-center justify-center">
            <span className="font-mono text-8xl text-[var(--color-fg)]">
              {idx >= 0 ? stimuli[idx] : ""}
            </span>
          </div>
          <button
            type="button"
            onClick={press}
            disabled={pressedThis}
            className={`mt-8 w-full max-w-xs mx-auto inline-flex items-center justify-center rounded-md px-6 py-6 text-base font-medium transition-colors ${
              pressedThis
                ? "bg-[var(--color-bg-elevated)] text-[var(--color-fg-muted)]"
                : "bg-[var(--color-accent)] text-[var(--color-bg)] hover:bg-[var(--color-accent-strong)]"
            }`}
          >
            {pressedThis ? "Recorded" : "MATCH"}
          </button>
          <p className="mt-3 text-xs text-[var(--color-fg-subtle)]">
            {idx + 1} / {stimuli.length}
          </p>
        </div>
      )}

      {phase === "done" && (
        <div>
          <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
            Trial complete
          </p>
          <p className="mt-3 text-sm text-[var(--color-fg-muted)]">
            Recording your response…
          </p>
        </div>
      )}
    </div>
  );
}
