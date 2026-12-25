// repro.mjs — одна задача Arc Loop "arc check" над двумя CLI-транспортами.
import { Cli, Errors, z } from "incur";
import { Console, Effect, FileSystem, Layer, Option, Path, Runtime, Schema, Stdio, Terminal, Exit, Cause } from "effect";
import { ChildProcessSpawner } from "effect/process";
import { TestConsole } from "effect/testing";
import { Argument, CliError, Command, CommandSpec, Flag } from "effect/cli";

function action({ arc, options }) {
  const { address, target, sample, plan, question, hypothesis } = options;
  if (address && (target || sample || question || hypothesis || plan)) throw Error("SELECT_TARGET_OR_ADDRESS");
  if (!address && !target) throw Error("SELECT_TARGET_OR_ADDRESS");
  if (address) return { address, assignment: { target: "src/bad.ts", revision: "sha256:rev1" },
    result: { status: "FAILED", observed: "resumed saved response" } };
  return {
    address: arc + "/loop-000001/turn-000001/run-000001",
    assignment: { target, revision: "sha256:rev1", ...(sample ? { sample } : {}) },
    result: { status: target.endsWith("bad.ts") ? "FAILED" : "SATISFIED",
      observed: target.endsWith("bad.ts") ? "wrong value at line 3" : "all values valid" },
  };
}
const ctaFor = (arc, address) => ({
  description: "Inspect the returned evidence; stop, revise, or evaluate only as warranted.",
  commands: [
    { command: "arc show", args: { arc }, description: "Read this promise, the actual facts and remaining gaps." },
    { command: "arc verify", args: { arc }, options: { address }, description: "Reread this receipt by exact address without measuring." },
  ],
});

// ---------- Incur 0.12.1 ----------
const text = z.string().regex(/\S/);
const receipt = z.object({
  address: text,
  assignment: z.object({ target: text, revision: text, sample: text.optional() }),
  result: z.object({ status: z.enum(["SATISFIED", "FAILED"]), observed: text }),
});
let incurEffects = 0;
function makeIncur() {
  const arc = Cli.create("arc")
    .command("show", { description: "Read the promise.", args: z.object({ arc: text }),
      run: ({ args }) => ({ arcId: args.arc, position: { verdict: "open" } }) })
    .command("check", {
      description: "Measure one mapped local check.",
      args: z.object({ arc: text }),
      options: z.strictObject({ plan: text.optional(), target: text.optional(), sample: text.optional(), address: text.optional() }),
      output: receipt.meta({ type: "object" }),
      run: (c) => {
        try {
          const r = action({ arc: c.args.arc, options: c.options });
          incurEffects++;
          return c.ok(r, { cta: ctaFor(c.args.arc, r.address) });
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          const code = /^[A-Z_]+(?=:|$)/.exec(message)?.[0] ?? "INVALID_INPUT";
          throw new Errors.IncurError({ code, message, exitCode: 2, retryable: false });
        }
      },
    });
  return Cli.create("arc-loop", { version: "0.35.0", description: "Probe CLI", run: () => ({}), format: "json",
    sync: false, update: false, mcp: { tools: { discovery: "direct" } } }).command(arc);
}
async function runIncur(argv) {
  let out = "", exitCode = 0; incurEffects = 0;
  await makeIncur().serve(argv, { stdout: s => out += s, exit: c => { exitCode = c === 0 ? 0 : 2; } });
  return { exitCode, effects: incurEffects, out };
}

// ---------- Effect 4.2.1 effect/cli ----------
const NonBlank = Schema.String.check(Schema.isPattern(/\S/u));
let effectEffects = 0;
const opt = (n) => Flag.String(n).pipe(Flag.withSchema(NonBlank), Flag.optional);
const check = Command.make("check", {
  arc: Argument.String("arc").pipe(Argument.withSchema(NonBlank)),
  plan: opt("plan"), target: opt("target"), sample: opt("sample"), address: opt("address"),
}).pipe(
  Command.validate((input) => {
    const address = Option.getOrUndefined(input.address);
    const target = Option.getOrUndefined(input.target);
    const others = ["target", "sample", "plan"].some((k) => Option.isSome(input[k]));
    return (address && others) || (!address && !target)
      ? Effect.fail(new CliError.ValidationError({ message: "SELECT_TARGET_OR_ADDRESS" })) : Effect.void;
  }),
  Command.withHandler((input) => Effect.gen(function* () {
    const arc = input.arc;
    const r = action({ arc, options: {
      address: Option.getOrUndefined(input.address), target: Option.getOrUndefined(input.target),
      sample: Option.getOrUndefined(input.sample), plan: Option.getOrUndefined(input.plan) } });
    effectEffects++;
    // В effect/cli нет конверта, CTA, output-схемы и форматирования: обработчик печатает JSON сам.
    yield* Console.log(JSON.stringify({ ...r, cta: ctaFor(arc, r.address) }, null, 2));
  })),
);
const rootCmd = Command.make("arc-loop").pipe(
  Command.withSubcommands([Command.make("arc").pipe(Command.withSubcommands([check]))]));
const testLayer = (args) => Layer.mergeAll(
  FileSystem.layerNoop({}), Path.layer, Stdio.layerTest({ args: Effect.succeed(args) }),
  Layer.succeed(Terminal.Terminal, Terminal.make({ columns: Effect.succeed(80), rows: Effect.succeed(24),
    size: Effect.die("x"), readInput: Effect.die("x"), readLine: Effect.die("x"), display: () => Effect.void })),
  Layer.succeed(ChildProcessSpawner.ChildProcessSpawner, ChildProcessSpawner.make(() => Effect.die("x"))),
  TestConsole.layer,
);
async function runEffect(argv) {
  effectEffects = 0;
  return Effect.runPromise(Effect.gen(function* () {
    const exit = yield* Effect.exit(Command.runWith(rootCmd, { version: "0.35.0" })(argv));
    const logs = (yield* TestConsole.logLines).map(String);
    const errors = (yield* TestConsole.errorLines).map(String);
    let code = 0, tag = "Success";
    if (Exit.isFailure(exit)) {
      const e = Cause.squash(exit.cause);
      code = Runtime.getErrorExitCode(e);
      tag = e?._tag ?? String(e);
    }
    return { code, tag, effects: effectEffects, out: logs.join("\n"), errors: errors.join("\n") };
  }).pipe(Effect.provide(testLayer(argv))));
}
const cases = [
  ["arc", "check", "arc-000001", "--plan", "arc-000001/loop-000001/turn-000001", "--target", "src/bad.ts", "--sample", "s1"],
  ["arc", "check", "arc-000001", "--plan", "arc-000001/loop-000001/turn-000001"],
  ["arc", "check", "arc-000001", "--target", "src/good.ts", "--bogus", "x"],
  ["arc", "check", "arc-000001", "--address", "arc-000001/loop-000001/turn-000001/run-000001"],
];
const summary = [];
for (const argv of cases) {
  const inc = await runIncur([...argv, "--json"]);
  const eff = await runEffect(argv);
  summary.push({ argv: argv.join(" "),
    incur: { exitCode: inc.exitCode, effects: inc.effects, libraryCta: inc.out.includes('"cta"'),
      status: /"status": "([A-Z]+)"/.exec(inc.out)?.[1], code: /"code": "([A-Z0-9_]+)"/.exec(inc.out)?.[1] },
    effect: { exitCode: eff.code, tag: eff.tag, effects: eff.effects, libraryCta: false,
      handlerPrintedJson: eff.out.trimStart().startsWith("{"), errors: eff.errors.trim().split("\n")[1]?.trim() } });
}
console.log(JSON.stringify(summary, null, 2));
const schema = await runIncur(["arc", "check", "--schema", "--json"]);
const parsed = JSON.parse(schema.out);
console.log("incur --schema keys", Object.keys(parsed).join(","), "options.additionalProperties", parsed.options.additionalProperties);
const spec = CommandSpec.resolve(rootCmd, ["arc-loop", "arc", "check"]);
console.log("effect CommandSpec", Option.isSome(spec) ? spec.value.path.join(" ") + " localFlags=" +
  spec.value.flags.filter(f => f.scope._tag === "Local").map(f => f.name).join(",") : "none");
