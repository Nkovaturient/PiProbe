import { RECONCILE_MS } from "@piprobe/shared";
import { prisma } from "./db.js";
import { logger } from "./log.js";
import { decayStreaks } from "./services/account.js";
import { closeQuest, reconcileFunding } from "./services/funding.js";
import { reconcilePayouts } from "./services/payouts.js";
import { settleOpenRefunds } from "./services/refunds.js";
import { reportWaitingQuests } from "./services/reports.js";
import { autoApproveDue } from "./services/submissions.js";

let timer: NodeJS.Timeout | null = null;
let running = false;

export async function runJobs(): Promise<void> {
  if (running) return;
  running = true;
  try {
    await reconcileFunding();
    await autoApproveDue();
    const expired = await prisma.quest.findMany({
      where: { status: { in: ["ACTIVE", "FUNDED"] }, deadline: { lt: new Date() } },
      select: { id: true },
    });
    for (const quest of expired) {
      try {
        await closeQuest(quest.id, { system: true });
      } catch (error) {
        logger.info({ questId: quest.id, name: error instanceof Error ? error.name : "Error" }, "close skipped");
      }
    }
    await reconcilePayouts();
    await settleOpenRefunds();
    await reportWaitingQuests();
    await decayStreaks();
  } catch (error) {
    logger.error({ name: error instanceof Error ? error.name : "Error" }, "job run failed");
  } finally {
    running = false;
  }
}

export function startJobs(): void {
  if (timer) return;
  timer = setInterval(() => {
    void runJobs();
  }, RECONCILE_MS);
  setTimeout(() => {
    void runJobs();
  }, 15_000);
}
