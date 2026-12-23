import { readFileSync } from "node:fs";
import { createCli } from "../modules/cli/index.ts";
import { openStore } from "../modules/artifact-store/index.ts";
import { createInquiry } from "../modules/inquiry/index.ts";
import { createMemory } from "../modules/memory/index.ts";
import { parse } from "../modules/records/index.ts";

const store = openStore(process.cwd());
const inquiry = createInquiry(store);
const cli = createCli({
  inquiry,
  memory: createMemory(store, inquiry),
  version: JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  ).version,
  input: () => {
    if (process.stdin.isTTY) throw Error("EXPECTED_JSON_STDIN");
    return parse(readFileSync(0));
  },
  outcome: (result) => {
    if (result.status !== "SATISFIED") process.exitCode = 1;
  },
});
export default cli;
if (import.meta.main)
  await cli.serve(process.argv.slice(2), {
    exit: (code) => {
      process.exitCode = code === 0 ? 0 : 2;
    },
  });
