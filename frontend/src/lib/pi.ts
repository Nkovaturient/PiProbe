"use client";

import { fundingSessionBlock, missingPaymentKeyMessage, type PiNetwork, type PublicUser } from "@piprobe/shared";
import { api } from "./api";

type PiPayment = {
  identifier: string;
  transaction?: { txid?: string } | null;
  metadata?: { questId?: unknown };
};

type PiSdk = {
  init: (config: { version: string; sandbox?: boolean }) => void;
  authenticate: (
    scopes: string[],
    onIncompletePaymentFound: (payment: PiPayment) => void,
  ) => Promise<{ accessToken: string; user: { uid: string; username: string } }>;
  createPayment: (
    data: { amount: number; memo: string; metadata: Record<string, unknown> },
    callbacks: {
      onReadyForServerApproval: (paymentId: string) => void | Promise<void>;
      onReadyForServerCompletion: (paymentId: string, txid: string) => void | Promise<void>;
      onCancel: (paymentId: string) => void;
      onError: (error: Error) => void;
    },
  ) => void;
};

declare global {
  interface Window {
    Pi?: PiSdk;
  }
}

const SCOPES = ["username", "payments", "wallet_address"];
let booted = false;

/** Pi Sandbox loads your dev URL with ?sandbox=true and embeds it on sandbox.minepi.com. */
export function piSandboxMode(): boolean {
  if (typeof window === "undefined") {
    return process.env.NEXT_PUBLIC_PI_SANDBOX !== "false";
  }
  if (window.location.search.includes("sandbox=true")) return true;
  if (document.referrer.includes("sandbox.minepi.com")) return true;
  return process.env.NEXT_PUBLIC_PI_SANDBOX !== "false";
}

export function bootPi() {
  if (!window.Pi) return false;
  const sandbox = piSandboxMode();
  if (!booted) {
    window.Pi.init({ version: "2.0", sandbox });
    booted = true;
  }
  return true;
}

export async function signInWithPi() {
  if (!bootPi() || !window.Pi) {
    throw new Error("Open PiProbe in the Pi Sandbox to sign in.");
  }
  let incomplete: PiPayment | null = null;
  const auth = await window.Pi.authenticate(SCOPES, (payment) => {
    incomplete = payment;
  });
  const session = await api<{ user: PublicUser }>("/api/auth/session", {
    method: "POST",
    body: JSON.stringify({ accessToken: auth.accessToken }),
  });
  if (incomplete) {
    const payment: PiPayment = incomplete;
    const questId = typeof payment.metadata?.questId === "string" ? payment.metadata.questId : undefined;
    await api("/api/payments/incomplete", {
      method: "POST",
      body: JSON.stringify({ paymentId: payment.identifier, txid: payment.transaction?.txid, questId }),
    });
  }
  return session;
}

export function fundQuest(quest: {
  id: string;
  title: string;
  totalFunded: string;
  network: PiNetwork;
  fundingConfigured: boolean;
}) {
  if (!quest.fundingConfigured) {
    return Promise.reject(new Error(missingPaymentKeyMessage(quest.network)));
  }
  const blocked = fundingSessionBlock(quest.network, piSandboxMode());
  if (blocked) return Promise.reject(new Error(blocked));
  if (!bootPi() || !window.Pi) {
    return Promise.reject(new Error("Open PiProbe in the Pi Sandbox to fund a quest."));
  }
  return new Promise<void>((resolve, reject) => {
    const fail = (error: unknown) => {
      reject(error instanceof Error ? error : new Error("Payment failed"));
    };
    window.Pi?.createPayment(
      {
        amount: Number(quest.totalFunded),
        memo: `PiProbe ${quest.title}`.slice(0, 100),
        metadata: { questId: quest.id },
      },
      {
        onReadyForServerApproval: (paymentId) => {
          void api("/api/payments/approve", {
            method: "POST",
            body: JSON.stringify({ paymentId, questId: quest.id }),
          }).catch(fail);
        },
        onReadyForServerCompletion: (paymentId, txid) => {
          void api("/api/payments/complete", {
            method: "POST",
            body: JSON.stringify({ paymentId, txid, questId: quest.id }),
          })
            .then(() => resolve())
            .catch(fail);
        },
        onCancel: () => reject(new Error("Payment cancelled")),
        onError: (error) => fail(error),
      },
    );
  });
}
