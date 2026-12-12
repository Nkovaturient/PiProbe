export type PiPayment = {
  identifier: string;
  user_uid: string;
  amount: number;
  memo: string;
  metadata: Record<string, unknown>;
  direction: "user_to_app" | "app_to_user";
  status: {
    developer_approved: boolean;
    transaction_verified: boolean;
    developer_completed: boolean;
    cancelled: boolean;
    user_cancelled: boolean;
  };
  transaction: { txid: string; verified: boolean; _link: string } | null;
};

export function isPiPayment(value: unknown): value is PiPayment {
  if (!value || typeof value !== "object") return false;
  const row = value as { identifier?: unknown; status?: unknown };
  return typeof row.identifier === "string" && typeof row.status === "object" && row.status !== null;
}

export function coercePayments(data: unknown): PiPayment[] {
  if (Array.isArray(data)) return data.filter(isPiPayment);
  if (!data || typeof data !== "object") return [];
  const bag = data as { incomplete_server_payments?: unknown };
  if (Array.isArray(bag.incomplete_server_payments)) return bag.incomplete_server_payments.filter(isPiPayment);
  return isPiPayment(data) ? [data] : [];
}

export function metaString(metadata: unknown, key: string): string | null {
  if (!metadata || typeof metadata !== "object") return null;
  const value = (metadata as Record<string, unknown>)[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}
