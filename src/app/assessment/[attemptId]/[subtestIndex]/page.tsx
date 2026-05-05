import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { SUBTEST_CONFIG, SUBTEST_ORDER } from "@/lib/assessment/config";
import { buildIntro } from "@/lib/assessment/practice";
import SubtestIntro from "@/components/assessment/SubtestIntro";

export default async function SubtestIntroPage({
  params,
}: {
  params: Promise<{ attemptId: string; subtestIndex: string }>;
}) {
  const { attemptId, subtestIndex } = await params;
  const idx = Number.parseInt(subtestIndex, 10);
  if (!Number.isInteger(idx) || idx < 0 || idx >= SUBTEST_ORDER.length) {
    notFound();
  }
  const type = SUBTEST_ORDER[idx]!;
  const cfg = SUBTEST_CONFIG[type];

  const attempt = await db.testAttempt.findUnique({
    where: { id: attemptId },
    select: { id: true },
  });
  if (!attempt) notFound();

  const intro = buildIntro(type);

  return (
    <SubtestIntro
      attemptId={attemptId}
      subtestIndex={idx}
      totalSubtests={SUBTEST_ORDER.length}
      label={cfg.label}
      durationSec={cfg.durationSec}
      maxItems={cfg.maxItems}
      rules={intro.rules}
      practice={intro.practice}
    />
  );
}
