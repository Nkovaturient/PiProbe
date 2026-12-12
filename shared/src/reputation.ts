import { parsePi } from "./money";

export type ReputationStats = {
  approved: number;
  rejected: number;
  ratingSum: number;
  ratingCount: number;
};

export function computeReputation(stats: ReputationStats): number {
  const avg = stats.ratingCount === 0 ? 0 : stats.ratingSum / stats.ratingCount;
  return Math.round(stats.approved - 2 * stats.rejected + avg * 5);
}

export function levelForReputation(reputation: number): number {
  if (reputation >= 30) return 3;
  if (reputation >= 10) return 2;
  return 1;
}

export function maxRewardForLevel(level: number): string | null {
  if (level <= 1) return "0.5";
  if (level === 2) return "2";
  return null;
}

export function canTakeQuest(level: number, rewardPerSlot: string): boolean {
  const cap = maxRewardForLevel(level);
  if (cap === null) return true;
  return parsePi(rewardPerSlot) <= parsePi(cap);
}

export function utcDay(date: Date): number {
  return Math.floor(date.getTime() / 86_400_000);
}

export function nextStreak(
  prev: { streak: number; lastActiveAt: Date | null },
  approvedAt: Date,
): { streak: number; lastActiveAt: Date } {
  if (!prev.lastActiveAt) {
    return { streak: 1, lastActiveAt: approvedAt };
  }
  const diff = utcDay(approvedAt) - utcDay(prev.lastActiveAt);
  if (diff <= 0) {
    return { streak: prev.streak, lastActiveAt: prev.lastActiveAt };
  }
  if (diff === 1) {
    return { streak: prev.streak + 1, lastActiveAt: approvedAt };
  }
  return { streak: 1, lastActiveAt: approvedAt };
}

export function effectiveStreak(streak: number, lastActiveAt: Date | null, now: Date): number {
  if (!lastActiveAt || streak <= 0) return 0;
  const diff = utcDay(now) - utcDay(lastActiveAt);
  if (diff <= 1) return streak;
  return 0;
}
