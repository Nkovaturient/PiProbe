import { Prisma } from "@prisma/client";
import { formatPi, parsePi } from "@piprobe/shared";

export function dec(amount: string): Prisma.Decimal {
  return new Prisma.Decimal(formatPi(parsePi(amount)));
}

export function textMoney(amount: { toString(): string } | string | number): string {
  return formatPi(parsePi(amount.toString()));
}

export function units(amount: { toString(): string } | string | number): bigint {
  return parsePi(amount.toString());
}
