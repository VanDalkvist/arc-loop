#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { createCli } from "../modules/cli/index.ts";
import { openStore } from "../modules/artifact-store/index.ts";
import { createInquiry } from "../modules/inquiry/index.ts";
import { createArcOutcomes } from "../modules/arc-outcome/index.ts";
import { createMemory, readProjectLesson } from "../modules/memory/index.ts";
import { type Instrument } from "../modules/records/index.ts";
import { identifyInstrument } from "../modules/instrument/index.ts";

// --mcp is Incur's native stdio server mode, not a one-shot shell command.
// The embedded CLI and persistent server must never change their host's exit status.
const argv = import.meta.main ? process.argv.slice(2) : [];
const shellExitPolicy = import.meta.main && !argv.includes("--mcp");
const store = openStore(process.cwd());
let identity: Instrument | undefined;
const inquiry = createInquiry(store, () => identity ??= identifyInstrument(), (id) => readProjectLesson(store, id));
const cli = createCli({
  inquiry,
  arcOutcomes: createArcOutcomes(store, inquiry),
  memory: createMemory(store, inquiry.readReceipt),
  version: JSON.parse(
    readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
  ).version,
  outcome: (result) => {
    if (shellExitPolicy && result.status !== "SATISFIED") process.exitCode = 1;
  },
});
export default cli;
if (import.meta.main)
  await cli.serve(argv, {
    exit: (code) => {
      process.exitCode = code === 0 ? 0 : 2;
    },
  });
