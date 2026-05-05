"use client";

import { useState } from "react";

export interface NumericalItemProps {
  visible: number[];
  options: number[];
  disabled?: boolean;
  onSubmit: (optionIndex: number) => void;
  revealCorrect?: number;
}

export function NumericalItem({
  visible,
  options,
  disabled,
  onSubmit,
  revealCorrect,
}: NumericalItemProps) {
  const [selected, setSelected] = useState<number | null>(null);

  return (
    <div className="space-y-8">
      <div className="text-center">
        <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
          What comes next?
        </p>
        <div className="mt-6 flex flex-wrap justify-center items-center gap-2 sm:gap-3">
          {visible.map((n, i) => (
            <SequenceCard key={i} value={String(n)} />
          ))}
          <span className="text-[var(--color-fg-subtle)] mx-1 sm:mx-2">→</span>
          <SequenceCard value="?" highlight />
        </div>
      </div>

      <div
        className="grid grid-cols-3 gap-1.5 sm:gap-3"
        role="radiogroup"
        aria-label="Answer choices"
      >
        {options.map((opt, i) => {
          const isSelected = selected === i;
          const isCorrect = revealCorrect === i;
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => setSelected(i)}
              className={`relative rounded-md border py-3 sm:py-4 font-mono text-base sm:text-lg tabular-nums transition-colors ${
                isCorrect
                  ? "border-[var(--color-success)] ring-1 ring-[var(--color-success)]/40 text-[var(--color-fg)]"
                  : isSelected
                  ? `border-[var(--color-accent)] bg-[var(--color-bg-elevated)] text-[var(--color-fg)] ${disabled ? "cogniva-pulse" : ""}`
                  : "border-[var(--color-border)] text-[var(--color-fg-muted)] hover:border-[var(--color-border-strong)]"
              }`}
            >
              {isCorrect && (
                <span className="absolute -top-2 -right-2 text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--color-success)] text-[var(--color-bg)]">
                  ✓
                </span>
              )}
              {opt}
            </button>
          );
        })}
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={disabled || selected === null}
          onClick={() => selected !== null && onSubmit(selected)}
          className="inline-flex items-center justify-center rounded-md bg-[var(--color-accent)] px-5 py-3 text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent-strong)] disabled:opacity-50 disabled:pointer-events-none transition-colors"
        >
          Submit
        </button>
      </div>
    </div>
  );
}

function SequenceCard({
  value,
  highlight = false,
}: {
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-center min-w-[44px] sm:min-w-[68px] h-12 sm:h-16 px-2 sm:px-3 rounded-lg border font-mono text-xl sm:text-3xl tabular-nums ${
        highlight
          ? "border-[var(--color-accent)] text-[var(--color-accent)] bg-[var(--color-accent-muted)]/30"
          : "border-[var(--color-border)] text-[var(--color-fg)] bg-[var(--color-bg-elevated)]"
      }`}
    >
      {value}
    </div>
  );
}
