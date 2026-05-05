"use client";

import { useEffect, useRef, useState } from "react";

interface PublicPair {
  digit: number;
  symbol: string;
}

export interface SymbolMatchingProps {
  keyByDigit: string[];
  pairs: PublicPair[];
  durationMs: number;
  disabled?: boolean;
  onSubmit: (response: { decisions: Array<true | false | null> }) => void;
}

type Phase = "ready" | "running" | "done";

export function SymbolMatching({
  keyByDigit,
  pairs,
  durationMs,
  disabled,
  onSubmit,
}: SymbolMatchingProps) {
  const [phase, setPhase] = useState<Phase>("ready");
  const [idx, setIdx] = useState(0);
  const decisionsRef = useRef<Array<true | false | null>>(
    new Array(pairs.length).fill(null),
  );
  const [endAt, setEndAt] = useState<number | null>(null);
  const [remainingMs, setRemainingMs] = useState(durationMs);

  useEffect(() => {
    if (phase !== "running") return;
    const id = setInterval(() => {
      const r = Math.max(0, (endAt ?? 0) - Date.now());
      setRemainingMs(r);
      if (r <= 0) {
        clearInterval(id);
        queueMicrotask(() => {
          setPhase("done");
          onSubmit({ decisions: decisionsRef.current });
        });
      }
    }, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, endAt]);

  function start() {
    setEndAt(Date.now() + durationMs);
    setPhase("running");
  }

  function decide(answer: boolean) {
    if (phase !== "running") return;
    decisionsRef.current[idx] = answer;
    if (idx + 1 >= pairs.length) {
      setPhase("done");
      onSubmit({ decisions: decisionsRef.current });
      return;
    }
    setIdx(idx + 1);
  }

  if (phase === "ready") {
    return (
      <div className="text-center select-none">
        <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
          Processing speed · 90 seconds
        </p>
        <h2 className="mt-3 text-xl font-medium tracking-tight">
          Match each digit-symbol pair to the key.
        </h2>
        <KeyStrip keyByDigit={keyByDigit} />
        <p className="mt-6 text-sm text-[var(--color-fg-muted)] leading-relaxed max-w-md mx-auto">
          You&apos;ll see one digit-symbol pair at a time. Tap{" "}
          <span className="text-[var(--color-fg)]">MATCH</span> if the symbol
          matches the digit per the key above, otherwise{" "}
          <span className="text-[var(--color-fg)]">NO MATCH</span>. Wrong
          answers subtract from your score, so don&apos;t guess.
        </p>
        <button
          type="button"
          onClick={start}
          disabled={disabled}
          className="mt-8 inline-flex items-center justify-center rounded-md bg-[var(--color-accent)] px-6 py-4 text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent-strong)] transition-colors"
        >
          Start
        </button>
      </div>
    );
  }

  if (phase === "done") {
    return (
      <p className="text-center text-sm text-[var(--color-fg-muted)]">
        Recording your responses…
      </p>
    );
  }

  const current = pairs[idx]!;
  return (
    <div className="select-none">
      <KeyStrip keyByDigit={keyByDigit} />
      <div className="mt-6 text-center">
        <p className="text-xs text-[var(--color-fg-subtle)]">
          {Math.ceil(remainingMs / 1000)}s · pair {idx + 1}
        </p>
        <div className="mt-8 flex items-center justify-center gap-6 font-mono">
          <span className="text-6xl text-[var(--color-fg)] tabular-nums">
            {current.digit}
          </span>
          <span className="text-3xl text-[var(--color-fg-subtle)]">↔</span>
          <span className="text-6xl text-[var(--color-fg)]">
            {current.symbol}
          </span>
        </div>
      </div>
      <div className="mt-10 grid grid-cols-2 gap-3 max-w-md mx-auto">
        <button
          type="button"
          onClick={() => decide(false)}
          className="rounded-md border border-[var(--color-border)] py-5 text-base font-medium text-[var(--color-fg)] hover:border-[var(--color-danger)] hover:text-[var(--color-danger)]"
        >
          NO MATCH
        </button>
        <button
          type="button"
          onClick={() => decide(true)}
          className="rounded-md py-5 text-base font-medium bg-[var(--color-accent)] text-[var(--color-bg)] hover:bg-[var(--color-accent-strong)]"
        >
          MATCH
        </button>
      </div>
    </div>
  );
}

function KeyStrip({ keyByDigit }: { keyByDigit: string[] }) {
  return (
    <div className="relative mt-6 -mx-4 sm:mx-0">
      <div className="overflow-x-auto px-4 sm:px-0 snap-x snap-mandatory">
        <div className="flex gap-3 sm:justify-center min-w-max sm:min-w-0 pb-2">
          {keyByDigit.map((sym, i) => (
            <div
              key={i}
              className="snap-start flex flex-col items-center justify-center w-12 h-16 rounded-md border border-[var(--color-border)]"
            >
              <span className="font-mono text-lg text-[var(--color-fg)] tabular-nums">
                {i + 1}
              </span>
              <span className="text-xl text-[var(--color-accent)]">{sym}</span>
            </div>
          ))}
        </div>
      </div>
      {/* Right-edge gradient mask: visible affordance that the strip scrolls. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[var(--color-bg)] to-transparent sm:hidden"
      />
    </div>
  );
}
