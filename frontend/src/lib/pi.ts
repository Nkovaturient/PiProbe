"use client";

import { api } from "./api";

type PiPayment = { identifier: string; transaction?: { txid?: string } | null };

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

export function bootPi() {
  if (!window.Pi || booted) return Boolean(window.Pi);
  window.Pi.init({ version: "2.0", sandbox: process.env.NEXT_PUBLIC_PI_SANDBOX !== "false" });
  booted = true;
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
  await api("/api/auth/session", {
    method: "POST",
    body: JSON.stringify({ accessToken: auth.accessToken }),
  });
  if (incomplete) {
    const payment: PiPayment = incomplete;
    await api("/api/payments/incomplete", {
      method: "POST",
      body: JSON.stringify({ paymentId: payment.identifier, txid: payment.transaction?.txid }),
    });
  }
}

export function fundQuest(quest: { id: string; title: string; totalFunded: string }) {
  if (!bootPi() || !window.Pi) {
    return Promise.reject(new Error("Open PiProbe in the Pi Sandbox to fund a quest."));
  }
  return new Promise<void>((resolve, reject) => {
    window.Pi?.createPayment(
      {
        amount: Number(quest.totalFunded),
        memo: `PiProbe ${quest.title}`.slice(0, 100),
        metadata: { questId: quest.id },
      },
      {
        onReadyForServerApproval: async (paymentId) => {
          await api("/api/payments/approve", { method: "POST", body: JSON.stringify({ paymentId }) });
        },
        onReadyForServerCompletion: async (paymentId, txid) => {
          await api("/api/payments/complete", { method: "POST", body: JSON.stringify({ paymentId, txid }) });
          resolve();
        },
        onCancel: () => reject(new Error("Payment cancelled")),
        onError: (error) => reject(error instanceof Error ? error : new Error("Payment failed")),
      },
    );
  });
}
