import { SUBTEST_ORDER, SUBTEST_CONFIG } from "@/lib/assessment/config";
import type { SubtestType } from "@prisma/client";

export function StepIndicator({
  currentIndex,
}: {
  currentIndex: number;
}) {
  return (
    <div
      className="flex items-center gap-1.5"
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={SUBTEST_ORDER.length}
      aria-valuenow={currentIndex + 1}
      aria-label="Assessment progress"
    >
      {SUBTEST_ORDER.map((t: SubtestType, i: number) => {
        const isPast = i < currentIndex;
        const isCurrent = i === currentIndex;
        return (
          <div
            key={t}
            title={SUBTEST_CONFIG[t].label}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              isCurrent
                ? "w-8 bg-[var(--color-accent)]"
                : isPast
                ? "w-3 bg-[var(--color-accent-muted)]"
                : "w-3 bg-[var(--color-border)]"
            }`}
          />
        );
      })}
    </div>
  );
}
