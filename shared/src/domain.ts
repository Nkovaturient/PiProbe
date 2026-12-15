import type { QuestCategory } from "./models";

export const ROLES = ["DEV", "TESTER", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const QUEST_STATUSES = ["DRAFT", "FUNDING", "FUNDED", "ACTIVE", "CLOSED", "CANCELLED"] as const;
export type QuestStatus = (typeof QUEST_STATUSES)[number];

export const SUB_STATUSES = ["PENDING", "APPROVED", "REJECTED", "AUTO_APPROVED", "FLAGGED"] as const;
export type SubStatus = (typeof SUB_STATUSES)[number];

export type SubmissionTone = "pending" | "accepted" | "rejected";

export function submissionMark(status: SubStatus): { label: string; tone: SubmissionTone } {
  switch (status) {
    case "PENDING":
    case "FLAGGED":
      return { label: "Pending", tone: "pending" };
    case "APPROVED":
    case "AUTO_APPROVED":
      return { label: "Accepted", tone: "accepted" };
    case "REJECTED":
      return { label: "Rejected", tone: "rejected" };
    default: {
      const unreachable: never = status;
      return unreachable;
    }
  }
}

export const PAYOUT_STATUSES = ["PENDING", "SUBMITTED", "COMPLETED", "FAILED"] as const;
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

export const PI_NETWORKS = ["TESTNET", "MAINNET"] as const;
export type PiNetwork = (typeof PI_NETWORKS)[number];

export function piNetworkLabel(network: PiNetwork): string {
  switch (network) {
    case "TESTNET":
      return "Testnet";
    case "MAINNET":
      return "Mainnet";
    default: {
      const unreachable: never = network;
      return unreachable;
    }
  }
}

export function piNetworkNotice(network: PiNetwork): string {
  switch (network) {
    case "TESTNET":
      return "Pioneers test this app on Pi Testnet. Funding and payouts use Test-Pi.";
    case "MAINNET":
      return "Pioneers test this app on Pi Mainnet. Funding and payouts move real Pi.";
    default: {
      const unreachable: never = network;
      return unreachable;
    }
  }
}

export function networkForSession(sandbox: boolean): PiNetwork {
  return sandbox ? "TESTNET" : "MAINNET";
}

export const PINET_APP_URL_MESSAGE = "Use the https address Pi gave this app, such as https://your-app.pinet.com.";

const PINET_LABEL = /^(?:[a-z0-9]|[a-z0-9][a-z0-9-]{0,61}[a-z0-9])$/;

export function piNetAppUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host.endsWith(".pinet.com")) return null;
  const label = host.slice(0, -".pinet.com".length);
  if (!PINET_LABEL.test(label)) return null;
  return url.toString();
}

export function missingPaymentKeyMessage(network: PiNetwork): string {
  switch (network) {
    case "TESTNET":
      return "Set PI_NETWORK_API_KEY before Testnet payments";
    case "MAINNET":
      return "Set PI_MAINNET_API_KEY before Mainnet payments";
    default: {
      const unreachable: never = network;
      return unreachable;
    }
  }
}

export function fundingSessionBlock(network: PiNetwork, sandbox: boolean): string | null {
  switch (network) {
    case "TESTNET":
      return sandbox ? null : "This quest is on Pi Testnet. Open it in the Pi Sandbox to fund Test-Pi.";
    case "MAINNET":
      return sandbox
        ? "This quest is on Pi Mainnet and moves real Pi. Open it outside the Sandbox to fund it."
        : null;
    default: {
      const unreachable: never = network;
      return unreachable;
    }
  }
}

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
  appUrl: string;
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
  network: PiNetwork;
  fundingConfigured: boolean;
  deadline: string;
  createdAt: string;
};

export type Scorecard = {
  app: { id: string; name: string; url: string; healthScore: number };
  questCount: number;
  features: Array<{ title: string; lines: string[] }>;
  themes: Array<{ issue: string; frequency: number; severity: string }>;
};

export const AUTO_APPROVE_MS = 72 * 60 * 60 * 1000;
export const RECONCILE_MS = 15 * 60 * 1000;
