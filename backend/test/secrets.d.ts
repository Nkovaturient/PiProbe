declare module "../../scripts/check-secrets.mjs" {
  export function textHasSecret(text: string): boolean;
  export function isBlockedEnvFile(path: string): boolean;
}
