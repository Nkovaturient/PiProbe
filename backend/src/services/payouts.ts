import { Prisma, type Payout } from "@prisma/client";
import { formatPi, type PiNetwork } from "@piprobe/shared";
import { prisma } from "../db.js";
import { HttpError } from "../errors.js";
import { withLock } from "../lock.js";
import { logPayment } from "../log.js";
import { dec, textMoney, units } from "../money.js";
import {
  a2uConfigured,
  completeA2UPayment,
  createA2UPayment,
  getA2UPayment,
  incompleteA2UPayments,
  submitA2UPayment,
} from "../pi/a2u.js";
import { asPiNetwork, requirePayoutSecrets } from "../pi/credentials.js";
import { metaString, type PiPayment } from "../pi/types.js";

export async function paySubmission(submissionId: string): Promise<Payout> {
  return withLock(`payout:${submissionId}`, async () => {
    const submission = await prisma.submission.findUnique({
      where: { id: submissionId },
      include: { payout: true, quest: true, tester: true },
    });
    if (!submission) throw new HttpError(404, "Submission not found");
    if (submission.status !== "APPROVED" && submission.status !== "AUTO_APPROVED") {
      throw new HttpError(409, "Only approved submissions are paid");
    }
    if (submission.payout?.status === "COMPLETED") return submission.payout;
    const network = asPiNetwork(submission.quest.network);
    const payout = submission.payout ?? (await createPayoutRow(submission.id, submission.testerId, textMoney(submission.quest.rewardPerSlot)));
    if (payout.status === "COMPLETED") return payout;
    requirePayoutSecrets(network);
    const amount = textMoney(payout.amount);
    let paymentId = payout.paymentId;
    if (!paymentId) {
      const hanging = (await incompleteA2UPayments(network)).find((payment) => metaString(payment.metadata, "submissionId") === submissionId);
      paymentId =
        hanging?.identifier ??
        (await createA2UPayment(network, {
          amount: Number(amount),
          memo: "PiProbe reward",
          metadata: { submissionId },
          uid: submission.tester.piUid,
        }));
      await prisma.payout.update({ where: { id: payout.id }, data: { paymentId } });
      logPayment({ paymentId, questId: submission.questId, submissionId, status: "payout_created" });
    }

    let txid = payout.txid;
    if (!txid) {
      const existing = await readPayment(network, paymentId);
      txid = existing?.transaction?.txid ?? null;
    }
    if (!txid) {
      try {
        txid = await submitA2UPayment(network, paymentId);
      } catch (error) {
        txid = readExistingTxid(error);
        if (!txid) {
          await prisma.payout.update({ where: { id: payout.id }, data: { status: "FAILED" } });
          logPayment({ paymentId, questId: submission.questId, submissionId, status: "payout_failed" });
          throw new HttpError(502, "Pi payout could not be submitted");
        }
      }
      await prisma.payout.update({ where: { id: payout.id }, data: { txid, status: "SUBMITTED" } });
      logPayment({ paymentId, questId: submission.questId, submissionId, status: "payout_submitted" });
    }

    const completed = await completeA2UPayment(network, paymentId, txid);
    if (!completed.status.developer_completed) {
      await prisma.payout.update({ where: { id: payout.id }, data: { status: "FAILED", txid } });
      throw new HttpError(502, "Pi payout was not completed");
    }
    await prisma.$transaction(async (tx) => {
      const paid = await tx.ledgerEntry.findFirst({ where: { questId: submission.questId, userId: submission.testerId, type: "PAY" } });
      if (!paid) {
        await tx.ledgerEntry.createMany({
          data: [
            { questId: submission.questId, userId: submission.testerId, type: "PAY", amount: dec(amount) },
            {
              questId: submission.questId,
              userId: submission.testerId,
              type: "HOLD",
              amount: new Prisma.Decimal(formatPi(-units(amount))),
            },
          ],
        });
      }
      await tx.payout.update({ where: { id: payout.id }, data: { status: "COMPLETED", txid, paymentId } });
    });
    logPayment({ paymentId, questId: submission.questId, submissionId, status: "payout_completed" });
    const saved = await prisma.payout.findUnique({ where: { id: payout.id } });
    if (!saved) throw new HttpError(500, "Payout disappeared");
    return saved;
  });
}

async function createPayoutRow(submissionId: string, userId: string, amount: string): Promise<Payout> {
  try {
    return await prisma.payout.create({
      data: { submissionId, userId, amount: dec(amount), status: "PENDING" },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = await prisma.payout.findUnique({ where: { submissionId } });
      if (existing) return existing;
    }
    throw error;
  }
}

async function readPayment(network: PiNetwork, paymentId: string): Promise<PiPayment | null> {
  try {
    return await getA2UPayment(network, paymentId);
  } catch {
    return null;
  }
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

export async function reconcilePayouts(): Promise<number> {
  const due = await prisma.payout.findMany({ where: { status: { in: ["PENDING", "SUBMITTED", "FAILED"] } } });
  let moved = 0;
  for (const payout of due) {
    try {
      await paySubmission(payout.submissionId);
      moved += 1;
    } catch {
      logPayment({ paymentId: payout.paymentId, submissionId: payout.submissionId, status: "payout_reconcile_failed" });
    }
  }
  return moved;
}

export function payerConfigured(network: PiNetwork): boolean {
  return a2uConfigured(network);
}
