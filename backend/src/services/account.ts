import type { Quest, Submission, User } from "@prisma/client";
import {
  canTakeQuest,
  computeReputation,
  effectiveStreak,
  formatPi,
  levelForReputation,
  nextStreak,
  parseCategory,
  parsePi,
  type PublicUser,
  type QuestCategory,
  type QuestView,
  type Role,
  type SubStatus,
} from "@piprobe/shared";
import { prisma } from "../db.js";
import { HttpError } from "../errors.js";
import { textMoney } from "../money.js";
import { apiKeyReady, asPiNetwork } from "../pi/credentials.js";

const OCCUPYING: SubStatus[] = ["PENDING", "APPROVED", "AUTO_APPROVED", "FLAGGED"];

export function toPublicUser(user: User, now = new Date()): PublicUser {
  return {
    id: user.id,
    piUsername: user.piUsername,
    role: user.role as Role[],
    reputation: user.reputation,
    level: user.level,
    streak: effectiveStreak(user.streak, user.lastActiveAt, now),
  };
}

function sumMoney(amounts: string[]): string {
  return formatPi(amounts.reduce((total, amount) => total + parsePi(amount), 0n));
}

export async function myActivity(userId: string) {
  const [quests, payouts] = await Promise.all([
    prisma.quest.findMany({
      where: {
        developerId: userId,
        OR: [{ status: { in: ["FUNDED", "ACTIVE", "CLOSED"] } }, { status: "FUNDING", paymentId: { not: null } }],
      },
      select: { id: true, title: true, status: true, totalFunded: true, createdAt: true, app: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.payout.findMany({
      where: { userId },
      select: {
        id: true,
        amount: true,
        status: true,
        createdAt: true,
        submission: { select: { quest: { select: { id: true, title: true, app: { select: { name: true } } } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);
  const funded = quests.map((quest) => ({
    id: quest.id,
    questId: quest.id,
    title: quest.title,
    appId: quest.app.id,
    appName: quest.app.name,
    amount: textMoney(quest.totalFunded),
    status: quest.status,
    createdAt: quest.createdAt.toISOString(),
  }));
  const payments = payouts.map((payout) => ({
    id: payout.id,
    questId: payout.submission.quest.id,
    title: payout.submission.quest.title,
    appName: payout.submission.quest.app.name,
    amount: textMoney(payout.amount),
    status: payout.status,
    createdAt: payout.createdAt.toISOString(),
  }));
  return {
    funded,
    fundedTotal: sumMoney(funded.map((row) => row.amount)),
    payments,
    receivedTotal: sumMoney(payments.filter((row) => row.status === "COMPLETED").map((row) => row.amount)),
  };
}

export async function requireDbUser(userId: string | null): Promise<User> {
  if (!userId) throw new HttpError(401, "Sign in to continue");
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new HttpError(401, "Sign in to continue");
  return user;
}

export async function addRole(user: User, role: Role): Promise<User> {
  if (user.role.includes(role)) return user;
  return prisma.user.update({ where: { id: user.id }, data: { role: [...user.role, role] } });
}

export async function recomputeReputation(testerId: string, approvedAt?: Date): Promise<void> {
  const rows = await prisma.submission.findMany({
    where: { testerId },
    select: { status: true, rating: true },
  });
  let approved = 0;
  let rejected = 0;
  let ratingSum = 0;
  let ratingCount = 0;
  for (const row of rows) {
    if (row.status === "APPROVED" || row.status === "AUTO_APPROVED") {
      approved += 1;
      ratingSum += row.rating;
      ratingCount += 1;
    } else if (row.status === "REJECTED") {
      rejected += 1;
    }
  }
  const user = await prisma.user.findUnique({ where: { id: testerId } });
  if (!user) return;
  const reputation = computeReputation({ approved, rejected, ratingSum, ratingCount });
  const level = levelForReputation(reputation);
  const streak = approvedAt ? nextStreak({ streak: user.streak, lastActiveAt: user.lastActiveAt }, approvedAt) : null;
  await prisma.user.update({
    where: { id: testerId },
    data: {
      reputation,
      level,
      streak: streak ? streak.streak : user.streak,
      lastActiveAt: streak ? streak.lastActiveAt : user.lastActiveAt,
    },
  });
}

export async function slotsTaken(questId: string): Promise<number> {
  return prisma.submission.count({ where: { questId, status: { in: OCCUPYING } } });
}

type QuestRow = Quest & { app: { name: string; url: string }; developer: { piUsername: string } };

export async function toQuestView(quest: QuestRow): Promise<QuestView> {
  return {
    id: quest.id,
    appId: quest.appId,
    appName: quest.app.name,
    appUrl: quest.app.url,
    developerId: quest.developerId,
    developerUsername: quest.developer.piUsername,
    title: quest.title,
    instructions: quest.instructions,
    category: parseCategory(quest.category) as QuestCategory,
    slots: quest.slots,
    slotsTaken: await slotsTaken(quest.id),
    rewardPerSlot: textMoney(quest.rewardPerSlot),
    totalFunded: textMoney(quest.totalFunded),
    platformFee: textMoney(quest.platformFee),
    status: quest.status,
    network: asPiNetwork(quest.network),
    fundingConfigured: apiKeyReady(asPiNetwork(quest.network)),
    deadline: quest.deadline.toISOString(),
    createdAt: quest.createdAt.toISOString(),
  };
}

export function assertCanTest(user: User, rewardPerSlot: { toString(): string }): void {
  if (!canTakeQuest(user.level, textMoney(rewardPerSlot))) {
    throw new HttpError(403, "Your level cannot take a quest at this reward yet");
  }
}

export async function decayStreaks(now = new Date()): Promise<number> {
  const users = await prisma.user.findMany({ where: { streak: { gt: 0 }, lastActiveAt: { not: null } } });
  let cleared = 0;
  for (const user of users) {
    if (effectiveStreak(user.streak, user.lastActiveAt, now) === 0) {
      await prisma.user.update({ where: { id: user.id }, data: { streak: 0 } });
      cleared += 1;
    }
  }
  return cleared;
}
