import type { PiNetwork as DbNetwork } from "@prisma/client";
import { missingPaymentKeyMessage, piNetworkLabel, type PiNetwork } from "@piprobe/shared";
import { getConfig } from "../config.js";
import { HttpError } from "../errors.js";

type SecretPair = {
  apiKey: string | null;
  walletSeed: string | null;
  apiKeyName: string;
  seedName: string;
};

export function asPiNetwork(value: DbNetwork): PiNetwork {
  switch (value) {
    case "TESTNET":
    case "MAINNET":
      return value;
    default: {
      const unreachable: never = value;
      return unreachable;
    }
  }
}

function pair(network: PiNetwork): SecretPair {
  const config = getConfig();
  switch (network) {
    case "TESTNET":
      return {
        apiKey: config.piApiKey,
        walletSeed: config.walletSeed,
        apiKeyName: "PI_NETWORK_API_KEY",
        seedName: "PI_WALLET_SEED",
      };
    case "MAINNET":
      return {
        apiKey: config.piMainnetApiKey,
        walletSeed: config.piMainnetWalletSeed,
        apiKeyName: "PI_MAINNET_API_KEY",
        seedName: "PI_MAINNET_WALLET_SEED",
      };
    default: {
      const unreachable: never = network;
      return unreachable;
    }
  }
}

export function apiKeyReady(network: PiNetwork): boolean {
  return Boolean(pair(network).apiKey);
}

export function requireApiKey(network: PiNetwork): string {
  const secrets = pair(network);
  if (!secrets.apiKey) throw new HttpError(503, missingPaymentKeyMessage(network));
  return secrets.apiKey;
}

export function payoutReady(network: PiNetwork): boolean {
  const secrets = pair(network);
  return Boolean(secrets.apiKey && secrets.walletSeed);
}

export function requirePayoutSecrets(network: PiNetwork): { apiKey: string; walletSeed: string } {
  const secrets = pair(network);
  const missing: string[] = [];
  if (!secrets.apiKey) missing.push(secrets.apiKeyName);
  if (!secrets.walletSeed) missing.push(secrets.seedName);
  if (!secrets.apiKey || !secrets.walletSeed) {
    throw new HttpError(503, `Set ${missing.join(" and ")} before ${piNetworkLabel(network)} payouts`);
  }
  return { apiKey: secrets.apiKey, walletSeed: secrets.walletSeed };
}

export function seedEnvName(network: PiNetwork): string {
  switch (network) {
    case "TESTNET":
      return "PI_WALLET_SEED";
    case "MAINNET":
      return "PI_MAINNET_WALLET_SEED";
    default: {
      const unreachable: never = network;
      return unreachable;
    }
  }
}
