export type AppConfig = {
  jwtSecret: Uint8Array;
  piApiKey: string | null;
  walletSeed: string | null;
  piMainnetApiKey: string | null;
  piMainnetWalletSeed: string | null;
  openrouterKey: string | null;
  appBaseUrl: string;
  adminPiUid: string | null;
  cookieSecure: boolean;
  port: number;
};

function nonempty(...names: string[]): string | null {
  for (const name of names) {
    const value = process.env[name];
    if (value && value.trim() !== "") return value.trim();
  }
  return null;
}

let cached: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (cached) return cached;
  if (!nonempty("DATABASE_URL")) {
    throw new Error("Missing DATABASE_URL");
  }
  const jwt = nonempty("JWT_SECRET");
  if (!jwt || jwt.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters");
  }
  const appBaseUrl = nonempty("APP_BASE_URL") ?? "http://localhost:3000";
  const port = Number(nonempty("PORT") ?? "4000");
  cached = {
    jwtSecret: new TextEncoder().encode(jwt),
    piApiKey: nonempty("PI_NETWORK_API_KEY", "PI_API_KEY"),
    walletSeed: nonempty("PI_WALLET_SEED", "PI_WALLET_PRIVATE_SEED"),
    piMainnetApiKey: nonempty("PI_MAINNET_API_KEY"),
    piMainnetWalletSeed: nonempty("PI_MAINNET_WALLET_SEED"),
    openrouterKey: nonempty("OPENROUTER_API_KEY", "openrouter_API_KEY"),
    appBaseUrl,
    adminPiUid: nonempty("ADMIN_PI_UID"),
    cookieSecure: appBaseUrl.startsWith("https://"),
    port: Number.isInteger(port) ? port : 4000,
  };
  return cached;
}

export function secretFlags() {
  const config = getConfig();
  return {
    piApiKey: Boolean(config.piApiKey),
    walletSeed: Boolean(config.walletSeed),
    piMainnetApiKey: Boolean(config.piMainnetApiKey),
    piMainnetWalletSeed: Boolean(config.piMainnetWalletSeed),
    openrouter: Boolean(config.openrouterKey),
  };
}
