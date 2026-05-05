function envFlag(key: string, fallback = false): boolean {
  const raw = process.env[key];
  if (raw === undefined) return fallback;
  return raw === "true" || raw === "1";
}

export const flags = {
  aiQuestionGeneration: envFlag("AI_QUESTION_GENERATION", false),
} as const;

export type FeatureFlags = typeof flags;
