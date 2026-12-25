import { appendFileSync } from "node:fs";
import { makeApp } from "./incur-app.mjs";

const disabled = (process.env.PROBE_DISABLED ?? "").split(",").filter(Boolean);
const logPath = process.env.PROBE_LOG;
const log = logPath ? (name) => appendFileSync(logPath, name + "\n") : undefined;
const app = makeApp(process.argv.slice(2), { log, disabled });
await app.cli.serve(process.argv.slice(2), {
  exit: (code) => { process.exitCode = code === 0 ? 0 : 2; },
});
