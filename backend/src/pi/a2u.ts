import PiNetwork from "pi-backend";
import type { PaymentDTO } from "pi-backend/dist/types";
import { getConfig } from "../config.js";
import { HttpError } from "../errors.js";
import { coercePayments, isPiPayment, type PiPayment } from "./types.js";

let client: PiNetwork | null = null;
let queue: Promise<void> = Promise.resolve();

function sdk(): PiNetwork {
  if (client) return client;
  const { piApiKey, walletSeed } = getConfig();
  if (!piApiKey || !walletSeed) {
    throw new HttpError(503, "Set PI_NETWORK_API_KEY and PI_WALLET_SEED before payouts");
  }
  try {
    client = new PiNetwork(piApiKey, walletSeed);
  } catch {
    throw new HttpError(503, "PI_WALLET_SEED failed format check");
  }
  return client;
}

async function exclusive<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function asPayment(value: PaymentDTO): PiPayment {
  if (!isPiPayment(value)) throw new HttpError(502, "Pi returned an unexpected payment");
  return value;
}

export function createA2UPayment(input: {
  amount: number;
  memo: string;
  metadata: Record<string, unknown>;
  uid: string;
}): Promise<string> {
  return exclusive(() => sdk().createPayment(input));
}

export function submitA2UPayment(paymentId: string): Promise<string> {
  return exclusive(() => sdk().submitPayment(paymentId));
}

export function completeA2UPayment(paymentId: string, txid: string): Promise<PiPayment> {
  return exclusive(async () => asPayment(await sdk().completePayment(paymentId, txid)));
}

export function getA2UPayment(paymentId: string): Promise<PiPayment> {
  return exclusive(async () => asPayment(await sdk().getPayment(paymentId)));
}

export function incompleteA2UPayments(): Promise<PiPayment[]> {
  return exclusive(async () => coercePayments(await sdk().getIncompleteServerPayments()));
}

export function a2uConfigured(): boolean {
  const { piApiKey, walletSeed } = getConfig();
  return Boolean(piApiKey && walletSeed);
}
