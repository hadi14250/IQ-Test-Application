import { notFound, redirect } from "next/navigation";
import { SubtestType } from "@prisma/client";
import { db } from "@/lib/db";
import { SUBTEST_CONFIG, SUBTEST_ORDER } from "@/lib/assessment/config";
import SubtestRunner from "@/components/assessment/SubtestRunner";
import SubtestPlaceholder from "@/components/assessment/SubtestPlaceholder";

const IMPLEMENTED: ReadonlySet<SubtestType> = new Set([
  SubtestType.MATRIX,
  SubtestType.SPATIAL,
  SubtestType.NUMERICAL,
  SubtestType.VERBAL,
  SubtestType.WORKING_MEMORY,
  SubtestType.PROCESSING_SPEED,
]);

export default async function SubtestRunPage({
  params,
}: {
  params: Promise<{ attemptId: string; subtestIndex: string }>;
}) {
  const { attemptId, subtestIndex } = await params;
  const idx = Number.parseInt(subtestIndex, 10);
  if (!Number.isInteger(idx) || idx < 0 || idx >= SUBTEST_ORDER.length) {
    notFound();
  }
  const subtestType = SUBTEST_ORDER[idx]!;
  const config = SUBTEST_CONFIG[subtestType];

  const attempt = await db.testAttempt.findUnique({
    where: { id: attemptId },
    select: { id: true, status: true },
  });
  if (!attempt) notFound();
  if (attempt.status === "COMPLETED") {
    redirect(`/results/${attemptId}`);
  }

  if (!IMPLEMENTED.has(subtestType)) {
    return (
      <SubtestPlaceholder
        attemptId={attemptId}
        subtestIndex={idx}
        label={config.label}
        totalSubtests={SUBTEST_ORDER.length}
      />
    );
  }

  return (
    <SubtestRunner
      attemptId={attemptId}
      subtestType={subtestType}
      subtestIndex={idx}
      label={config.label}
      durationSec={config.durationSec}
      totalSubtests={SUBTEST_ORDER.length}
    />
  );
}
