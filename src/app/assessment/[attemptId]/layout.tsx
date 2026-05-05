import { hatchDefsSVG } from "@/lib/assessment/subtests/matrix";
import { db } from "@/lib/db";
import { AntiCheatShell } from "@/components/assessment/AntiCheatShell";
import { notFound } from "next/navigation";

// The assessment layout is intentionally chrome-free: no nav, no logo,
// no footer. Just the runtime. SVG hatch pattern defs are injected once
// here so any matrix tile that references url(#hatch-…) renders correctly.

export default async function AssessmentLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;
  const attempt = await db.testAttempt.findUnique({
    where: { id: attemptId },
    select: { id: true, userId: true },
  });
  if (!attempt) notFound();
  const isGuest = attempt.userId === null;

  return (
    <div className="min-h-screen bg-[var(--color-bg)]">
      <div dangerouslySetInnerHTML={{ __html: hatchDefsSVG() }} />
      <AntiCheatShell attemptId={attemptId} isGuest={isGuest}>
        {children}
      </AntiCheatShell>
    </div>
  );
}
