// Cogniva DB seed.
//
// Phase 1 seeds the hand-authored question bank. Procedural subtests don't
// need seeding. Idempotent — re-running upserts items by their hash.
//
// Run: pnpm db:seed

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { PrismaClient, SubtestType } from "@prisma/client";

const db = new PrismaClient();

interface VerbalSeed {
  subtype: "ANALOGY" | "ODD_ONE_OUT";
  stem: string;
  options: string[];
  correctIndex: number;
  difficultyB: number;
}

function stableId(domain: SubtestType, payload: unknown): string {
  return createHash("sha1")
    .update(domain + ":" + JSON.stringify(payload))
    .digest("hex")
    .slice(0, 24);
}

async function seedVerbal() {
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const path = join(__dirname, "../src/content/questionBank/verbal.en.json");
  const raw = readFileSync(path, "utf8");
  const items = JSON.parse(raw) as VerbalSeed[];

  for (const item of items) {
    const id = stableId(SubtestType.VERBAL, item);
    await db.questionBankItem.upsert({
      where: { id },
      create: {
        id,
        domain: SubtestType.VERBAL,
        subtype: item.subtype,
        locale: "en",
        content: { stem: item.stem, options: item.options },
        correctAnswer: { correctIndex: item.correctIndex },
        distractors: { distractors: item.options.filter((_, i) => i !== item.correctIndex) },
        difficultyB: item.difficultyB,
        active: true,
      },
      update: {
        content: { stem: item.stem, options: item.options },
        correctAnswer: { correctIndex: item.correctIndex },
        difficultyB: item.difficultyB,
      },
    });
  }
  return items.length;
}

async function main() {
  const verbalCount = await seedVerbal();
  console.log(`Seeded ${verbalCount} verbal items.`);
  // Paper folding seed lands with the spatial milestone.
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
