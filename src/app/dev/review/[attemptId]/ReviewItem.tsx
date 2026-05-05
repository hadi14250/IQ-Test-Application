"use client";

import { useState } from "react";

interface Response {
  id: string;
  servedAt: string;
  answeredAt: string | null;
  difficultyB: number;
  userAnswer: unknown;
  isCorrect: boolean | null;
  timedOut: boolean;
  snapshot: unknown;
}

export function ReviewItem({
  index,
  response,
}: {
  index: number;
  response: Response;
}) {
  const [expanded, setExpanded] = useState(false);
  const snap = response.snapshot as { kind?: string };
  const kind = snap?.kind ?? "UNKNOWN";

  const correct = response.isCorrect === true;
  const wrong = response.isCorrect === false && !response.timedOut;
  const timedOut = response.timedOut;

  const elapsed =
    response.answeredAt && response.servedAt
      ? Math.round(
          (new Date(response.answeredAt).getTime() -
            new Date(response.servedAt).getTime()) /
            100,
        ) / 10
      : null;

  return (
    <div className="px-4 py-3">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between gap-3 text-left"
      >
        <div className="flex items-center gap-3">
          <span
            className={`inline-block w-2.5 h-2.5 rounded-sm ${
              correct
                ? "bg-[var(--color-success)]"
                : timedOut
                ? "bg-[var(--color-warning)]"
                : wrong
                ? "bg-[var(--color-danger)]"
                : "bg-[var(--color-border)]"
            }`}
          />
          <span className="text-sm font-mono text-[var(--color-fg-muted)] tabular-nums">
            #{index}
          </span>
          <span className="text-sm text-[var(--color-fg)]">{kind}</span>
        </div>
        <div className="flex items-center gap-3 text-xs font-mono text-[var(--color-fg-subtle)]">
          {elapsed !== null && <span>{elapsed}s</span>}
          <span>b={response.difficultyB.toFixed(2)}</span>
          <span className="text-[var(--color-fg-muted)]">
            {expanded ? "▾" : "▸"}
          </span>
        </div>
      </button>
      {expanded && (
        <div className="mt-3 pl-5">
          <RenderSnapshot snapshot={response.snapshot} response={response} />
        </div>
      )}
    </div>
  );
}

function RenderSnapshot({
  snapshot,
  response,
}: {
  snapshot: unknown;
  response: Response;
}) {
  const snap = snapshot as { kind?: string } & Record<string, unknown>;
  switch (snap?.kind) {
    case "MATRIX":
      return <MatrixReview snap={snap as never} response={response} />;
    case "NUMERICAL":
      return <NumericalReview snap={snap as never} response={response} />;
    case "VERBAL":
      return <VerbalReview snap={snap as never} response={response} />;
    case "PAPER_FOLDING":
    case "MENTAL_ROTATION":
      return <SpatialReview snap={snap as never} response={response} />;
    case "DIGIT_SPAN":
      return <DigitSpanReview snap={snap as never} response={response} />;
    case "NBACK":
      return <NBackReview snap={snap as never} response={response} />;
    case "SYMBOL_MATCHING":
      return <SymbolReview snap={snap as never} response={response} />;
    default:
      return (
        <pre className="text-xs text-[var(--color-fg-muted)] overflow-x-auto bg-[var(--color-bg-elevated)] p-3 rounded">
          {JSON.stringify(snapshot, null, 2)}
        </pre>
      );
  }
}

interface OptionTileProps {
  index: number;
  isUser: boolean;
  isCorrect: boolean;
  children: React.ReactNode;
}

function OptionTile({ index, isUser, isCorrect, children }: OptionTileProps) {
  const status = isCorrect
    ? "border-[var(--color-success)]"
    : isUser
    ? "border-[var(--color-danger)]"
    : "border-[var(--color-border)] opacity-60";
  const tag = isCorrect ? "✓ correct" : isUser ? "✗ your answer" : null;
  return (
    <div className={`relative rounded-md border p-2 ${status}`}>
      {tag && (
        <span
          className={`absolute -top-2 left-2 text-[10px] font-mono px-1 bg-[var(--color-bg)] ${
            isCorrect ? "text-[var(--color-success)]" : "text-[var(--color-danger)]"
          }`}
        >
          {tag}
        </span>
      )}
      <div className="aspect-square flex items-center justify-center">
        {children}
      </div>
      <p className="mt-1 text-[10px] text-center font-mono text-[var(--color-fg-subtle)]">
        opt {index}
      </p>
    </div>
  );
}

// ─── per-kind renderers ─────────────────────────────────────────────────────

function MatrixReview({
  snap,
  response,
}: {
  snap: {
    gridSvg: string;
    optionSvgs: string[];
    correctIndex: number;
    seed: string;
    tier: number;
  };
  response: Response;
}) {
  const userIdx =
    typeof response.userAnswer === "number" ? response.userAnswer : -1;
  return (
    <div>
      <p className="text-[10px] font-mono text-[var(--color-fg-subtle)] mb-2">
        seed={snap.seed} · tier={snap.tier}
      </p>
      <div
        className="max-w-xs"
        dangerouslySetInnerHTML={{ __html: snap.gridSvg }}
      />
      <div className="mt-3 grid grid-cols-4 gap-2">
        {snap.optionSvgs.map((svg, i) => (
          <OptionTile
            key={i}
            index={i}
            isUser={i === userIdx}
            isCorrect={i === snap.correctIndex}
          >
            <div
              className="w-full"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          </OptionTile>
        ))}
      </div>
    </div>
  );
}

function NumericalReview({
  snap,
  response,
}: {
  snap: {
    visible: number[];
    options: number[];
    correctIndex: number;
    seed: string;
    tier: number;
  };
  response: Response;
}) {
  const userIdx =
    typeof response.userAnswer === "number" ? response.userAnswer : -1;
  return (
    <div>
      <p className="text-[10px] font-mono text-[var(--color-fg-subtle)] mb-2">
        seed={snap.seed} · tier={snap.tier}
      </p>
      <div className="font-mono text-lg text-[var(--color-fg)] tabular-nums mb-3">
        {snap.visible.join(", ")}, ?
      </div>
      <div className="grid grid-cols-3 gap-2">
        {snap.options.map((opt, i) => (
          <OptionTile
            key={i}
            index={i}
            isUser={i === userIdx}
            isCorrect={i === snap.correctIndex}
          >
            <span className="font-mono text-base">{opt}</span>
          </OptionTile>
        ))}
      </div>
    </div>
  );
}

function VerbalReview({
  snap,
  response,
}: {
  snap: {
    stem: string;
    options: string[];
    correctIndex: number;
    bankItemId: string;
    subtype: string;
  };
  response: Response;
}) {
  const userIdx =
    typeof response.userAnswer === "number" ? response.userAnswer : -1;
  return (
    <div>
      <p className="text-[10px] font-mono text-[var(--color-fg-subtle)] mb-2">
        bankItemId={snap.bankItemId} · {snap.subtype}
      </p>
      <p className="text-sm text-[var(--color-fg)] mb-3">{snap.stem}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {snap.options.map((opt, i) => (
          <OptionTile
            key={i}
            index={i}
            isUser={i === userIdx}
            isCorrect={i === snap.correctIndex}
          >
            <span className="text-sm">{opt}</span>
          </OptionTile>
        ))}
      </div>
    </div>
  );
}

function SpatialReview({
  snap,
  response,
}: {
  snap: {
    promptSvg?: string;
    referenceSvg?: string;
    optionSvgs: string[];
    correctIndex: number;
    seed: string;
    tier: number;
    kind: "PAPER_FOLDING" | "MENTAL_ROTATION";
  };
  response: Response;
}) {
  const userIdx =
    typeof response.userAnswer === "number" ? response.userAnswer : -1;
  const promptHtml = snap.promptSvg ?? snap.referenceSvg ?? "";
  return (
    <div>
      <p className="text-[10px] font-mono text-[var(--color-fg-subtle)] mb-2">
        seed={snap.seed} · tier={snap.tier}
      </p>
      <div
        className="max-w-[140px] mb-3"
        dangerouslySetInnerHTML={{ __html: promptHtml }}
      />
      <div className="grid grid-cols-4 gap-2">
        {snap.optionSvgs.map((svg, i) => (
          <OptionTile
            key={i}
            index={i}
            isUser={i === userIdx}
            isCorrect={i === snap.correctIndex}
          >
            <div
              className="w-full"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          </OptionTile>
        ))}
      </div>
    </div>
  );
}

function DigitSpanReview({
  snap,
  response,
}: {
  snap: {
    digits: number[];
    direction: "FORWARD" | "BACKWARD";
    length: number;
    seed: string;
  };
  response: Response;
}) {
  const expected =
    snap.direction === "FORWARD" ? snap.digits : [...snap.digits].reverse();
  const user = Array.isArray(response.userAnswer)
    ? (response.userAnswer as number[])
    : [];
  return (
    <div className="font-mono text-sm space-y-2">
      <p className="text-[10px] text-[var(--color-fg-subtle)]">
        len={snap.length} · {snap.direction}
      </p>
      <p>
        <span className="text-[var(--color-fg-subtle)]">shown:</span>{" "}
        {snap.digits.join(" ")}
      </p>
      <p>
        <span className="text-[var(--color-fg-subtle)]">expected:</span>{" "}
        {expected.join(" ")}
      </p>
      <p>
        <span className="text-[var(--color-fg-subtle)]">you typed:</span>{" "}
        <span
          className={
            response.isCorrect
              ? "text-[var(--color-success)]"
              : "text-[var(--color-danger)]"
          }
        >
          {user.join(" ") || "—"}
        </span>
      </p>
    </div>
  );
}

function NBackReview({
  snap,
  response,
}: {
  snap: { stimuli: string[]; targets: boolean[]; level: number; seed: string };
  response: Response;
}) {
  const userObj = response.userAnswer as { pressedIndices?: number[] } | null;
  const pressed = new Set(userObj?.pressedIndices ?? []);
  return (
    <div className="font-mono text-xs">
      <p className="text-[10px] text-[var(--color-fg-subtle)] mb-2">
        level={snap.level} · {snap.stimuli.length} stimuli
      </p>
      <div className="grid grid-cols-12 gap-1">
        {snap.stimuli.map((s, i) => {
          const isTarget = snap.targets[i];
          const wasPressed = pressed.has(i);
          const right = (isTarget && wasPressed) || (!isTarget && !wasPressed);
          return (
            <div
              key={i}
              className={`aspect-square flex flex-col items-center justify-center rounded text-xs ${
                right
                  ? "bg-[var(--color-success)]/20 text-[var(--color-success)]"
                  : "bg-[var(--color-danger)]/20 text-[var(--color-danger)]"
              }`}
              title={`#${i} ${s} target=${isTarget} pressed=${wasPressed}`}
            >
              <span>{s}</span>
              <span className="text-[8px] opacity-60">
                {isTarget ? "T" : ""}
                {wasPressed ? "P" : ""}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SymbolReview({
  snap,
  response,
}: {
  snap: {
    keyByDigit: string[];
    pairs: Array<{ digit: number; symbol: string; isMatch: boolean }>;
    seed: string;
  };
  response: Response;
}) {
  const userObj = response.userAnswer as { decisions?: unknown[] } | null;
  const decisions = userObj?.decisions ?? [];
  const attempted = decisions.filter((d) => d === true || d === false).length;
  const correct = decisions.reduce<number>((n, d, i) => {
    if (d === undefined || d === null) return n;
    return d === snap.pairs[i]?.isMatch ? n + 1 : n;
  }, 0);
  return (
    <div className="font-mono text-xs space-y-2">
      <p className="text-[10px] text-[var(--color-fg-subtle)]">
        attempted={attempted} · correct={correct} · raw={correct - (attempted - correct)}
      </p>
      <div className="flex gap-1 flex-wrap">
        {snap.keyByDigit.map((s, i) => (
          <span
            key={i}
            className="inline-flex flex-col items-center justify-center w-8 h-10 rounded border border-[var(--color-border)] text-xs"
          >
            <span className="text-[var(--color-fg)]">{i + 1}</span>
            <span className="text-[var(--color-accent)]">{s}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
