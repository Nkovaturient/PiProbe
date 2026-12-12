import type { QuestCategory } from "./models";

export const ROLES = ["DEV", "TESTER", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const QUEST_STATUSES = ["DRAFT", "FUNDING", "FUNDED", "ACTIVE", "CLOSED", "CANCELLED"] as const;
export type QuestStatus = (typeof QUEST_STATUSES)[number];

export const SUB_STATUSES = ["PENDING", "APPROVED", "REJECTED", "AUTO_APPROVED", "FLAGGED"] as const;
export type SubStatus = (typeof SUB_STATUSES)[number];

export const PAYOUT_STATUSES = ["PENDING", "SUBMITTED", "COMPLETED", "FAILED"] as const;
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

export type PublicUser = {
  id: string;
  piUsername: string;
  role: Role[];
  reputation: number;
  level: number;
  streak: number;
};

export type QuestView = {
  id: string;
  appId: string;
  appName: string;
  developerId: string;
  developerUsername: string;
  title: string;
  instructions: string;
  category: QuestCategory;
  slots: number;
  slotsTaken: number;
  rewardPerSlot: string;
  totalFunded: string;
  platformFee: string;
  status: QuestStatus;
  deadline: string;
  createdAt: string;
};

export type Scorecard = {
  app: { id: string; name: string; url: string; healthScore: number };
  questCount: number;
  themes: Array<{ issue: string; frequency: number; severity: string }>;
};

export const AUTO_APPROVE_MS = 72 * 60 * 60 * 1000;
export const RECONCILE_MS = 15 * 60 * 1000;
