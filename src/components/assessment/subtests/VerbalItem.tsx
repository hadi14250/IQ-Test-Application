"use client";

import { useState } from "react";

export interface VerbalItemProps {
  subtype: "ANALOGY" | "ODD_ONE_OUT";
  stem: string;
  options: string[];
  disabled?: boolean;
  onSubmit: (optionIndex: number) => void;
  revealCorrect?: number;
}

export function VerbalItem({
  subtype,
  stem,
  options,
  disabled,
  onSubmit,
  revealCorrect,
}: VerbalItemProps) {
  const [selected, setSelected] = useState<number | null>(null);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="text-center">
        <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
          {subtype === "ANALOGY" ? "Analogy" : "Odd one out"}
        </p>
        <p className="mt-3 sm:mt-4 text-base sm:text-2xl text-[var(--color-fg)] leading-snug max-w-xl mx-auto break-words">
          {stem}
        </p>
      </div>

      <div
        className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3"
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
              className={`relative rounded-md border py-4 px-4 text-left text-base transition-colors ${
                isCorrect
                  ? "border-[var(--color-success)] ring-1 ring-[var(--color-success)]/40 text-[var(--color-fg)]"
                  : isSelected
                  ? `border-[var(--color-accent)] bg-[var(--color-bg-elevated)] text-[var(--color-fg)] ${disabled ? "cogniva-pulse" : ""}`
                  : "border-[var(--color-border)] text-[var(--color-fg-muted)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-fg)]"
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
