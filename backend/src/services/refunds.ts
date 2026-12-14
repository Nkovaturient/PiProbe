import { Prisma } from "@prisma/client";
import { ledgerBalances, type LedgerType } from "@piprobe/shared";
import { prisma } from "../db.js";
import { logPayment } from "../log.js";
import { dec, textMoney, units } from "../money.js";
import { a2uConfigured, completeA2UPayment, createA2UPayment, getA2UPayment, incompleteA2UPayments, submitA2UPayment } from "../pi/a2u.js";
import { asPiNetwork } from "../pi/credentials.js";
import { metaString, type PiPayment } from "../pi/types.js";
import { withLock } from "../lock.js";

function reservedUnits(statuses: Array<{ status: string; paid: boolean }>, reward: bigint): bigint {
  return statuses.reduce((sum, row) => (row.paid ? sum : sum + reward), 0n);
}

export async function settleRefund(questId: string): Promise<"not_needed" | "waiting_on_reviews" | "pending" | "completed" | "unconfigured"> {
  return withLock(`refund:${questId}`, async () => {
    const quest = await prisma.quest.findUnique({
      where: { id: questId },
      include: { developer: true, refund: true, submissions: { include: { payout: true } } },
    });
    if (!quest || quest.status !== "CLOSED") return "not_needed";
    if (quest.refund?.status === "COMPLETED") return "completed";
    const rows = await prisma.ledgerEntry.findMany({ where: { questId } });
    const balances = ledgerBalances(rows.map((row) => ({ type: row.type as LedgerType, amount: textMoney(row.amount) })));
    const reward = units(quest.rewardPerSlot);
    const reserved = reservedUnits(
      quest.submissions
        .filter((row) => row.status === "PENDING" || row.status === "FLAGGED" || row.status === "APPROVED" || row.status === "AUTO_APPROVED")
        .map((row) => ({ status: row.status, paid: row.payout?.status === "COMPLETED" })),
      reward,
    );
    if (reserved > 0n) return "waiting_on_reviews";
    if (balances.held <= 0n) return "not_needed";
    const network = asPiNetwork(quest.network);
    if (!a2uConfigured(network)) return "unconfigured";

    const amount = textMoney(balances.held);
    const refund =
      quest.refund ??
      (await prisma.refund.create({
        data: { questId, userId: quest.developerId, amount: dec(amount), status: "PENDING" },
      }));
    if (refund.status === "COMPLETED") return "completed";

    let paymentId = refund.paymentId;
    if (!paymentId) {
      const hanging = (await incompleteA2UPayments(network)).find(
        (payment) => metaString(payment.metadata, "purpose") === "refund" && metaString(payment.metadata, "questId") === questId,
      );
      paymentId = hanging?.identifier ?? (await createA2UPayment(network, {
        amount: Number(amount),
        memo: "PiProbe refund",
        metadata: { questId, purpose: "refund" },
        uid: quest.developer.piUid,
      }));
      await prisma.refund.update({ where: { id: refund.id }, data: { paymentId } });
      logPayment({ paymentId, questId, status: "refund_created" });
    }

    let txid = refund.txid;
    let payment: PiPayment | null = null;
    try {
      payment = await getA2UPayment(network, paymentId);
      txid = payment.transaction?.txid ?? txid;
    } catch {
      payment = null;
    }
    if (!txid) {
      try {
        txid = await submitA2UPayment(network, paymentId);
      } catch (error) {
        const recovered = readExistingTxid(error);
        if (!recovered) {
          await prisma.refund.update({ where: { id: refund.id }, data: { status: "FAILED" } });
          logPayment({ paymentId, questId, status: "refund_failed" });
          return "pending";
        }
        txid = recovered;
      }
      await prisma.refund.update({ where: { id: refund.id }, data: { txid, status: "SUBMITTED" } });
      logPayment({ paymentId, questId, status: "refund_submitted" });
    }
    payment = await completeA2UPayment(network, paymentId, txid);
    if (!payment.status.developer_completed) {
      await prisma.refund.update({ where: { id: refund.id }, data: { status: "FAILED", txid } });
      return "pending";
    }
    await prisma.$transaction(async (tx) => {
      const already = await tx.ledgerEntry.findFirst({ where: { questId, type: "REFUND" } });
      if (!already) {
        await tx.ledgerEntry.createMany({
          data: [
            { questId, userId: quest.developerId, type: "REFUND", amount: dec(amount) },
            { questId, userId: quest.developerId, type: "HOLD", amount: new Prisma.Decimal(textMoney(-units(amount))) },
          ],
        });
      }
      await tx.refund.update({ where: { id: refund.id }, data: { status: "COMPLETED", txid, paymentId } });
    });
    logPayment({ paymentId, questId, status: "refund_completed" });
    return "completed";
  });
}

function readExistingTxid(error: unknown): string | null {
  if (!(error instanceof Error)) return null;
  try {
    const parsed = JSON.parse(error.message) as { txid?: unknown };
    return typeof parsed.txid === "string" ? parsed.txid : null;
  } catch {
    return null;
  }
}

export async function settleOpenRefunds(): Promise<void> {
  const quests = await prisma.quest.findMany({
    where: { status: "CLOSED", OR: [{ refund: null }, { refund: { status: { not: "COMPLETED" } } }] },
    select: { id: true },
  });
  for (const quest of quests) {
    try {
      await settleRefund(quest.id);
    } catch {
      logPayment({ questId: quest.id, status: "refund_reconcile_failed" });
    }
  }
}
