"use client";

import { useEffect, useState } from "react";

export function Timer({ endAt }: { endAt: number }) {
  const [remainingMs, setRemainingMs] = useState(() =>
    Math.max(0, endAt - Date.now()),
  );

  useEffect(() => {
    const id = setInterval(() => {
      setRemainingMs(Math.max(0, endAt - Date.now()));
    }, 250);
    return () => clearInterval(id);
  }, [endAt]);

  const totalSec = Math.floor(remainingMs / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  const urgent = remainingMs < 60_000;

  return (
    <span
      className={`tabular-nums font-mono text-sm ${
        urgent ? "text-[var(--color-warning)]" : "text-[var(--color-fg-muted)]"
      }`}
      aria-live="polite"
    >
      {m}:{s.toString().padStart(2, "0")}
    </span>
  );
}
