import type { PiNetwork } from "@piprobe/shared";
import { HttpError } from "../errors.js";
import { requireApiKey } from "./credentials.js";
import { isPiPayment, type PiPayment } from "./types.js";

const PI_API = "https://api.minepi.com/v2";

async function piRequest(
  network: PiNetwork,
  path: string,
  init?: { method?: string; body?: unknown },
): Promise<PiPayment> {
  const response = await fetch(`${PI_API}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      Authorization: `Key ${requireApiKey(network)}`,
      "Content-Type": "application/json",
    },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      parsed = null;
    }
  }
  if (!response.ok || !isPiPayment(parsed)) {
    const message =
      parsed && typeof parsed === "object" && "error" in parsed && typeof parsed.error === "string"
        ? parsed.error
        : "Pi Platform request failed";
    throw new HttpError(response.ok ? 502 : response.status, message);
  }
  return parsed;
}

export async function getPlatformPayment(network: PiNetwork, paymentId: string): Promise<PiPayment> {
  return piRequest(network, `/payments/${encodeURIComponent(paymentId)}`);
}

export async function approvePlatformPayment(network: PiNetwork, paymentId: string): Promise<PiPayment> {
  return piRequest(network, `/payments/${encodeURIComponent(paymentId)}/approve`, { method: "POST" });
}

export async function completePlatformPayment(network: PiNetwork, paymentId: string, txid: string): Promise<PiPayment> {
  return piRequest(network, `/payments/${encodeURIComponent(paymentId)}/complete`, {
    method: "POST",
    body: { txid },
  });
}

export async function cancelPlatformPayment(network: PiNetwork, paymentId: string): Promise<PiPayment> {
  return piRequest(network, `/payments/${encodeURIComponent(paymentId)}/cancel`, { method: "POST" });
}

export type VerifiedPioneer = {
  uid: string;
  username: string;
  walletAddress: string | null;
};

export async function verifyAccessToken(accessToken: string): Promise<VerifiedPioneer> {
  const response = await fetch(`${PI_API}/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) throw new HttpError(401, "Pi sign-in could not be verified");
  let body: unknown;
  try {
    body = (await response.json()) as unknown;
  } catch {
    throw new HttpError(401, "Pi sign-in could not be verified");
  }
  return parseMe(body);
}

function parseMe(body: unknown): VerifiedPioneer {
  if (!body || typeof body !== "object") throw new HttpError(401, "Pi sign-in could not be verified");
  const root = body as Record<string, unknown>;
  const user = root.user && typeof root.user === "object" ? (root.user as Record<string, unknown>) : root;
  const uid = typeof user.uid === "string" ? user.uid : "";
  if (!uid) throw new HttpError(401, "Pi sign-in could not be verified");
  const username = typeof user.username === "string" && user.username.length > 0 ? user.username : "Pioneer";
  const wallet =
    typeof root.wallet_address === "string"
      ? root.wallet_address
      : typeof user.wallet_address === "string"
        ? user.wallet_address
        : null;
  return { uid, username, walletAddress: wallet };
}
