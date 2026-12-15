import { Prisma } from "@prisma/client";
import type { User } from "@prisma/client";
import { AUTO_APPROVE_MS, assessSubmission, submissionHash, type SubStatus } from "@piprobe/shared";
import { prisma } from "../db.js";
import { textMoney } from "../money.js";
import { HttpError } from "../errors.js";
import { closeQuest } from "./funding.js";
import { paySubmission } from "./payouts.js";
import { assertCanTest, recomputeReputation, slotsTaken } from "./account.js";

export async function submitQuest(
  user: User,
  questId: string,
  draft: { stepsDone: string; issuesFound: string; rating: number; freeText: string },
) {
  const quest = await prisma.quest.findUnique({ where: { id: questId } });
  if (!quest || quest.status !== "ACTIVE") throw new HttpError(409, "This quest is not open");
  if (quest.deadline.getTime() < Date.now()) throw new HttpError(409, "This quest is past its deadline");
  if (quest.developerId === user.id) throw new HttpError(403, "You cannot test your own quest");
  assertCanTest(user, quest.rewardPerSlot);
  if ((await slotsTaken(questId)) >= quest.slots) throw new HttpError(409, "This quest is full");
  const contentHash = submissionHash(draft);
  const prior = await prisma.submission.findMany({ where: { contentHash }, select: { contentHash: true } });
  const quality = assessSubmission(draft, prior.map((row) => row.contentHash));
  try {
    return await prisma.submission.create({
      data: {
        questId,
        testerId: user.id,
        stepsDone: draft.stepsDone.trim(),
        issuesFound: draft.issuesFound.trim(),
        rating: draft.rating,
        freeText: draft.freeText.trim(),
        contentHash,
        status: quality.status,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new HttpError(409, "You already submitted to this quest");
    }
    throw error;
  }
}

export async function reviewSubmission(developer: User, submissionId: string, decision: "approve" | "reject") {
  const submission = await prisma.submission.findUnique({ where: { id: submissionId }, include: { quest: true } });
  if (!submission) throw new HttpError(404, "Submission not found");
  if (submission.quest.developerId !== developer.id) throw new HttpError(403, "Only the quest developer can review this");
  if (submission.status === "APPROVED" || submission.status === "AUTO_APPROVED" || submission.status === "REJECTED") {
    return submission;
  }
  if (decision === "reject") {
    const saved = await prisma.submission.update({
      where: { id: submission.id },
      data: { status: "REJECTED", reviewedAt: new Date() },
    });
    await recomputeReputation(submission.testerId);
    return saved;
  }
  return acceptSubmission(submission.id, "APPROVED");
}

async function acceptSubmission(submissionId: string, status: "APPROVED" | "AUTO_APPROVED") {
  const submission = await prisma.submission.findUnique({ where: { id: submissionId }, include: { quest: true } });
  if (!submission) throw new HttpError(404, "Submission not found");
  if (submission.status === "APPROVED" || submission.status === "AUTO_APPROVED") return submission;
  const approved = await prisma.submission.count({
    where: { questId: submission.questId, status: { in: ["APPROVED", "AUTO_APPROVED"] } },
  });
  if (approved >= submission.quest.slots) throw new HttpError(409, "All reward slots are already filled");
  const reviewedAt = new Date();
  const saved = await prisma.submission.update({
    where: { id: submission.id },
    data: { status, reviewedAt },
  });
  await recomputeReputation(submission.testerId, reviewedAt);
  try {
    await paySubmission(submission.id);
  } catch {
    // Approval stands. The payout row and reconcile job retry the Pi payment.
  }
  const filled = await prisma.submission.count({
    where: { questId: submission.questId, status: { in: ["APPROVED", "AUTO_APPROVED"] } },
  });
  if (filled >= submission.quest.slots && submission.quest.status === "ACTIVE") {
    await closeQuest(submission.questId, { system: true });
  }
  return saved;
}

export async function listMySubmissions(testerId: string) {
  const rows = await prisma.submission.findMany({
    where: { testerId },
    include: {
      quest: { select: { id: true, title: true, rewardPerSlot: true, app: { select: { name: true, url: true } } } },
    },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    questId: row.quest.id,
    questTitle: row.quest.title,
    rewardPerSlot: textMoney(row.quest.rewardPerSlot),
    appName: row.quest.app.name,
    appUrl: row.quest.app.url,
  }));
}

export async function listSubmissions(developer: User, questId: string) {
  const quest = await prisma.quest.findUnique({ where: { id: questId } });
  if (!quest) throw new HttpError(404, "Quest not found");
  if (quest.developerId !== developer.id) throw new HttpError(403, "Only the quest developer can review this");
  return prisma.submission.findMany({
    where: { questId },
    include: { tester: { select: { piUsername: true, reputation: true, level: true } }, payout: { select: { status: true, paymentId: true, txid: true } } },
    orderBy: { createdAt: "asc" },
  });
}

export async function autoApproveDue(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - AUTO_APPROVE_MS);
  const due = await prisma.submission.findMany({
    where: {
      status: "PENDING",
      createdAt: { lt: cutoff },
      quest: { status: { in: ["ACTIVE", "FUNDED", "CLOSED"] } },
    },
    select: { id: true },
  });
  let count = 0;
  for (const row of due) {
    await acceptSubmission(row.id, "AUTO_APPROVED");
    count += 1;
  }
  return count;
}

export function isOpenStatus(status: SubStatus): boolean {
  switch (status) {
    case "PENDING":
    case "FLAGGED":
      return true;
    case "APPROVED":
    case "REJECTED":
    case "AUTO_APPROVED":
      return false;
    default: {
      const unexpected: never = status;
      return unexpected;
    }
  }
}
