import assert from "node:assert/strict";
import test from "node:test";
import {
  assessSubmission,
  canTakeQuest,
  computeReputation,
  effectiveStreak,
  formatPi,
  fundingSessionBlock,
  networkForSession,
  piNetAppUrl,
  submissionMark,
  ledgerBalances,
  levelForReputation,
  missingPaymentKeyMessage,
  modelOrder,
  nextStreak,
  parsePi,
  quoteQuest,
  submissionHash,
  OPENROUTER_FALLBACK,
} from "@piprobe/shared";
test("secret scan catches seeds and key prefixes without matching the scanner source", async () => {
  const specifier: string = "../../scripts/check-secrets.mjs";
  const scanner: {
    textHasSecret: (text: string) => boolean;
    isBlockedEnvFile: (path: string) => boolean;
  } = await import(specifier);
  const seed = `S${"A".repeat(55)}`;
  assert.equal(scanner.textHasSecret(`wallet ${seed}`), true);
  assert.equal(scanner.textHasSecret("sk-or-" + "v1-example"), true);
  assert.equal(scanner.textHasSecret("sk-" + "ant-example"), true);
  assert.equal(scanner.textHasSecret("ordinary quest notes"), false);
  assert.equal(scanner.isBlockedEnvFile(".env"), true);
  assert.equal(scanner.isBlockedEnvFile(".env.example"), false);
});

test("quest quote keeps the 10 percent fee inside the ledger identity", () => {
  const quote = quoteQuest(4, "0.50");
  assert.equal(quote.rewardPerSlot, "0.5");
  assert.equal(quote.pool, "2");
  assert.equal(quote.fee, "0.2");
  assert.equal(quote.total, "2.2");
  const balances = ledgerBalances([
    { type: "FUND", amount: quote.total },
    { type: "FEE", amount: quote.fee },
    { type: "HOLD", amount: quote.pool },
  ]);
  assert.equal(balances.balanced, true);
  const paid = "0.5";
  const afterPay = ledgerBalances([
    { type: "FUND", amount: quote.total },
    { type: "FEE", amount: quote.fee },
    { type: "HOLD", amount: quote.pool },
    { type: "PAY", amount: paid },
    { type: "HOLD", amount: formatPi(-parsePi(paid)) },
  ]);
  assert.equal(afterPay.balanced, true);
  assert.equal(formatPi(afterPay.held), "1.5");
});

test("reputation, levels, and streaks follow the guild rules", () => {
  assert.equal(computeReputation({ approved: 4, rejected: 1, ratingSum: 12, ratingCount: 3 }), 22);
  assert.equal(levelForReputation(9), 1);
  assert.equal(levelForReputation(10), 2);
  assert.equal(levelForReputation(30), 3);
  assert.equal(canTakeQuest(1, "0.5"), true);
  assert.equal(canTakeQuest(1, "0.51"), false);
  assert.equal(canTakeQuest(3, "9"), true);
  const day = new Date("2026-12-01T12:00:00Z");
  const next = nextStreak({ streak: 2, lastActiveAt: new Date("2026-11-30T08:00:00Z") }, day);
  assert.equal(next.streak, 3);
  const missed = nextStreak({ streak: 4, lastActiveAt: new Date("2026-11-20T08:00:00Z") }, day);
  assert.equal(missed.streak, 1);
  assert.equal(effectiveStreak(4, new Date("2026-11-20T08:00:00Z"), day), 0);
});

test("short and duplicate submissions are flagged and still stored as flagged", () => {
  const draft = {
    stepsDone: "Opened the wallet screen and tried to send a test payment.",
    issuesFound: "The confirm button stays disabled after the amount is entered.",
    rating: 2,
    freeText: "Reproduced twice on sandbox.",
  };
  assert.equal(assessSubmission(draft, []).status, "PENDING");
  assert.equal(submissionMark("PENDING").label, "Pending");
  assert.equal(submissionMark("APPROVED").tone, "accepted");
  assert.equal(submissionMark("AUTO_APPROVED").tone, "accepted");
  assert.equal(submissionMark("REJECTED").tone, "rejected");
  assert.equal(submissionMark("FLAGGED").tone, "pending");
  assert.deepEqual(assessSubmission({ ...draft, stepsDone: "too short" }, []), { status: "FLAGGED", reason: "too_short" });
  const hash = submissionHash(draft);
  assert.deepEqual(assessSubmission(draft, [hash]), { status: "FLAGGED", reason: "duplicate" });
});

test("a quest network stays on its own payment key", () => {
  assert.equal(missingPaymentKeyMessage("TESTNET").includes("PI_NETWORK_API_KEY"), true);
  assert.equal(missingPaymentKeyMessage("TESTNET").includes("PI_MAINNET_API_KEY"), false);
  assert.equal(missingPaymentKeyMessage("MAINNET").includes("PI_MAINNET_API_KEY"), true);
  assert.equal(missingPaymentKeyMessage("MAINNET").includes("PI_NETWORK_API_KEY"), false);
  assert.equal(fundingSessionBlock("TESTNET", true), null);
  assert.equal(fundingSessionBlock("MAINNET", false), null);
  assert.equal(typeof fundingSessionBlock("MAINNET", true), "string");
  assert.equal(typeof fundingSessionBlock("TESTNET", false), "string");
  assert.equal(networkForSession(true), "TESTNET");
  assert.equal(networkForSession(false), "MAINNET");
  assert.equal(piNetAppUrl("https://testprobe7936.pinet.com"), "https://testprobe7936.pinet.com/");
  assert.equal(piNetAppUrl("https://probe8786.pinet.com/path"), "https://probe8786.pinet.com/path");
  assert.equal(piNetAppUrl("http://app.pinet.com"), null);
  assert.equal(piNetAppUrl("https://snaplap.net"), null);
  assert.equal(piNetAppUrl("https://pinet.com"), null);
  assert.equal(piNetAppUrl("https://a.b.pinet.com"), null);
  assert.equal(piNetAppUrl("https://app.pinet.com.evil.com"), null);
  assert.equal(piNetAppUrl("https://user:pass@app.pinet.com"), null);
  assert.equal(piNetAppUrl("https://app.pinet.com:444/quest"), null);
});

test("free model order rotates and always ends on the router fallback", () => {
  const order = modelOrder("quest-a");
  assert.equal(order.at(-1), OPENROUTER_FALLBACK);
  assert.equal(order.length, 7);
  assert.equal(new Set(order.slice(0, -1)).size, 6);
  assert.deepEqual(modelOrder("quest-a"), order);
});
