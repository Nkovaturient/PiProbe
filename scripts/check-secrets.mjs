import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const markers = ["sk-or-" + "v1-", "sk-" + "ant-"];
const seed = /S[A-Z0-9]{55}/;

export function textHasSecret(text) {
  if (seed.test(text)) return true;
  return markers.some((marker) => text.includes(marker));
}

export function isBlockedEnvFile(path) {
  const base = path.split("/").pop() ?? path;
  if (base === ".env.example") return false;
  return base === ".env" || base.startsWith(".env.");
}

function stagedFiles() {
  try {
    const out = execSync("git diff --cached --name-only --diff-filter=ACM", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return out
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function main() {
  const hits = [];
  for (const file of stagedFiles()) {
    if (isBlockedEnvFile(file)) {
      hits.push(file);
      continue;
    }
    let text = "";
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    if (textHasSecret(text)) hits.push(file);
  }
  if (hits.length > 0) {
    process.stderr.write(`Refusing commit. Secret-like content in:\n${hits.join("\n")}\n`);
    process.exit(1);
  }
}

const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : "";
if (import.meta.url === entry) main();
