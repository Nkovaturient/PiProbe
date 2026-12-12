import { existsSync, writeFileSync, chmodSync } from "node:fs";

if (!existsSync(".git")) {
  process.exit(0);
}

const hook = `#!/bin/sh
node scripts/check-secrets.mjs
`;
writeFileSync(".git/hooks/pre-commit", hook);
chmodSync(".git/hooks/pre-commit", 0o755);
