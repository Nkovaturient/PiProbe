import cookie from "@fastify/cookie";
import type { Role } from "@prisma/client";
import { SignJWT, jwtVerify } from "jose";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { z } from "zod";
import { getConfig, secretFlags } from "./config.js";
import { prisma } from "./db.js";
import { HttpError } from "./errors.js";
import { startJobs } from "./jobs.js";
import { logger } from "./log.js";
import { verifyAccessToken } from "./pi/platform.js";
import { myActivity, requireDbUser, toPublicUser } from "./services/account.js";
import {
  cancelQuestPayment,
  closeQuest,
  createApp,
  updateApp,
  alignUnpaidNetwork,
  createQuest,
  updateQuest,
  getQuest,
  ledgerForQuest,
  listMyDrafts,
  listQuests,
  approveQuestPayment,
  completeQuestPayment,
  resumeIncomplete,
} from "./services/funding.js";
import { listMySubmissions, listSubmissions, reviewSubmission, submitQuest } from "./services/submissions.js";
import { scorecard } from "./services/reports.js";

const SESSION = "piprobe_session";
const hits = new Map<string, number[]>();

declare module "fastify" {
  interface FastifyRequest {
    userId: string | null;
  }
}

function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((stamp) => now - stamp < windowMs);
  if (recent.length >= limit) throw new HttpError(429, "Too many attempts");
  recent.push(now);
  hits.set(key, recent);
}

const sessionCookie = {
  httpOnly: true,
  secure: true,
  sameSite: "none" as const,
  partitioned: true,
  path: "/",
};

async function sendSession(reply: FastifyReply, userId: string) {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(getConfig().jwtSecret);
  reply.setCookie(SESSION, token, {
    ...sessionCookie,
    maxAge: 60 * 60 * 12,
  });
}

export async function buildApp() {
  const app = Fastify({
    loggerInstance: logger,
    genReqId: () => crypto.randomUUID(),
    trustProxy: false,
  });
  await app.register(cookie);
  app.decorateRequest("userId", null);
  app.addHook("onRequest", async (request) => {
    request.userId = null;
    const token = request.cookies[SESSION];
    if (!token) return;
    try {
      const { payload } = await jwtVerify(token, getConfig().jwtSecret);
      request.userId = typeof payload.sub === "string" ? payload.sub : null;
    } catch {
      request.userId = null;
    }
  });
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError) {
      return reply.status(error.status).send({ error: error.message });
    }
    if (error instanceof z.ZodError) {
      return reply.status(400).send({ error: "Invalid request" });
    }
    if (error instanceof Error && error.name.startsWith("Prisma")) {
      return reply.status(503).send({ error: "Database unavailable" });
    }
    request.log.info({ name: error instanceof Error ? error.name : "Error" }, "request failed");
    return reply.status(500).send({ error: "Internal error" });
  });

  app.get("/api/health", async () => {
    let db = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      db = true;
    } catch {
      db = false;
    }
    return { ok: true, db, ...secretFlags() };
  });

  app.post("/api/auth/session", async (request, reply) => {
    rateLimit(`auth:${request.ip}`, 20, 60_000);
    const body = z.object({ accessToken: z.string().min(10) }).parse(request.body);
    const me = await verifyAccessToken(body.accessToken);
    const admin = getConfig().adminPiUid === me.uid;
    const existing = await prisma.user.findUnique({ where: { piUid: me.uid } });
    const roles = new Set<Role>(existing?.role ?? ["TESTER"]);
    roles.add("TESTER");
    if (admin) roles.add("ADMIN");
    const user = await prisma.user.upsert({
      where: { piUid: me.uid },
      create: {
        piUid: me.uid,
        piUsername: me.username,
        walletAddress: me.walletAddress,
        role: [...roles],
      },
      update: {
        piUsername: me.username,
        walletAddress: me.walletAddress,
        role: [...roles],
      },
    });
    await sendSession(reply, user.id);
    return { user: toPublicUser(user) };
  });

  app.post("/api/auth/logout", async (_request, reply) => {
    reply.clearCookie(SESSION, sessionCookie);
    return { ok: true };
  });

  app.get("/api/me/activity", async (request) => {
    const user = await requireDbUser(request.userId);
    return myActivity(user.id);
  });

  app.get("/api/auth/me", async (request) => {
    if (!request.userId) return { user: null };
    const user = await prisma.user.findUnique({ where: { id: request.userId } });
    return { user: user ? toPublicUser(user) : null };
  });

  app.post("/api/apps", async (request) => {
    const user = await requireDbUser(request.userId);
    const body = z.object({ name: z.string().min(2).max(60), url: z.string().min(8).max(300) }).parse(request.body);
    const appRow = await createApp(user, body);
    return { app: { id: appRow.id, name: appRow.name, url: appRow.url, healthScore: appRow.healthScore } };
  });

  app.patch("/api/apps/:id", async (request) => {
    const user = await requireDbUser(request.userId);
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ name: z.string().min(2).max(60), url: z.string().min(8).max(300) }).parse(request.body);
    const appRow = await updateApp(user, id, body);
    return { app: { id: appRow.id, name: appRow.name, url: appRow.url, healthScore: appRow.healthScore } };
  });

  app.get("/api/apps", async (request) => {
    const user = await requireDbUser(request.userId);
    const apps = await prisma.app.findMany({ where: { ownerId: user.id }, orderBy: { createdAt: "desc" } });
    return { apps };
  });

  app.get("/api/apps/:id", async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const card = await scorecard(id);
    if (!card) throw new HttpError(404, "App not found");
    return card;
  });

  app.get("/api/quests", async (request) => {
    const query = z
      .object({ status: z.string().optional(), category: z.string().optional() })
      .parse(request.query);
    return { quests: await listQuests(query) };
  });

  const questWrite = z.object({
    appId: z.string().min(1),
    title: z.string().min(3).max(80),
    instructions: z.string().min(10).max(4000),
    category: z.string().optional(),
    slots: z.number().int().min(1).max(50),
    rewardPerSlot: z.string().regex(/^\d+(\.\d{1,7})?$/),
    deadline: z.string().min(4),
    sandbox: z.boolean(),
  });

  app.post("/api/quests", async (request) => {
    const user = await requireDbUser(request.userId);
    return { quest: await createQuest(user, questWrite.parse(request.body)) };
  });

  app.patch("/api/quests/:id", async (request) => {
    const user = await requireDbUser(request.userId);
    const { id } = z.object({ id: z.string() }).parse(request.params);
    return { quest: await updateQuest(user, id, questWrite.parse(request.body)) };
  });

  app.get("/api/quests/mine", async (request) => {
    const user = await requireDbUser(request.userId);
    return { quests: await listMyDrafts(user.id) };
  });

  app.get("/api/quests/:id", async (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    return getQuest(id, request.userId);
  });

  app.post("/api/quests/:id/network", async (request) => {
    const user = await requireDbUser(request.userId);
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ sandbox: z.boolean() }).parse(request.body);
    return { quest: await alignUnpaidNetwork(user, id, body.sandbox) };
  });

  app.post("/api/quests/:id/close", async (request) => {
    const user = await requireDbUser(request.userId);
    const { id } = z.object({ id: z.string() }).parse(request.params);
    return closeQuest(id, { userId: user.id });
  });

  app.post("/api/quests/:id/cancel", async (request) => {
    const user = await requireDbUser(request.userId);
    const { id } = z.object({ id: z.string() }).parse(request.params);
    return cancelQuestPayment(user, id);
  });

  app.get("/api/submissions/mine", async (request) => {
    const user = await requireDbUser(request.userId);
    return { submissions: await listMySubmissions(user.id) };
  });

  app.post("/api/quests/:id/submissions", async (request) => {
    const user = await requireDbUser(request.userId);
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z
      .object({
        stepsDone: z.string().max(4000),
        issuesFound: z.string().max(4000),
        rating: z.number().int().min(1).max(5),
        freeText: z.string().max(4000),
      })
      .parse(request.body);
    const submission = await submitQuest(user, id, body);
    return { submission: { id: submission.id, status: submission.status } };
  });

  app.get("/api/quests/:id/submissions", async (request) => {
    const user = await requireDbUser(request.userId);
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const rows = await listSubmissions(user, id);
    return {
      submissions: rows.map((row) => ({
        id: row.id,
        status: row.status,
        stepsDone: row.stepsDone,
        issuesFound: row.issuesFound,
        rating: row.rating,
        freeText: row.freeText,
        createdAt: row.createdAt.toISOString(),
        tester: row.tester,
        payout: row.payout,
      })),
    };
  });

  app.post("/api/submissions/:id/review", async (request) => {
    const user = await requireDbUser(request.userId);
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const body = z.object({ decision: z.enum(["approve", "reject"]) }).parse(request.body);
    const saved = await reviewSubmission(user, id, body.decision);
    return { submission: { id: saved.id, status: saved.status } };
  });

  app.post("/api/payments/approve", async (request) => {
    const user = await requireDbUser(request.userId);
    const body = z.object({ paymentId: z.string().min(4), questId: z.string().min(1) }).parse(request.body);
    return approveQuestPayment(user, body.paymentId, body.questId);
  });

  app.post("/api/payments/complete", async (request) => {
    const user = await requireDbUser(request.userId);
    const body = z.object({ paymentId: z.string().min(4), txid: z.string().min(8), questId: z.string().min(1) }).parse(request.body);
    return completeQuestPayment(user, body.paymentId, body.txid, body.questId);
  });

  app.post("/api/payments/incomplete", async (request) => {
    const user = await requireDbUser(request.userId);
    const body = z.object({ paymentId: z.string().min(4), txid: z.string().min(8).optional(), questId: z.string().min(1).optional() }).parse(request.body);
    return resumeIncomplete(user, body.paymentId, body.txid, body.questId);
  });

  app.get("/api/admin/overview", async (request) => {
    const user = await requireDbUser(request.userId);
    if (!user.role.includes("ADMIN")) throw new HttpError(403, "Admin only");
    const quests = await prisma.quest.findMany({
      where: { status: { in: ["FUNDED", "ACTIVE", "CLOSED"] } },
      select: { id: true, title: true, status: true, paymentId: true },
    });
    const ledger = [];
    for (const quest of quests) {
      ledger.push({ ...quest, ...(await ledgerForQuest(quest.id)) });
    }
    const payouts = await prisma.payout.findMany({
      where: { status: { not: "COMPLETED" } },
      include: { user: { select: { piUsername: true } } },
      orderBy: { createdAt: "desc" },
    });
    const refunds = await prisma.refund.findMany({
      where: { status: { not: "COMPLETED" } },
      orderBy: { createdAt: "desc" },
    });
    const flagged = await prisma.submission.findMany({
      where: { status: "FLAGGED" },
      select: { id: true, questId: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    });
    return {
      ledger,
      payouts: payouts.map((row) => ({
        id: row.id,
        status: row.status,
        paymentId: row.paymentId,
        txid: row.txid,
        amount: row.amount.toString(),
        username: row.user.piUsername,
      })),
      refunds: refunds.map((row) => ({
        id: row.id,
        questId: row.questId,
        status: row.status,
        paymentId: row.paymentId,
        txid: row.txid,
        amount: row.amount.toString(),
      })),
      flagged,
    };
  });

  return app;
}

export async function start() {
  getConfig();
  const app = await buildApp();
  try {
    await prisma.$connect();
  } catch {
    app.log.error("Postgres is unreachable. Check DATABASE_URL.");
  }
  await app.listen({ host: "0.0.0.0", port: getConfig().port });
  startJobs();
}
