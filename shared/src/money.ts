const SCALE = 10_000_000n;

export function parsePi(value: string | number): bigint {
  const text = typeof value === "number" ? value.toFixed(7) : value.trim();
  const negative = text.startsWith("-");
  const raw = negative ? text.slice(1) : text;
  if (!/^\d+(\.\d{1,7})?$/.test(raw)) {
    throw new Error("Invalid Pi amount");
  }
  const [whole, frac = ""] = raw.split(".");
  const fracPadded = (frac + "0000000").slice(0, 7);
  const units = BigInt(whole) * SCALE + BigInt(fracPadded);
  return negative ? -units : units;
}

export function formatPi(units: bigint): string {
  const negative = units < 0n;
  const abs = negative ? -units : units;
  const whole = abs / SCALE;
  const frac = (abs % SCALE).toString().padStart(7, "0").replace(/0+$/, "");
  const body = frac.length === 0 ? whole.toString() : `${whole.toString()}.${frac}`;
  return negative ? `-${body}` : body;
}

export function piAmountsEqual(a: string | number, b: string | number): boolean {
  return parsePi(a) === parsePi(b);
}

export type QuestQuote = {
  rewardPerSlot: string;
  pool: string;
  fee: string;
  total: string;
};

export function quoteQuest(slots: number, rewardPerSlot: string): QuestQuote {
  if (!Number.isInteger(slots) || slots < 1 || slots > 50) {
    throw new Error("Slots must be an integer from 1 to 50");
  }
  const unit = parsePi(rewardPerSlot);
  if (unit < parsePi("0.01")) {
    throw new Error("Reward per slot must be at least 0.01 Pi");
  }
  const pool = unit * BigInt(slots);
  const total = (pool * 110n) / 100n;
  const fee = total - pool;
  return {
    rewardPerSlot: formatPi(unit),
    pool: formatPi(pool),
    fee: formatPi(fee),
    total: formatPi(total),
  };
}
