export const FREE_CHAT_MODELS = [
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "recursive/flint-v1.1:free",
  "google/gemma-4-31b-it:free",
  "nvidia/nemotron-3.5-lightning:free",
  "liquid/lfm-3-1.7b:free",
  "meta/muse-ember-1.1:free",
] as const;

export const OPENROUTER_FALLBACK = "openrouter/free";

export function modelOrder(seed: string): string[] {
  let hash = 0;
  for (const char of seed) {
    hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  }
  const start = hash % FREE_CHAT_MODELS.length;
  const rotated = [...FREE_CHAT_MODELS.slice(start), ...FREE_CHAT_MODELS.slice(0, start)];
  return [...rotated, OPENROUTER_FALLBACK];
}

export const QUEST_CATEGORIES = ["general", "onboarding", "payments", "ux", "bugs"] as const;
export type QuestCategory = (typeof QUEST_CATEGORIES)[number];

export function parseCategory(value: string): QuestCategory {
  switch (value) {
    case "general":
    case "onboarding":
    case "payments":
    case "ux":
    case "bugs":
      return value;
    default:
      return "general";
  }
}

export function questKindLabel(value: QuestCategory): string {
  switch (value) {
    case "general":
      return "General";
    case "onboarding":
      return "Onboarding";
    case "payments":
      return "Payments";
    case "ux":
      return "UX";
    case "bugs":
      return "Bugs";
    default: {
      const unreachable: never = value;
      return unreachable;
    }
  }
}
