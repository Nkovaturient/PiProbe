import type { Quest, User } from "@prisma/client";
import { ledgerBalances, networkForSession, parseCategory, piAmountsEqual, piNetAppUrl, PINET_APP_URL_MESSAGE, quoteQuest, type LedgerType } from "@piprobe/shared";
import { prisma } from "../db.js";
import { HttpError } from "../errors.js";
import { withLock } from "../lock.js";
import { logPayment } from "../log.js";
import { dec, textMoney, units } from "../money.js";
import { asPiNetwork } from "../pi/credentials.js";
import {
  approvePlatformPayment,
  cancelPlatformPayment,
  completePlatformPayment,
  getPlatformPayment,
} from "../pi/platform.js";
import { metaString, type PiPayment } from "../pi/types.js";
import { addRole, toQuestView } from "./account.js";
import { ensureReport } from "./reports.js";
import { settleRefund } from "./refunds.js";

const questInclude = { app: { select: { name: true, url: true } }, developer: { select: { piUsername: true } } } as const;

function poolOf(quest: Quest): string {
  return textMoney(units(quest.totalFunded) - units(quest.platformFee));
}

function checkedAppUrl(raw: string): URL {
  const normalized = piNetAppUrl(raw);
  if (!normalized) throw new HttpError(400, PINET_APP_URL_MESSAGE);
  return new URL(normalized);
}

export async function createApp(owner: User, input: { name: string; url: string }) {
  const url = checkedAppUrl(input.url);
  const developer = await addRole(owner, "DEV");
  return prisma.app.create({
    data: { name: input.name.trim(), url: url.toString(), ownerId: developer.id },
  });
}

export async function updateApp(owner: User, appId: string, input: { name: string; url: string }) {
  const existing = await prisma.app.findUnique({ where: { id: appId } });
  if (!existing || existing.ownerId !== owner.id) throw new HttpError(403, "That app is not yours");
  const url = checkedAppUrl(input.url);
  return prisma.app.update({
    where: { id: existing.id },
    data: { name: input.name.trim(), url: url.toString() },
  });
}

type QuestWrite = {
  appId: string;
  title: string;
  instructions: string;
  category?: string;
  slots: number;
  rewardPerSlot: string;
  deadline: string;
  sandbox: boolean;
};

async function draftWrite(owner: User, input: QuestWrite) {
  const app = await prisma.app.findUnique({ where: { id: input.appId } });
  if (!app || app.ownerId !== owner.id) throw new HttpError(403, "That app is not yours");
  if (!piNetAppUrl(app.url)) throw new HttpError(400, PINET_APP_URL_MESSAGE);
  const deadline = new Date(input.deadline);
  if (Number.isNaN(deadline.getTime()) || deadline.getTime() < Date.now() + 60 * 60 * 1000) {
    throw new HttpError(400, "Deadline must be at least an hour from now");
  }
  let quote;
  try {
    quote = quoteQuest(input.slots, input.rewardPerSlot);
  } catch (error) {
    throw new HttpError(400, error instanceof Error ? error.message : "Invalid quest price");
  }
  const developer = await addRole(owner, "DEV");
  return {
    developerId: developer.id,
    appId: app.id,
    title: input.title.trim(),
    instructions: input.instructions.trim(),
    category: parseCategory(input.category ?? "general"),
    slots: input.slots,
    rewardPerSlot: dec(quote.rewardPerSlot),
    totalFunded: dec(quote.total),
    platformFee: dec(quote.fee),
    deadline,
  };
}

export async function createQuest(owner: User, input: QuestWrite) {
  const data = await draftWrite(owner, input);
  const quest = await prisma.quest.create({
    data: { ...data, status: "DRAFT", network: networkForSession(input.sandbox) },
    include: questInclude,
  });
  return toQuestView(quest);
}

export async function updateQuest(owner: User, questId: string, input: QuestWrite) {
  const existing = await ownedQuest(owner, questId);
  if (existing.status !== "DRAFT" || existing.paymentId) {
    throw new HttpError(409, "Only an unpaid draft can be edited");
  }
  const data = await draftWrite(owner, input);
  const quest = await prisma.quest.update({
    where: { id: existing.id },
    data: { ...data, network: networkForSession(input.sandbox) },
    include: questInclude,
  });
  return toQuestView(quest);
}

export async function alignUnpaidNetwork(owner: User, questId: string, sandbox: boolean) {
  const existing = await ownedQuest(owner, questId);
  if ((existing.status !== "DRAFT" && existing.status !== "FUNDING") || existing.paymentId) {
    return toQuestView(existing);
  }
  const network = networkForSession(sandbox);
  if (existing.network === network) return toQuestView(existing);
  const quest = await prisma.quest.update({
    where: { id: existing.id },
    data: { network },
    include: questInclude,
  });
  return toQuestView(quest);
}

async function ownedQuest(user: User, questId: string) {
  const quest = await prisma.quest.findUnique({ where: { id: questId }, include: questInclude });
  if (!quest) throw new HttpError(404, "Quest not found");
  if (quest.developerId !== user.id) throw new HttpError(403, "That quest is not yours");
  return quest;
}

function assertU2A(user: User, quest: Quest, payment: PiPayment) {
  if (payment.direction !== "user_to_app") throw new HttpError(409, "This payment is not a quest funding payment");
  if (payment.user_uid !== user.piUid) throw new HttpError(403, "This payment belongs to another Pioneer");
  if (metaString(payment.metadata, "questId") !== quest.id) throw new HttpError(409, "Payment is not for this quest");
  if (!piAmountsEqual(payment.amount, textMoney(quest.totalFunded))) {
    throw new HttpError(409, "Payment amount does not match the quest");
  }
}

export async function recordFunding(questId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const quest = await tx.quest.findUnique({ where: { id: questId } });
    if (!quest) throw new HttpError(404, "Quest not found");
    const existing = await tx.ledgerEntry.findFirst({ where: { questId, type: "FUND" } });
    if (!existing) {
      await tx.ledgerEntry.createMany({
        data: [
          { questId, userId: quest.developerId, type: "FUND", amount: quest.totalFunded },
          { questId, userId: quest.developerId, type: "FEE", amount: quest.platformFee },
          { questId, userId: quest.developerId, type: "HOLD", amount: dec(poolOf(quest)) },
        ],
      });
    }
    if (quest.status === "CLOSED" || quest.status === "CANCELLED" || quest.status === "ACTIVE") return;
    const status = quest.deadline.getTime() > Date.now() ? "ACTIVE" : "FUNDED";
    await tx.quest.update({ where: { id: questId }, data: { status } });
  });
  logPayment({ paymentId: undefined, questId, status: "funded" });
}

export async function approveQuestPayment(user: User, paymentId: string, questId: string) {
  return withLock(`quest:${questId}`, async () => {
    const quest = await ownedQuest(user, questId);
    const network = asPiNetwork(quest.network);
    const payment = await getPlatformPayment(network, paymentId);
    assertU2A(user, quest, payment);
    let attached = quest.paymentId;
    if (attached && attached !== paymentId) {
      const previous = await getPlatformPayment(network, attached);
      if (previous.status.developer_completed || previous.transaction?.txid) {
        throw new HttpError(409, "Quest already has a payment");
      }
      if (!previous.status.cancelled && !previous.status.user_cancelled) {
        try {
          await cancelPlatformPayment(network, attached);
        } catch (error) {
          if (error instanceof HttpError && error.status === 503) throw error;
        }
      }
      attached = null;
    }
    if (quest.status !== "DRAFT" && quest.status !== "FUNDING" && quest.status !== "ACTIVE") {
      throw new HttpError(409, "Quest is not waiting for funding");
    }
    if (!attached) {
      await prisma.quest.update({ where: { id: quest.id }, data: { paymentId, status: "FUNDING" } });
      logPayment({ paymentId, questId: quest.id, status: "FUNDING" });
    }
    if (payment.status.cancelled || payment.status.user_cancelled) {
      throw new HttpError(409, "Payment was cancelled");
    }
    if (payment.status.developer_completed) {
      await recordFunding(quest.id);
      return { paymentId, status: "completed" };
    }
    if (!payment.status.developer_approved) {
      await approvePlatformPayment(network, paymentId);
      logPayment({ paymentId, questId: quest.id, status: "approved" });
    }
    return { paymentId, status: "approved" };
  });
}

export async function completeQuestPayment(user: User, paymentId: string, txid: string, questId: string) {
  return withLock(`quest:${questId}`, async () => {
    const quest = await ownedQuest(user, questId);
    if (quest.paymentId !== paymentId) throw new HttpError(409, "Payment is not attached to this quest");
    const network = asPiNetwork(quest.network);
    let payment = await getPlatformPayment(network, paymentId);
    assertU2A(user, quest, payment);
    if (payment.transaction?.txid && payment.transaction.txid !== txid) {
      throw new HttpError(409, "Transaction id does not match this payment");
    }
    if (!payment.status.developer_completed) {
      if (!payment.status.developer_approved) {
        payment = await approvePlatformPayment(network, paymentId);
      }
      payment = await completePlatformPayment(network, paymentId, txid);
    }
    if (!payment.status.developer_completed) {
      logPayment({ paymentId, questId: quest.id, status: "complete_rejected" });
      throw new HttpError(409, "Pi did not complete the payment");
    }
    await recordFunding(quest.id);
    logPayment({ paymentId, questId: quest.id, status: "completed" });
    const saved = await prisma.quest.findUnique({ where: { id: quest.id }, include: questInclude });
    if (saved?.status === "FUNDED") await closeQuest(saved.id, { system: true });
    return { paymentId, status: "completed" };
  });
}

export async function resumeIncomplete(user: User, paymentId: string, txid?: string, questId?: string) {
  const linked = await prisma.quest.findUnique({ where: { paymentId } });
  const id = linked?.id ?? questId;
  if (!id) throw new HttpError(409, "Payment is missing a quest");
  const quest = await prisma.quest.findUnique({ where: { id } });
  if (!quest) throw new HttpError(404, "Quest not found");
  const payment = await getPlatformPayment(asPiNetwork(quest.network), paymentId);
  if (payment.user_uid !== user.piUid) throw new HttpError(403, "This payment belongs to another Pioneer");
  if (payment.status.cancelled || payment.status.user_cancelled) {
    const metaQuestId = metaString(payment.metadata, "questId");
    if (!metaQuestId) return { paymentId, status: "cancelled" };
    const cancelled = await prisma.quest.findUnique({ where: { id: metaQuestId } });
    if (cancelled && cancelled.developerId === user.id && cancelled.status === "FUNDING") {
      await prisma.quest.update({ where: { id: cancelled.id }, data: { status: "DRAFT", paymentId: null } });
      logPayment({ paymentId, questId: cancelled.id, status: "cancelled" });
    }
    return { paymentId, status: "cancelled" };
  }
  const metaQuestId = metaString(payment.metadata, "questId");
  if (payment.status.developer_completed && metaQuestId) {
    await recordFunding(metaQuestId);
    return { paymentId, status: "completed" };
  }
  const chainTx = txid || payment.transaction?.txid;
  if (chainTx) return completeQuestPayment(user, paymentId, chainTx, quest.id);
  return approveQuestPayment(user, paymentId, quest.id);
}

export async function cancelQuestPayment(user: User, questId: string) {
  const quest = await ownedQuest(user, questId);
  if (quest.status !== "DRAFT" && quest.status !== "FUNDING") {
    throw new HttpError(409, "Only an unpaid quest can be cancelled");
  }
  if (quest.paymentId) {
    try {
      const payment = await cancelPlatformPayment(asPiNetwork(quest.network), quest.paymentId);
      if (payment.status.developer_completed) {
        await recordFunding(quest.id);
        return { status: "completed" };
      }
    } catch (error) {
      if (error instanceof HttpError && error.status === 503) throw error;
      if (!(error instanceof HttpError) || error.status < 400) throw error;
    }
  }
  await prisma.quest.update({ where: { id: quest.id }, data: { status: "CANCELLED" } });
  logPayment({ paymentId: quest.paymentId, questId: quest.id, status: "CANCELLED" });
  return { status: "cancelled" };
}

export async function listMyDrafts(userId: string) {
  const quests = await prisma.quest.findMany({
    where: { developerId: userId, status: { in: ["DRAFT", "FUNDING"] } },
    include: questInclude,
    orderBy: { createdAt: "desc" },
  });
  return Promise.all(quests.map((quest) => toQuestView(quest)));
}

export async function listQuests(filter: { status?: string; category?: string }) {
  const status = filter.status === "ACTIVE" || filter.status === "CLOSED" ? filter.status : "ACTIVE";
  const quests = await prisma.quest.findMany({
    where: {
      status,
      ...(filter.category ? { category: parseCategory(filter.category) } : {}),
    },
    include: questInclude,
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return Promise.all(quests.map((quest) => toQuestView(quest)));
}

export async function getQuest(id: string, viewerId: string | null) {
  const quest = await prisma.quest.findUnique({ where: { id }, include: questInclude });
  if (!quest) throw new HttpError(404, "Quest not found");
  const view = await toQuestView(quest);
  const mine = viewerId
    ? await prisma.submission.findUnique({
        where: { questId_testerId: { questId: id, testerId: viewerId } },
        select: { id: true, status: true },
      })
    : null;
  return { quest: view, mySubmission: mine };
}

export async function closeQuest(questId: string, actor: { userId: string } | { system: true }) {
  const quest = await prisma.quest.findUnique({ where: { id: questId } });
  if (!quest) throw new HttpError(404, "Quest not found");
  if ("userId" in actor && quest.developerId !== actor.userId) throw new HttpError(403, "Only the developer can close this quest");
  if (quest.status === "DRAFT" || quest.status === "CANCELLED") throw new HttpError(409, "Quest cannot be closed");
  if (quest.status === "FUNDING") throw new HttpError(409, "Finish the funding payment before closing");
  if (quest.status !== "CLOSED") {
    await prisma.quest.update({ where: { id: questId }, data: { status: "CLOSED" } });
    logPayment({ paymentId: quest.paymentId, questId, status: "CLOSED" });
  }
  const refund = await settleRefund(questId);
  const report = await ensureReport(questId);
  return { status: "CLOSED" as const, refund, report };
}

export async function ledgerForQuest(questId: string) {
  const rows = await prisma.ledgerEntry.findMany({ where: { questId } });
  const balances = ledgerBalances(rows.map((row) => ({ type: row.type as LedgerType, amount: textMoney(row.amount) })));
  return {
    balanced: balances.balanced,
    funded: textMoney(balances.funded),
    held: textMoney(balances.held),
    paid: textMoney(balances.paid),
    refunded: textMoney(balances.refunded),
    fee: textMoney(balances.fee),
  };
}

export async function reconcileFunding(): Promise<number> {
  const open = await prisma.quest.findMany({ where: { status: "FUNDING", paymentId: { not: null } } });
  let resolved = 0;
  for (const quest of open) {
    if (!quest.paymentId) continue;
    try {
      const payment = await getPlatformPayment(asPiNetwork(quest.network), quest.paymentId);
      const developer = await prisma.user.findUnique({ where: { id: quest.developerId } });
      if (!developer) continue;
      if (payment.status.developer_completed) {
        await recordFunding(quest.id);
        resolved += 1;
      } else if (payment.status.cancelled || payment.status.user_cancelled) {
        await prisma.quest.update({ where: { id: quest.id }, data: { status: "DRAFT", paymentId: null } });
        logPayment({ paymentId: quest.paymentId, questId: quest.id, status: "reopened" });
        resolved += 1;
      } else if (payment.transaction?.txid && payment.status.developer_approved) {
        await completeQuestPayment(developer, quest.paymentId, payment.transaction.txid, quest.id);
        resolved += 1;
      }
    } catch (error) {
      logPayment({
        paymentId: quest.paymentId,
        questId: quest.id,
        status: error instanceof HttpError ? `reconcile_${error.status}` : "reconcile_failed",
      });
    }
  }
  return resolved;
}
