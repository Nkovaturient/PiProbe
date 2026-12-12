import { parsePi } from "./money";

export const LEDGER_TYPES = ["FUND", "HOLD", "PAY", "REFUND", "FEE"] as const;
export type LedgerType = (typeof LEDGER_TYPES)[number];

export type LedgerRow = { type: LedgerType; amount: string };

export type LedgerBalances = {
  funded: bigint;
  held: bigint;
  paid: bigint;
  refunded: bigint;
  fee: bigint;
  balanced: boolean;
};

export function ledgerBalances(rows: readonly LedgerRow[]): LedgerBalances {
  const sum = (type: LedgerType) =>
    rows.filter((row) => row.type === type).reduce((total, row) => total + parsePi(row.amount), 0n);
  const funded = sum("FUND");
  const held = sum("HOLD");
  const paid = sum("PAY");
  const refunded = sum("REFUND");
  const fee = sum("FEE");
  return {
    funded,
    held,
    paid,
    refunded,
    fee,
    balanced: funded === held + paid + refunded + fee,
  };
}

export function assertLedgerType(type: string): LedgerType {
  switch (type) {
    case "FUND":
    case "HOLD":
    case "PAY":
    case "REFUND":
    case "FEE":
      return type;
    default: {
      const unexpected: never = type as never;
      throw new Error(`Unknown ledger type ${String(unexpected)}`);
    }
  }
}
