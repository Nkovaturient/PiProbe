import PiNetwork from "pi-backend";
import type { PaymentDTO } from "pi-backend/dist/types";
import type { PiNetwork as QuestNetwork } from "@piprobe/shared";
import { HttpError } from "../errors.js";
import { payoutReady, requirePayoutSecrets, seedEnvName } from "./credentials.js";
import { coercePayments, isPiPayment, type PiPayment } from "./types.js";

const clients = new Map<QuestNetwork, PiNetwork>();
const queues = new Map<QuestNetwork, Promise<void>>();

function sdk(network: QuestNetwork): PiNetwork {
  const existing = clients.get(network);
  if (existing) return existing;
  const { apiKey, walletSeed } = requirePayoutSecrets(network);
  try {
    const created = new PiNetwork(apiKey, walletSeed);
    clients.set(network, created);
    return created;
  } catch {
    throw new HttpError(503, `${seedEnvName(network)} failed format check`);
  }
}

async function exclusive<T>(network: QuestNetwork, work: () => Promise<T>): Promise<T> {
  const previous = queues.get(network) ?? Promise.resolve();
  const run = previous.then(work, work);
  queues.set(
    network,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );
  return run;
}

function asPayment(value: PaymentDTO): PiPayment {
  if (!isPiPayment(value)) throw new HttpError(502, "Pi returned an unexpected payment");
  return value;
}

export function createA2UPayment(
  network: QuestNetwork,
  input: {
    amount: number;
    memo: string;
    metadata: Record<string, unknown>;
    uid: string;
  },
): Promise<string> {
  return exclusive(network, () => sdk(network).createPayment(input));
}

export function submitA2UPayment(network: QuestNetwork, paymentId: string): Promise<string> {
  return exclusive(network, () => sdk(network).submitPayment(paymentId));
}

export function completeA2UPayment(network: QuestNetwork, paymentId: string, txid: string): Promise<PiPayment> {
  return exclusive(network, async () => asPayment(await sdk(network).completePayment(paymentId, txid)));
}

export function getA2UPayment(network: QuestNetwork, paymentId: string): Promise<PiPayment> {
  return exclusive(network, async () => asPayment(await sdk(network).getPayment(paymentId)));
}

export function incompleteA2UPayments(network: QuestNetwork): Promise<PiPayment[]> {
  return exclusive(network, async () => coercePayments(await sdk(network).getIncompleteServerPayments()));
}

export function a2uConfigured(network: QuestNetwork): boolean {
  return payoutReady(network);
}
