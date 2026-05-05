"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PracticeItem } from "@/lib/assessment/practice";
import { MatrixItem } from "./subtests/MatrixItem";
import { NumericalItem } from "./subtests/NumericalItem";
import { VerbalItem } from "./subtests/VerbalItem";
import { SpatialItem } from "./subtests/SpatialItem";

interface Props {
  attemptId: string;
  subtestIndex: number;
  totalSubtests: number;
  label: string;
  durationSec: number;
  maxItems: number;
  rules: string[];
  practice: PracticeItem[];
}

type Phase = "rules" | "practice" | "ready";

export default function SubtestIntro({
  attemptId,
  subtestIndex,
  totalSubtests,
  label,
  durationSec,
  maxItems,
  rules,
  practice,
}: Props) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("rules");
  const [practiceIdx, setPracticeIdx] = useState(0);
  const [feedback, setFeedback] = useState<null | { correct: boolean }>(null);

  function advancePractice() {
    setFeedback(null);
    if (practiceIdx + 1 >= practice.length) {
      setPhase("ready");
    } else {
      setPracticeIdx(practiceIdx + 1);
    }
  }

  function start() {
    router.push(`/assessment/${attemptId}/${subtestIndex}/run`);
  }

  if (phase === "rules") {
    return (
      <div className="min-h-screen flex items-center justify-center px-6 py-12">
        <div className="max-w-md w-full">
          <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
            Subtest {subtestIndex + 1} of {totalSubtests}
          </p>
          <h1 className="mt-3 text-2xl font-medium tracking-tight">{label}</h1>
          <ul className="mt-6 space-y-2 text-sm text-[var(--color-fg-muted)] leading-relaxed">
            {rules.map((r, i) => (
              <li key={i} className="flex gap-3">
                <span className="text-[var(--color-fg-subtle)]">·</span>
                <span>{r}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-xs text-[var(--color-fg-subtle)]">
            Time limit: {Math.round(durationSec / 60)} min · up to{" "}
            {maxItems} items
          </p>
          <button
            onClick={() => setPhase("practice")}
            className="mt-8 w-full rounded-md bg-[var(--color-accent)] px-5 py-3 text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent-strong)] transition-colors"
          >
            Try a practice item →
          </button>
        </div>
      </div>
    );
  }

  if (phase === "practice") {
    const item = practice[practiceIdx];
    if (!item) {
      // No practice for this subtest — go straight to ready.
      return (
        <ReadyScreen
          label={label}
          subtestIndex={subtestIndex}
          totalSubtests={totalSubtests}
          onStart={start}
        />
      );
    }
    return (
      // Top-aligned (not vertically-centered) so tall content scrolls from
      // the top instead of overflowing both ends. The feedback panel below
      // is sticky-bottom so the "Next practice item" button is always
      // reachable without scrolling.
      <div className="min-h-screen flex flex-col items-center px-6 pt-8 pb-4">
        <div className="max-w-2xl w-full">
          <div className="mb-6 flex items-center justify-between">
            <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
              Practice · {practiceIdx + 1} / {practice.length} · not scored
            </p>
            <button
              onClick={advancePractice}
              className="text-xs text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"
            >
              Skip
            </button>
          </div>
          <PracticeRenderer
            item={item}
            disabled={feedback !== null}
            onAnswer={(correct) => setFeedback({ correct })}
          />
          {feedback && (
            <div className="sticky bottom-0 mt-6 -mx-6 px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 bg-gradient-to-t from-[var(--color-bg)] via-[var(--color-bg)] to-transparent">
              <div className="border border-[var(--color-border)] bg-[var(--color-bg-elevated)] rounded-md p-4 text-sm flex flex-wrap items-center justify-between gap-3">
                <p
                  className={
                    feedback.correct
                      ? "text-[var(--color-success)]"
                      : "text-[var(--color-warning)]"
                  }
                >
                  {feedback.correct
                    ? "Correct."
                    : "Not quite — that's okay, this is practice."}
                </p>
                <button
                  onClick={advancePractice}
                  autoFocus
                  className="inline-flex items-center justify-center rounded-md bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent-strong)]"
                >
                  {practiceIdx + 1 >= practice.length
                    ? "Continue"
                    : "Next practice item"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <ReadyScreen
      label={label}
      subtestIndex={subtestIndex}
      totalSubtests={totalSubtests}
      onStart={start}
    />
  );
}

function ReadyScreen({
  label,
  subtestIndex,
  totalSubtests,
  onStart,
}: {
  label: string;
  subtestIndex: number;
  totalSubtests: number;
  onStart: () => void;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center px-6">
      <div className="max-w-md w-full text-center">
        <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
          Ready · subtest {subtestIndex + 1} of {totalSubtests}
        </p>
        <h2 className="mt-3 text-2xl font-medium tracking-tight">
          Begin {label}
        </h2>
        <p className="mt-3 text-sm text-[var(--color-fg-muted)] leading-relaxed">
          The timer starts when you click below. Don&apos;t leave the tab.
        </p>
        <button
          onClick={onStart}
          className="mt-8 inline-flex items-center justify-center rounded-md bg-[var(--color-accent)] px-6 py-4 text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent-strong)] transition-colors"
        >
          Begin
        </button>
      </div>
    </div>
  );
}

function PracticeRenderer({
  item,
  disabled,
  onAnswer,
}: {
  item: PracticeItem;
  disabled: boolean;
  onAnswer: (correct: boolean) => void;
}) {
  switch (item.kind) {
    case "MATRIX":
      return (
        <MatrixItem
          gridSvg={item.gridSvg}
          optionSvgs={item.optionSvgs}
          disabled={disabled}
          onSubmit={(idx) => onAnswer(idx === item.correctIndex)}
        />
      );
    case "NUMERICAL":
      return (
        <NumericalItem
          visible={item.visible}
          options={item.options}
          disabled={disabled}
          onSubmit={(idx) => onAnswer(idx === item.correctIndex)}
        />
      );
    case "VERBAL":
      return (
        <VerbalItem
          subtype={item.subtype}
          stem={item.stem}
          options={item.options}
          disabled={disabled}
          onSubmit={(idx) => onAnswer(idx === item.correctIndex)}
        />
      );
    case "SPATIAL":
      return (
        <SpatialItem
          kind={item.variant}
          promptSvg={item.promptSvg}
          optionSvgs={item.optionSvgs}
          disabled={disabled}
          onSubmit={(idx) => onAnswer(idx === item.correctIndex)}
        />
      );
    case "DIGIT_SPAN":
      return (
        <DigitSpanPractice
          digits={item.digits}
          direction={item.direction}
          disabled={disabled}
          onSubmit={(typed) => {
            const expected =
              item.direction === "FORWARD"
                ? item.digits
                : [...item.digits].reverse();
            const correct =
              typed.length === expected.length &&
              typed.every((d, i) => d === expected[i]);
            onAnswer(correct);
          }}
        />
      );
    case "SYMBOL_MATCHING":
      return (
        <SymbolPractice
          keyByDigit={item.keyByDigit}
          pair={item.pair}
          disabled={disabled}
          onAnswer={(decision) => onAnswer(decision === item.isMatch)}
        />
      );
  }
}

function DigitSpanPractice({
  digits,
  direction,
  disabled,
  onSubmit,
}: {
  digits: number[];
  direction: "FORWARD" | "BACKWARD";
  disabled: boolean;
  onSubmit: (typed: number[]) => void;
}) {
  const [entry, setEntry] = useState<number[]>([]);
  return (
    <div className="text-center select-none">
      <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
        Digits to remember
      </p>
      <div className="mt-4 font-mono text-3xl text-[var(--color-fg)] tabular-nums tracking-widest">
        {digits.join(" ")}
      </div>
      <p className="mt-6 text-xs text-[var(--color-fg-muted)]">
        Type {direction === "FORWARD" ? "in order" : "in reverse order"}
      </p>
      <div className="mt-2 h-10 font-mono text-2xl text-[var(--color-fg)] tabular-nums">
        {entry.length === 0 ? (
          <span className="text-[var(--color-fg-subtle)]">_</span>
        ) : (
          entry.join(" ")
        )}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 max-w-xs mx-auto">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
          <button
            key={d}
            disabled={disabled || entry.length >= digits.length}
            onClick={() => setEntry([...entry, d])}
            className="rounded-md border border-[var(--color-border)] py-3 font-mono text-lg hover:border-[var(--color-border-strong)]"
          >
            {d}
          </button>
        ))}
        <button
          disabled={disabled}
          onClick={() => setEntry([])}
          className="rounded-md border border-[var(--color-border)] py-3 text-xs text-[var(--color-fg-muted)]"
        >
          Clear
        </button>
        <button
          disabled={disabled || entry.length >= digits.length}
          onClick={() => setEntry([...entry, 0])}
          className="rounded-md border border-[var(--color-border)] py-3 font-mono text-lg"
        >
          0
        </button>
        <button
          disabled={disabled}
          onClick={() => setEntry(entry.slice(0, -1))}
          className="rounded-md border border-[var(--color-border)] py-3 text-xs text-[var(--color-fg-muted)]"
        >
          ←
        </button>
      </div>
      <button
        disabled={disabled || entry.length === 0}
        onClick={() => onSubmit(entry)}
        className="mt-5 inline-flex items-center justify-center rounded-md bg-[var(--color-accent)] px-5 py-3 text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent-strong)] disabled:opacity-50"
      >
        Submit
      </button>
    </div>
  );
}

function SymbolPractice({
  keyByDigit,
  pair,
  disabled,
  onAnswer,
}: {
  keyByDigit: string[];
  pair: { digit: number; symbol: string };
  disabled: boolean;
  onAnswer: (decision: boolean) => void;
}) {
  return (
    <div className="select-none">
      <div className="relative mt-2 -mx-4 sm:mx-0">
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
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[var(--color-bg)] to-transparent sm:hidden"
        />
      </div>
      <div className="mt-8 flex items-center justify-center gap-6 font-mono">
        <span className="text-6xl text-[var(--color-fg)] tabular-nums">
          {pair.digit}
        </span>
        <span className="text-3xl text-[var(--color-fg-subtle)]">↔</span>
        <span className="text-6xl text-[var(--color-fg)]">{pair.symbol}</span>
      </div>
      <div className="mt-10 grid grid-cols-2 gap-3 max-w-md mx-auto">
        <button
          disabled={disabled}
          onClick={() => onAnswer(false)}
          className="rounded-md border border-[var(--color-border)] py-5 text-base font-medium hover:border-[var(--color-danger)] hover:text-[var(--color-danger)] disabled:opacity-50"
        >
          NO MATCH
        </button>
        <button
          disabled={disabled}
          onClick={() => onAnswer(true)}
          className="rounded-md py-5 text-base font-medium bg-[var(--color-accent)] text-[var(--color-bg)] hover:bg-[var(--color-accent-strong)] disabled:opacity-50"
        >
          MATCH
        </button>
      </div>
    </div>
  );
}
