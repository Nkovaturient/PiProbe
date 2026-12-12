import "./load-env.js";
import { start } from "./app.js";

start().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Server failed to start";
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
