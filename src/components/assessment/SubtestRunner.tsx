"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { SubtestType } from "@prisma/client";
import { MatrixItem } from "./subtests/MatrixItem";
import { NumericalItem } from "./subtests/NumericalItem";
import { DigitSpan } from "./subtests/DigitSpan";
import { NBack } from "./subtests/NBack";
import { SymbolMatching } from "./subtests/SymbolMatching";
import { VerbalItem } from "./subtests/VerbalItem";
import { SpatialItem } from "./subtests/SpatialItem";
import type { MatrixExplanation } from "@/lib/generators/matrix";
import { Timer } from "./Timer";
import { ProgressBar } from "./ProgressBar";
import { StepIndicator } from "./StepIndicator";
import { SUBTEST_CONFIG, SUBTEST_ORDER } from "@/lib/assessment/config";

// `correctIndex` and `targets` are leaked in development only — see
// publicSnapshot in lib/assessment/itemSnapshot.ts.
type ServedSnapshotPublic =
  | {
      kind: "MATRIX";
      seed: string;
      tier: 1 | 2 | 3 | 4;
      difficultyB: number;
      gridSvg: string;
      optionSvgs: string[];
      locale: string;
      correctIndex?: number;
      explanation?: MatrixExplanation;
    }
  | {
      kind: "NUMERICAL";
      seed: string;
      tier: 1 | 2 | 3 | 4;
      difficultyB: number;
      visible: number[];
      options: number[];
      locale: string;
      correctIndex?: number;
    }
  | {
      kind: "DIGIT_SPAN";
      seed: string;
      direction: "FORWARD" | "BACKWARD";
      length: number;
      digits: number[];
      difficultyB: number;
      locale: string;
    }
  | {
      kind: "NBACK";
      seed: string;
      level: 2;
      soaMs: number;
      stimuli: string[];
      difficultyB: number;
      locale: string;
      targets?: boolean[];
    }
  | {
      kind: "SYMBOL_MATCHING";
      seed: string;
      keyByDigit: string[];
      pairs: Array<{ digit: number; symbol: string; isMatch?: boolean }>;
      durationMs: number;
      difficultyB: number;
      locale: string;
    }
  | {
      kind: "VERBAL";
      bankItemId: string;
      subtype: "ANALOGY" | "ODD_ONE_OUT";
      stem: string;
      options: string[];
      difficultyB: number;
      locale: string;
      correctIndex?: number;
    }
  | {
      kind: "PAPER_FOLDING";
      seed: string;
      tier: 1 | 2 | 3 | 4;
      difficultyB: number;
      promptSvg: string;
      optionSvgs: string[];
      locale: string;
      correctIndex?: number;
    }
  | {
      kind: "MENTAL_ROTATION";
      seed: string;
      tier: 1 | 2 | 3 | 4;
      difficultyB: number;
      referenceSvg: string;
      optionSvgs: string[];
      locale: string;
      correctIndex?: number;
      prompt?: string;
    };

interface ServedItem {
  itemResponseId: string;
  snapshot: ServedSnapshotPublic;
  deadlineAt: string;
  itemsAdministered: number;
  maxItems: number;
}

interface DonePayload {
  done: true;
  reason: string;
  theta: number | null;
  thetaSE: number | null;
}

type NextResult = ServedItem | DonePayload;

export interface SubtestRunnerProps {
  attemptId: string;
  subtestType: SubtestType;
  subtestIndex: number;
  label: string;
  durationSec: number;
  totalSubtests: number;
}

async function fetchWithRetry<T>(
  url: string,
  init: RequestInit,
  attempts = 3,
): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, init);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 250 * 2 ** i));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("network failed");
}

export default function SubtestRunner({
  attemptId,
  subtestType,
  subtestIndex,
  label,
  durationSec,
  totalSubtests,
}: SubtestRunnerProps) {
  const router = useRouter();
  const [item, setItem] = useState<ServedItem | null>(null);
  const [done, setDone] = useState<DonePayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const startRef = useRef<number>(Date.now());

  // Dev-only: track per-item correctness so the developer can see what's
  // happening without inspecting the DB. Stripped from production builds.
  const [devGrades, setDevGrades] = useState<
    Array<{ n: number; correct: boolean; timedOut: boolean }>
  >([]);
  const [showAnswers, setShowAnswers] = useState(false);
  const isDev = process.env.NODE_ENV === "development";

  // Dev-only: per-attribute rule explanation for matrix items, sourced from
  // the snapshot when present (the server attaches it in dev mode only —
  // see publicSnapshot in itemSnapshot.ts).
  const matrixExplanation: MatrixExplanation | null = useMemo(() => {
    if (!isDev || !showAnswers || !item || item.snapshot.kind !== "MATRIX") {
      return null;
    }
    return item.snapshot.explanation ?? null;
  }, [isDev, showAnswers, item]);

  const subtestEndAt = useMemo(
    () => startRef.current + durationSec * 1000,
    [durationSec],
  );

  async function fetchNext() {
    setError(null);
    setItem(null);
    try {
      const result = await fetchWithRetry<NextResult>(
        `/api/attempts/${attemptId}/items/next?subtest=${subtestType}`,
        { method: "GET", cache: "no-store" },
      );
      if ("done" in result && result.done) {
        setDone(result);
      } else {
        setItem(result as ServedItem);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    }
  }

  useEffect(() => {
    void fetchNext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId, subtestType]);

  async function submit(answer: unknown) {
    if (!item || submitting) return;
    setSubmitting(true);
    try {
      const grade = await fetchWithRetry<{
        isCorrect: boolean | null;
        timedOut: boolean;
      }>(
        `/api/attempts/${attemptId}/items/${item.itemResponseId}/respond`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userAnswer: answer }),
        },
      );
      if (isDev) {
        const n = item.itemsAdministered;
        const correct = grade.isCorrect === true;
        // eslint-disable-next-line no-console
        console.log(
          `%c[cogniva dev] item ${n} → ${correct ? "✓ correct" : grade.timedOut ? "⏱ timed out" : "✗ wrong"}`,
          `color: ${correct ? "#7fc99a" : "#d97a7a"}`,
        );
        setDevGrades((g) =>
          [...g, { n, correct, timedOut: grade.timedOut }].slice(-10),
        );
      }
      await fetchNext();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to submit");
    } finally {
      setSubmitting(false);
    }
  }

  async function advanceSubtest() {
    const next = subtestIndex + 1;
    if (next >= totalSubtests) {
      // For Phase 1A only matrix is wired; finalize and go to results.
      try {
        await fetch(`/api/attempts/${attemptId}/finalize`, { method: "POST" });
      } catch {
        // Non-fatal — results page will show whatever is persisted.
      }
      router.push(`/results/${attemptId}`);
      return;
    }
    router.push(`/assessment/${attemptId}/${next}`);
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-[var(--color-border)] sticky top-0 backdrop-blur bg-[var(--color-bg-overlay)] z-10">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <StepIndicator currentIndex={subtestIndex} />
            <div className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)] hidden min-[420px]:block truncate max-w-[40vw]">
              {label}
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-4 text-xs min-w-0">
            {item && (
              <span className="text-[var(--color-fg-subtle)] tabular-nums">
                <span className="hidden min-[420px]:inline">
                  Item {item.itemsAdministered} / ~{item.maxItems}
                </span>
                <span className="min-[420px]:hidden">
                  {item.itemsAdministered}/~{item.maxItems}
                </span>
              </span>
            )}
            <Timer endAt={subtestEndAt} />
          </div>
        </div>
        <ProgressBar
          current={item ? item.itemsAdministered : done ? 0 : 0}
          total={item ? item.maxItems : 1}
        />
      </header>

      <div className="flex-1 flex items-start sm:items-center justify-center px-4 sm:px-6 pt-6 sm:pt-8 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pb-8 overflow-y-auto">
        <div className="w-full max-w-2xl">
          {error && (
            <div className="text-sm text-[var(--color-danger)]" role="alert">
              {error}{" "}
              <button
                onClick={fetchNext}
                className="underline ml-2 text-[var(--color-fg-muted)]"
              >
                Retry
              </button>
            </div>
          )}
          {!error && !item && !done && (
            <div className="text-sm text-[var(--color-fg-muted)] text-center">
              Loading…
            </div>
          )}
          {item && (
            <div key={item.itemResponseId} className="cogniva-fade-in">
              {item.snapshot.kind === "MATRIX" && (
                <MatrixItem
                  gridSvg={item.snapshot.gridSvg}
                  optionSvgs={item.snapshot.optionSvgs}
                  disabled={submitting}
                  onSubmit={(idx) => submit(idx)}
                  revealCorrect={
                    isDev && showAnswers
                      ? item.snapshot.correctIndex
                      : undefined
                  }
                />
              )}
              {item.snapshot.kind === "NUMERICAL" && (
                <NumericalItem
                  visible={item.snapshot.visible}
                  options={item.snapshot.options}
                  disabled={submitting}
                  onSubmit={(idx) => submit(idx)}
                  revealCorrect={
                    isDev && showAnswers ? item.snapshot.correctIndex : undefined
                  }
                />
              )}
              {item.snapshot.kind === "DIGIT_SPAN" && (
                <DigitSpan
                  digits={item.snapshot.digits}
                  direction={item.snapshot.direction}
                  disabled={submitting}
                  onSubmit={(response) => submit(response)}
                />
              )}
              {item.snapshot.kind === "NBACK" && (
                <NBack
                  stimuli={item.snapshot.stimuli}
                  soaMs={item.snapshot.soaMs}
                  level={item.snapshot.level}
                  disabled={submitting}
                  onSubmit={(response) => submit(response)}
                />
              )}
              {item.snapshot.kind === "SYMBOL_MATCHING" && (
                <SymbolMatching
                  keyByDigit={item.snapshot.keyByDigit}
                  pairs={item.snapshot.pairs}
                  durationMs={item.snapshot.durationMs}
                  disabled={submitting}
                  onSubmit={(response) => submit(response)}
                />
              )}
              {item.snapshot.kind === "VERBAL" && (
                <VerbalItem
                  subtype={item.snapshot.subtype}
                  stem={item.snapshot.stem}
                  options={item.snapshot.options}
                  disabled={submitting}
                  onSubmit={(idx) => submit(idx)}
                  revealCorrect={
                    isDev && showAnswers ? item.snapshot.correctIndex : undefined
                  }
                />
              )}
              {item.snapshot.kind === "PAPER_FOLDING" && (
                <SpatialItem
                  kind="PAPER_FOLDING"
                  promptSvg={item.snapshot.promptSvg}
                  optionSvgs={item.snapshot.optionSvgs}
                  disabled={submitting}
                  onSubmit={(idx) => submit(idx)}
                  revealCorrect={
                    isDev && showAnswers ? item.snapshot.correctIndex : undefined
                  }
                />
              )}
              {item.snapshot.kind === "MENTAL_ROTATION" && (
                <SpatialItem
                  kind="MENTAL_ROTATION"
                  promptSvg={item.snapshot.referenceSvg}
                  optionSvgs={item.snapshot.optionSvgs}
                  disabled={submitting}
                  onSubmit={(idx) => submit(idx)}
                  revealCorrect={
                    isDev && showAnswers ? item.snapshot.correctIndex : undefined
                  }
                  prompt={item.snapshot.prompt}
                />
              )}
            </div>
          )}
          {done && (
            <SubtestComplete
              subtestIndex={subtestIndex}
              totalSubtests={totalSubtests}
              startedAt={startRef.current}
              onAdvance={advanceSubtest}
            />
          )}
        </div>
      </div>
      {isDev && (
        <DevGradePanel
          grades={devGrades}
          attemptId={attemptId}
          showAnswers={showAnswers}
          onPeek={() => setShowAnswers(true)}
          onUnpeek={() => setShowAnswers(false)}
        />
      )}
      {isDev && matrixExplanation && (
        <div className="fixed bottom-4 left-4 z-50 max-w-sm rounded-md border border-[var(--color-accent-muted)] bg-[var(--color-bg-elevated)] p-4 text-xs text-[var(--color-fg-muted)] space-y-2 shadow-lg pointer-events-none">
          <p className="text-[10px] uppercase tracking-widest text-[var(--color-accent)]">
            Why this is the answer
          </p>
          <p>{matrixExplanation.shape}</p>
          <p>{matrixExplanation.fill}</p>
          <p>{matrixExplanation.count}</p>
          <p>{matrixExplanation.rotation}</p>
        </div>
      )}
    </div>
  );
}

function DevGradePanel({
  grades,
  attemptId,
  showAnswers,
  onPeek,
  onUnpeek,
}: {
  grades: Array<{ n: number; correct: boolean; timedOut: boolean }>;
  attemptId: string;
  showAnswers: boolean;
  onPeek: () => void;
  onUnpeek: () => void;
}) {
  const correctCount = grades.filter((g) => g.correct).length;
  return (
    <div className="fixed bottom-4 right-4 z-50 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-3 py-2 text-xs font-mono shadow-lg">
      <div className="flex items-center gap-2 text-[var(--color-fg-subtle)] mb-1.5">
        <span className="uppercase tracking-widest text-[10px]">dev</span>
        {grades.length > 0 && (
          <span className="text-[var(--color-fg)]">
            {correctCount}/{grades.length}
          </span>
        )}
        <button
          type="button"
          onMouseEnter={onPeek}
          onMouseLeave={onUnpeek}
          onFocus={onPeek}
          onBlur={onUnpeek}
          onTouchStart={onPeek}
          onTouchEnd={onUnpeek}
          className={`ml-auto px-1.5 py-0.5 rounded border select-none ${
            showAnswers
              ? "border-[var(--color-accent)] text-[var(--color-accent)]"
              : "border-[var(--color-border)] text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"
          }`}
          title="Hover to highlight the correct option"
        >
          peek
        </button>
        <a
          href={`/dev/review/${attemptId}`}
          target="_blank"
          rel="noreferrer"
          className="text-[var(--color-accent)] hover:text-[var(--color-accent-strong)]"
        >
          review →
        </a>
      </div>
      {grades.length > 0 && (
        <div className="flex gap-1 items-center">
          {grades.map((g) => (
            <span
              key={g.n}
              title={`item ${g.n}: ${g.correct ? "correct" : g.timedOut ? "timed out" : "wrong"}`}
              className={`inline-block w-2.5 h-2.5 rounded-sm ${
                g.correct
                  ? "bg-[var(--color-success)]"
                  : g.timedOut
                  ? "bg-[var(--color-warning)]"
                  : "bg-[var(--color-danger)]"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

const AUTO_ADVANCE_SEC = 6;

function SubtestComplete({
  subtestIndex,
  totalSubtests,
  startedAt,
  onAdvance,
}: {
  subtestIndex: number;
  totalSubtests: number;
  startedAt: number;
  onAdvance: () => void;
}) {
  const elapsedMin = Math.max(1, Math.round((Date.now() - startedAt) / 60_000));
  const completedCount = subtestIndex + 1;
  const remaining = totalSubtests - completedCount;
  const isLast = remaining === 0;
  const nextType = isLast ? null : SUBTEST_ORDER[subtestIndex + 1] ?? null;
  const nextLabel = nextType ? SUBTEST_CONFIG[nextType].label : null;

  const [secondsLeft, setSecondsLeft] = useState(AUTO_ADVANCE_SEC);
  useEffect(() => {
    const id = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          clearInterval(id);
          // Defer the parent navigation outside the interval tick.
          queueMicrotask(onAdvance);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [onAdvance]);

  const pct = (completedCount / totalSubtests) * 100;

  return (
    <div className="max-w-md mx-auto w-full">
      <div className="text-center">
        <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
          Subtest complete
        </p>
        <h2 className="mt-2 text-2xl sm:text-3xl font-medium tracking-tight">
          {isLast ? "All done." : pickEncouragement(subtestIndex)}
        </h2>
      </div>

      <div className="mt-6">
        <div className="flex items-center justify-between text-xs text-[var(--color-fg-subtle)]">
          <span>
            {completedCount} of {totalSubtests} subtests
          </span>
          <span>{elapsedMin} min elapsed</span>
        </div>
        <div className="mt-2 h-1.5 rounded-full bg-[var(--color-border)] overflow-hidden">
          <div
            className="h-full bg-[var(--color-accent)] transition-[width] duration-700 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {!isLast && nextLabel && (
        <div className="mt-6 border border-[var(--color-border)] rounded-lg p-4 sm:p-5">
          <p className="text-xs uppercase tracking-widest text-[var(--color-fg-subtle)]">
            Next up
          </p>
          <p className="mt-2 text-base sm:text-lg text-[var(--color-fg)] font-medium">
            {nextLabel}
          </p>
          <p className="mt-1 text-xs text-[var(--color-fg-muted)]">
            {nextType ? subtestPreview(nextType) : ""}
          </p>
        </div>
      )}

      {/*
        Sticky-bottom continue button so it stays visible even when the
        content above pushes the natural button position past the fold.
        On taller viewports it still appears below the "Next up" card with
        normal flow spacing because the sticky offset is bottom: 0.
      */}
      <div className="sticky bottom-0 mt-6 -mx-4 sm:mx-0 px-4 sm:px-0 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 bg-gradient-to-t from-[var(--color-bg)] via-[var(--color-bg)] to-transparent text-center">
        <button
          onClick={onAdvance}
          autoFocus
          className="inline-flex items-center justify-center rounded-md bg-[var(--color-accent)] px-6 py-3 text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent-strong)] transition-colors w-full sm:w-auto"
        >
          {isLast ? "See results →" : `Continue → (${secondsLeft})`}
        </button>
      </div>
    </div>
  );
}

const ENCOURAGEMENTS = [
  "Nice work.",
  "Onward.",
  "Keep going.",
  "You're past halfway.",
  "Last stretch.",
];

function pickEncouragement(idx: number): string {
  return ENCOURAGEMENTS[Math.min(idx, ENCOURAGEMENTS.length - 1)] ?? "Onward.";
}

function subtestPreview(type: import("@prisma/client").SubtestType): string {
  switch (type) {
    case "MATRIX":
      return "Pattern completion. About 25 minutes.";
    case "SPATIAL":
      return "Paper folding and shape rotation. About 10 minutes.";
    case "NUMERICAL":
      return "Number-series completion. About 12 minutes.";
    case "VERBAL":
      return "Analogies and odd-one-out. About 10 minutes.";
    case "WORKING_MEMORY":
      return "Digit span and a short n-back task. About 8 minutes.";
    case "PROCESSING_SPEED":
      return "Symbol matching, 90 seconds. The fast finish.";
  }
}
