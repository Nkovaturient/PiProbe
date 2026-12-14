import { Prisma } from "@prisma/client";
import { modelOrder } from "@piprobe/shared";
import { getConfig } from "../config.js";
import { prisma } from "../db.js";
import { logger } from "../log.js";

type Theme = { issue: string; frequency: number; severity: "low" | "medium" | "high" };
type ReportBody = { summary: string; themes: Theme[]; recommendedActions: string[]; healthDelta: number };

const SEVERITIES = ["low", "medium", "high"] as const;

function clip(value: string, max: number): string {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : clean.slice(0, max);
}

function parseReport(text: string): ReportBody {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced?.[1] ?? text;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Report was not JSON");
  const parsed = JSON.parse(raw.slice(start, end + 1)) as unknown;
  if (!parsed || typeof parsed !== "object") throw new Error("Report was not JSON");
  const row = parsed as Record<string, unknown>;
  const summary = typeof row.summary === "string" ? clip(row.summary, 1200) : "";
  if (!summary) throw new Error("Report missing summary");
  const themes = Array.isArray(row.themes)
    ? row.themes.slice(0, 8).flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const theme = item as Record<string, unknown>;
        const issue = typeof theme.issue === "string" ? clip(theme.issue, 160) : "";
        if (!issue) return [];
        const severity = SEVERITIES.find((level) => level === theme.severity) ?? "medium";
        const frequency = typeof theme.frequency === "number" && theme.frequency > 0 ? Math.round(theme.frequency) : 1;
        return [{ issue, frequency, severity }];
      })
    : [];
  const recommendedActions = Array.isArray(row.recommendedActions)
    ? row.recommendedActions.filter((item): item is string => typeof item === "string").map((item) => clip(item, 200)).slice(0, 5)
    : [];
  const healthDelta = typeof row.healthDelta === "number" ? Math.max(-10, Math.min(10, row.healthDelta)) : 0;
  return { summary, themes, recommendedActions, healthDelta };
}

async function callModel(model: string, prompt: string, key: string): Promise<string> {
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "system",
          content:
            "You write PiProbe quest reports. Return JSON only with keys summary, themes, recommendedActions, healthDelta. themes items have issue, frequency, severity (low, medium, or high). Do not include tester names or identifying quotes. healthDelta is a number from -10 to 10.",
        },
        { role: "user", content: prompt },
      ],
    }),
  });
  if (response.status === 429 || response.status >= 500) {
    throw new Error(`retry ${response.status}`);
  }
  if (!response.ok) throw new Error(`model ${response.status}`);
  const body = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new Error("empty report");
  return content;
}

function nextHealth(prev: number, delta: number, priorReports: number): number {
  const sample = Math.min(100, Math.max(0, 50 + delta * 5));
  if (priorReports === 0) return sample;
  return Math.round((prev * 0.6 + sample * 0.4) * 10) / 10;
}

export async function ensureReport(questId: string): Promise<{ status: "ready" | "waiting" | "failed"; summary?: string; message?: string }> {
  const existing = await prisma.aiReport.findUnique({ where: { questId } });
  if (existing) return { status: "ready", summary: existing.summary };
  const quest = await prisma.quest.findUnique({ where: { id: questId }, include: { app: true } });
  if (!quest || quest.status !== "CLOSED") return { status: "waiting" };
  const open = await prisma.submission.count({ where: { questId, status: { in: ["PENDING", "FLAGGED"] } } });
  if (open > 0) return { status: "waiting" };
  const approved = await prisma.submission.findMany({
    where: { questId, status: { in: ["APPROVED", "AUTO_APPROVED"] } },
    orderBy: { createdAt: "asc" },
    take: 15,
  });
  const body = approved.length === 0 ? emptyReport() : await modelReport(questId, quest.title, approved);
  if (!body) return { status: "failed", message: "OpenRouter could not write this report" };
  const prior = await prisma.aiReport.count({ where: { quest: { appId: quest.appId } } });
  const healthScore = nextHealth(quest.app.healthScore, body.healthDelta, prior);
  try {
    await prisma.$transaction([
      prisma.aiReport.create({
        data: {
          questId,
          summary: body.summary,
          themes: body.themes,
          recommendedActions: body.recommendedActions,
          healthDelta: body.healthDelta,
          model: body.model,
        },
      }),
      prisma.app.update({ where: { id: quest.appId }, data: { healthScore } }),
    ]);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const saved = await prisma.aiReport.findUnique({ where: { questId } });
      return { status: "ready", summary: saved?.summary };
    }
    throw error;
  }
  return { status: "ready", summary: body.summary };
}

function emptyReport(): ReportBody & { model: string } {
  return {
    summary: "No approved submissions were available for this quest.",
    themes: [],
    recommendedActions: [],
    healthDelta: 0,
    model: "none",
  };
}

async function modelReport(
  questId: string,
  title: string,
  rows: Array<{ stepsDone: string; issuesFound: string; rating: number; freeText: string }>,
): Promise<(ReportBody & { model: string }) | null> {
  const key = getConfig().openrouterKey;
  if (!key) return null;
  const packed = rows
    .map((row, index) =>
      [
        `#${index + 1} rating ${row.rating}`,
        `steps: ${clip(row.stepsDone, 800)}`,
        `issues: ${clip(row.issuesFound, 800)}`,
        `notes: ${clip(row.freeText, 800)}`,
      ].join("\n"),
    )
    .join("\n\n");
  const prompt = `Quest: ${clip(title, 80)}\n\n${packed}`;
  let last = "OpenRouter failed";
  for (const model of modelOrder(questId)) {
    try {
      const text = await callModel(model, prompt, key);
      const report = parseReport(text);
      return { ...report, model };
    } catch (error) {
      last = error instanceof Error ? error.message : last;
      logger.info({ questId, model, reason: last }, "report model skipped");
    }
  }
  return null;
}

function featureLines(instructions: string): string[] {
  return instructions
    .split("\n")
    .map((line) => line.replace(/\*\*/g, "").replace(/^[\s*\-–—]+/, "").trim())
    .filter((line) => line.length > 0)
    .slice(0, 8);
}

export async function scorecard(appId: string) {
  const app = await prisma.app.findUnique({ where: { id: appId } });
  if (!app) return null;
  const reports = await prisma.aiReport.findMany({
    where: { quest: { appId } },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  const merged = new Map<string, Theme>();
  for (const report of reports) {
    const themes = Array.isArray(report.themes) ? report.themes : [];
    for (const item of themes) {
      if (!item || typeof item !== "object") continue;
      const theme = item as Record<string, unknown>;
      const issue = typeof theme.issue === "string" ? theme.issue : "";
      if (!issue) continue;
      const severity = SEVERITIES.find((level) => level === theme.severity) ?? "medium";
      const frequency = typeof theme.frequency === "number" ? theme.frequency : 1;
      const key = issue.toLowerCase();
      const prev = merged.get(key);
      merged.set(key, prev ? { ...prev, frequency: prev.frequency + frequency } : { issue, frequency, severity });
    }
  }
  const questCount = await prisma.quest.count({ where: { appId, status: { in: ["ACTIVE", "CLOSED", "FUNDED"] } } });
  const briefs = await prisma.quest.findMany({
    where: { appId, status: { not: "CANCELLED" } },
    select: { title: true, instructions: true },
    orderBy: { createdAt: "desc" },
    take: 6,
  });
  const features = briefs.flatMap((quest) => {
    const lines = featureLines(quest.instructions);
    return lines.length === 0 ? [] : [{ title: quest.title, lines }];
  });
  return {
    app: { id: app.id, name: app.name, url: app.url, healthScore: app.healthScore },
    questCount,
    features,
    themes: [...merged.values()].sort((a, b) => b.frequency - a.frequency).slice(0, 8),
  };
}

export async function reportWaitingQuests(): Promise<void> {
  const quests = await prisma.quest.findMany({ where: { status: "CLOSED", aiReport: null }, select: { id: true } });
  for (const quest of quests) {
    await ensureReport(quest.id);
  }
}
