"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface AntiCheatShellProps {
  attemptId: string;
  /** Treat the user as a guest? Skip three-strike invalidation if so. */
  isGuest: boolean;
  children: React.ReactNode;
}

type EventKind =
  | "FULLSCREEN_EXIT"
  | "FULLSCREEN_REENTER"
  | "TAB_BLUR"
  | "TAB_FOCUS"
  | "PASTE_BLOCKED"
  | "CONTEXT_MENU_BLOCKED";

const STRIKE_LIMIT = 3;
// Mobile gets one extra free strike per Q5/§6.5 — phones are interrupt-prone.
const MOBILE_BONUS = 1;

function isTouchDevice(): boolean {
  if (typeof window === "undefined") return false;
  return matchMedia("(pointer: coarse)").matches;
}

function fullscreenSupported(): boolean {
  if (typeof document === "undefined") return false;
  // iOS Safari: requestFullscreen exists on Element but throws or rejects.
  return typeof document.documentElement.requestFullscreen === "function";
}

export function AntiCheatShell({
  attemptId,
  isGuest,
  children,
}: AntiCheatShellProps) {
  const [strikes, setStrikes] = useState(0);
  const [showWarning, setShowWarning] = useState<{
    kind: "fullscreen" | "blur";
    n: number;
  } | null>(null);
  const [needsFullscreen, setNeedsFullscreen] = useState(false);
  const mobile = useRef<boolean>(false);

  useEffect(() => {
    mobile.current = isTouchDevice();
  }, []);

  const postEvent = useCallback(
    (kind: EventKind, meta?: Record<string, unknown>) => {
      void fetch(`/api/attempts/${attemptId}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, meta }),
        keepalive: true,
      }).catch(() => {});
    },
    [attemptId],
  );

  const handleStrike = useCallback(
    (kind: "fullscreen" | "blur") => {
      setStrikes((s) => {
        const limit = STRIKE_LIMIT + (mobile.current ? MOBILE_BONUS : 0);
        const next = s + 1;
        // Show a warning whenever a strike fires (regardless of guest status).
        setShowWarning({ kind, n: next });
        if (next >= limit && !isGuest) {
          // Notify the server; the finalize step will mark it flagged via
          // the event counters being above thresholds. Keep it client-soft —
          // we don't yank the test out from under them.
        }
        return next;
      });
    },
    [isGuest],
  );

  // ─── Fullscreen ─────────────────────────────────────────────────────────
  const requestFs = useCallback(async () => {
    if (!fullscreenSupported()) {
      setNeedsFullscreen(false);
      return;
    }
    try {
      await document.documentElement.requestFullscreen();
      setNeedsFullscreen(false);
    } catch {
      // iOS Safari: silently degrade.
      setNeedsFullscreen(false);
    }
  }, []);

  useEffect(() => {
    if (!fullscreenSupported()) return;
    if (mobile.current) return; // mobile uses blur detection only
    setNeedsFullscreen(true);

    const onChange = () => {
      const inFs = document.fullscreenElement !== null;
      if (inFs) {
        postEvent("FULLSCREEN_REENTER");
      } else {
        postEvent("FULLSCREEN_EXIT");
        handleStrike("fullscreen");
        setNeedsFullscreen(true);
      }
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, [handleStrike, postEvent]);

  // ─── Visibility / blur ──────────────────────────────────────────────────
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        postEvent("TAB_BLUR");
        handleStrike("blur");
      } else {
        postEvent("TAB_FOCUS");
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [handleStrike, postEvent]);

  // ─── Paste / context menu ────────────────────────────────────────────────
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      e.preventDefault();
      postEvent("PASTE_BLOCKED");
    };
    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      postEvent("CONTEXT_MENU_BLOCKED");
    };
    window.addEventListener("paste", onPaste);
    window.addEventListener("contextmenu", onContextMenu);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("contextmenu", onContextMenu);
    };
  }, [postEvent]);

  // ─── UI ─────────────────────────────────────────────────────────────────
  return (
    <>
      {children}
      {needsFullscreen && (
        <Modal>
          <h2 className="text-xl font-medium">Enter fullscreen to continue</h2>
          <p className="mt-3 text-sm text-[var(--color-fg-muted)]">
            Cogniva runs in fullscreen on desktop to keep the test environment
            consistent. You can exit at any time, but doing so repeatedly will
            flag your attempt.
          </p>
          <button
            onClick={requestFs}
            className="mt-6 rounded-md bg-[var(--color-accent)] px-5 py-3 text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent-strong)]"
          >
            Enter fullscreen
          </button>
        </Modal>
      )}
      {showWarning && (
        <Modal>
          <h2 className="text-xl font-medium">
            {showWarning.kind === "fullscreen"
              ? "You exited fullscreen."
              : "You switched away from the test."}
          </h2>
          <p className="mt-3 text-sm text-[var(--color-fg-muted)]">
            Strike {showWarning.n} of {STRIKE_LIMIT + (mobile.current ? MOBILE_BONUS : 0)}.
            Repeated interruptions will flag your attempt — your score will still
            be shown, but it will be watermarked &ldquo;unverified.&rdquo;
          </p>
          <button
            onClick={() => setShowWarning(null)}
            className="mt-6 rounded-md bg-[var(--color-accent)] px-5 py-3 text-sm font-medium text-[var(--color-bg)] hover:bg-[var(--color-accent-strong)]"
          >
            Continue
          </button>
        </Modal>
      )}
    </>
  );
}

function Modal({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-6 bg-[var(--color-bg-overlay)] backdrop-blur-md">
      <div className="max-w-md w-full bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-lg p-6">
        {children}
      </div>
    </div>
  );
}
