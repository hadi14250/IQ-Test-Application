"use client";

import { useState } from "react";

export interface SpatialItemProps {
  kind: "PAPER_FOLDING" | "MENTAL_ROTATION";
  promptSvg: string;
  optionSvgs: string[];
  disabled?: boolean;
  onSubmit: (optionIndex: number) => void;
  revealCorrect?: number;
  /**
   * Optional task prompt; tier-4 mental rotation uses this to ask for a
   * two-step transformation. Lower tiers fall back to the default label.
   */
  prompt?: string;
}

export function SpatialItem({
  kind,
  promptSvg,
  optionSvgs,
  disabled,
  onSubmit,
  revealCorrect,
  prompt,
}: SpatialItemProps) {
  const [selected, setSelected] = useState<number | null>(null);

  const defaultLabel =
    kind === "PAPER_FOLDING"
      ? "Paper folding — pick the unfolded paper"
      : "Mental rotation — pick the same shape rotated";

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="text-center">
        <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
          {prompt ? "Mental rotation" : defaultLabel}
        </p>
        {prompt && (
          <p className="mt-2 text-sm text-[var(--color-fg)] max-w-md mx-auto">
            {prompt}
          </p>
        )}
      </div>
      <div
        className="mx-auto w-full max-w-[min(48vw,200px)]"
        dangerouslySetInnerHTML={{ __html: promptSvg }}
      />
      <div
        className="grid grid-cols-4 gap-1.5 sm:gap-3"
        role="radiogroup"
        aria-label="Answer choices"
      >
        {optionSvgs.map((svg, i) => {
          const isSelected = selected === i;
          const isCorrect = revealCorrect === i;
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={`Option ${i + 1}`}
              disabled={disabled}
              onClick={() => setSelected(i)}
              className={`relative rounded-md border p-1.5 sm:p-2 transition-colors min-h-[64px] sm:min-h-[100px] ${
                isCorrect
                  ? "border-[var(--color-success)] ring-1 ring-[var(--color-success)]/40"
                  : isSelected
                  ? `border-[var(--color-accent)] bg-[var(--color-bg-elevated)] ${disabled ? "cogniva-pulse" : ""}`
                  : "border-[var(--color-border)] hover:border-[var(--color-border-strong)]"
              }`}
            >
              {isCorrect && (
                <span className="absolute -top-2 -right-2 text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--color-success)] text-[var(--color-bg)] z-10">
                  ✓
                </span>
              )}
              <span dangerouslySetInnerHTML={{ __html: svg }} />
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
