import { visit } from "jsonc-parser";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { Effect } from "effect";
import {
  ordered,
  reconcile,
  type Plan,
  type Assignment,
  type Observations,
} from "../modules/run/index.ts";
import { bytes, digest, directory, put, read, validate } from "./store.ts";

const usage = [
  "plan < plan.json",
  "start LOOP RUN TARGET REVISION",
  "finish LOOP RUN < observations.json",
  "verify LOOP RUN",
];
function input(): unknown {
  if (process.stdin.isTTY) throw Error("EXPECTED_JSON_STDIN");
  const raw = new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(0));
  // JSON.parse alone silently keeps the last value of a repeated key.
  const value = JSON.parse(raw);
  const keys: Set<string>[] = [];
  visit(
    raw,
    {
      onObjectBegin() {
        keys.push(new Set());
      },
      onObjectProperty(name) {
        const current = keys[keys.length - 1];
        if (current.has(name)) throw Error("DUPLICATE_KEY");
        current.add(name);
      },
      onObjectEnd() {
        keys.pop();
      },
      onError() {
        throw Error("INVALID_JSON");
      },
    },
    { disallowComments: true },
  );
  return value;
}
function loopParts(id: string) {
  if (!/^loop-[0-9]{6}$/.test(id)) throw Error("INVALID_LOOP_ID");
  return [".arc-loop", "loops", id];
}
function unique(plan: Plan) {
  if (new Set(plan.checks.map((c) => c.id)).size !== plan.checks.length)
    throw Error("DUPLICATE_CHECK");
}
function main() {
  const { positionals: args, values } = parseArgs({
    allowPositionals: true,
    options: { help: { type: "boolean" }, version: { type: "boolean" } },
  });
  if (values.help)
    return {
      usage,
      root: ".arc-loop/loops",
      exit: {
        0: "stored or satisfied",
        1: "failed or incomplete",
        2: "invalid input, conflict or I/O error",
      },
    };
  if (values.version)
    return {
      version: JSON.parse(
        readFileSync(new URL("../package.json", import.meta.url), "utf8"),
      ).version,
    };
  const [cmd, loopId, runId, target, revision] = args;
  const names = ["plan.json", "runs"];
  if (cmd === "plan" && args.length === 1) {
    const plan = validate<Plan>("plan", input());
    unique(plan);
    plan.checks = ordered(plan.checks);
    const dir = directory(loopParts(plan.loopId), names, true);
    put(dir, "plan", plan);
    return { loopId: plan.loopId, planSha256: digest(plan) };
  }
  if (!(
    (cmd === "start" && args.length === 5) ||
    (["finish", "verify"].includes(cmd) && args.length === 3)
  ))
    throw Error("USAGE: see --help");
  if (!/^run-[0-9]{6}$/.test(runId)) throw Error("INVALID_RUN_ID");
  const parts = loopParts(loopId);
  const plan = read<Plan>(directory(parts, names, false), "plan");
  unique(plan);
  if (
    plan.loopId !== loopId ||
    bytes(plan.checks) !== bytes(ordered(plan.checks))
  )
    throw Error("PLAN_MISMATCH");
  const common = { schemaVersion: 1 as const, loopId, runId };
  const expected = { ...common, planSha256: digest(plan), checks: plan.checks };
  const files = ["assignment.json", "observations.json", "result.json"];
  const dir = directory([...parts, "runs", runId], files, cmd === "start");
  if (cmd === "start") {
    const assignment = { ...expected, target, revision };
    if (
      !existsSync(join(dir, files[0])) &&
      files.slice(1).some((f) => existsSync(join(dir, f)))
    )
      throw Error("MISSING_ASSIGNMENT");
    put(dir, "assignment", assignment);
    return {
      assignment,
      observations: { ...common, assignmentSha256: digest(assignment) },
    };
  }
  const assignment = read<Assignment>(dir, "assignment");
  if (bytes({ ...assignment, ...expected }) !== bytes(assignment))
    throw Error("PLAN_MISMATCH");
  const obs =
    cmd === "finish"
      ? validate<Observations>("observations", input())
      : read<Observations>(dir, "observations");
  const evaluation = Effect.runSync(
    Effect.match(reconcile(assignment, digest(assignment), obs), {
      onFailure: (error) => {
        throw Error(error);
      },
      onSuccess: (value) => value,
    }),
  );
  const normalized = { ...obs, checks: ordered(obs.checks) };
  const result = {
    ...common,
    assignmentSha256: digest(assignment),
    observationsSha256: digest(normalized),
    ...evaluation,
  };
  if (cmd === "finish") {
    if (
      existsSync(join(dir, "result.json")) &&
      !existsSync(join(dir, "observations.json"))
    )
      throw Error("MISSING_OBSERVATIONS");
    put(dir, "observations", normalized);
    put(dir, "result", result);
  } else if (
    bytes(obs) !== bytes(normalized) ||
    bytes(read(dir, "result")) !== bytes(result)
  )
    throw Error("RESULT_MISMATCH");
  if (result.status !== "SATISFIED") process.exitCode = 1;
  return result;
}
try {
  process.stdout.write(bytes(main()));
} catch (error) {
  process.stderr.write(
    bytes({ error: error instanceof Error ? error.message : "UNKNOWN_ERROR" }),
  );
  process.exitCode = 2;
}
