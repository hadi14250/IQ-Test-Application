// Verbal subtest server adapter — pulls from QuestionBankItem.

import { SubtestType, type QuestionBankItem } from "@prisma/client";
import { db } from "@/lib/db";
import { selectNextItem, type ItemRef } from "@/lib/cat";
import type { VerbalSnapshot } from "../itemSnapshot";

interface VerbalContent {
  stem: string;
  options: string[];
}

interface VerbalCorrect {
  correctIndex: number;
}

export interface ServedVerbalItem {
  snapshot: VerbalSnapshot;
  difficultyB: number;
  bankItemId: string;
}

export async function generateNextVerbalItem(
  theta: number,
  alreadyAskedBankItemIds: Set<string>,
  locale = "en",
): Promise<ServedVerbalItem | null> {
  const bank = await db.questionBankItem.findMany({
    where: { domain: SubtestType.VERBAL, locale, active: true },
  });
  if (bank.length === 0) return null;

  const pool: ItemRef<QuestionBankItem>[] = bank
    .filter((b) => !alreadyAskedBankItemIds.has(b.id))
    .map((b) => ({ id: b.id, b: b.difficultyB, payload: b }));
  const chosen = selectNextItem(theta, pool, new Set(), {
    epsilon: 0.15,
    kRandom: 4,
  });
  if (!chosen) return null;
  const item = chosen.payload;
  const content = item.content as unknown as VerbalContent;
  const correct = item.correctAnswer as unknown as VerbalCorrect;

  const snap: VerbalSnapshot = {
    kind: "VERBAL",
    bankItemId: item.id,
    subtype: item.subtype as "ANALOGY" | "ODD_ONE_OUT",
    stem: content.stem,
    options: content.options,
    correctIndex: correct.correctIndex,
    difficultyB: item.difficultyB,
    locale,
  };
  return { snapshot: snap, difficultyB: item.difficultyB, bankItemId: item.id };
}

export function gradeVerbalAnswer(
  snapshot: VerbalSnapshot,
  userAnswerIndex: number | null,
): 0 | 1 {
  if (userAnswerIndex === null) return 0;
  return userAnswerIndex === snapshot.correctIndex ? 1 : 0;
}
