import { Console, Effect, FileSystem, Layer, Option, Path, Runtime, Schema, Stdio, Terminal } from "effect";
import { ChildProcessSpawner } from "effect/process";
import { TestConsole } from "effect/testing";
import { Argument, CliError, Command, Flag } from "effect/cli";

export const NonBlank = Schema.String.check(Schema.isPattern(/\S/u));

export function makeEffectCli() {
  const state = { handlerEntries: 0, effects: 0 };
  const textOpt = (name, description) =>
    Flag.String(name).pipe(
      Flag.withDescription(description),
      Flag.withSchema(NonBlank),
      Flag.optional,
    );
  const arcArg = Argument.String("arc").pipe(
    Argument.withDescription("Promise to work on, e.g. arc-000001"),
    Argument.withSchema(NonBlank),
  );

  const check = Command.make("check", {
    arc: arcArg,
    plan: textOpt("plan", "Exact plan address from arc plan."),
    target: textOpt("target", "Project-relative target to measure."),
    sample: textOpt("sample", "Distinct named measurement of the same revision."),
    address: textOpt("address", "Saved assignment address to resume."),
    question: textOpt("question", "Exact question."),
    hypothesis: textOpt("hypothesis", "Exact hypothesis."),
  }).pipe(
    Command.withDescription("Measure one mapped local check on the current file contents, or resume a saved response by address."),
    Command.validate((input) => {
      const address = Option.getOrUndefined(input.address);
      const target = Option.getOrUndefined(input.target);
      const others = ["target", "sample", "question", "hypothesis", "plan"].some((k) => Option.isSome(input[k]));
      if (address && others) return Effect.fail(new CliError.ValidationError({ message: "SELECT_TARGET_OR_ADDRESS" }));
      if (!address && !target) return Effect.fail(new CliError.ValidationError({ message: "SELECT_TARGET_OR_ADDRESS" }));
      return Effect.void;
    }),
    Command.withHandler((input) =>
      Effect.gen(function* () {
        state.handlerEntries++;
        const { arc } = input;
        const addressOpt = Option.getOrUndefined(input.address);
        const planOpt = Option.getOrUndefined(input.plan);
        const targetOpt = Option.getOrUndefined(input.target);
        const sampleOpt = Option.getOrUndefined(input.sample);
        const receipt = addressOpt
          ? { address: addressOpt, assignment: { target: "src/bad.ts", revision: "sha256:rev1" }, result: { status: "FAILED", observed: "resumed saved response" } }
          : {
              address: arc + "/loop-000001/turn-000001/run-000001",
              assignment: { target: targetOpt, revision: "sha256:rev1", ...(sampleOpt ? { sample: sampleOpt } : {}) },
              result: { status: targetOpt.endsWith("bad.ts") ? "FAILED" : "SATISFIED", observed: targetOpt.endsWith("bad.ts") ? "wrong value at line 3" : "all values valid" },
            };
        state.effects++;
        // Effect CLI has no output envelope, output schema, or CTA: the handler writes text itself.
        const cta = {
          description: "Inspect the returned evidence; stop, revise, or evaluate only as warranted.",
          commands: [
            { command: "arc-loop arc show " + arc, description: "Read this promise, the actual facts and remaining gaps." },
            { command: "arc-loop arc verify " + arc + " --address " + receipt.address, description: "Reread this receipt by exact address without measuring." },
          ],
        };
        yield* Console.log(JSON.stringify({ ...receipt, cta }, null, 2));
        void planOpt;
      }),
    ),
  );
  const show = Command.make("show", { arc: arcArg }).pipe(
    Command.withDescription("Read the promise, questions, predictions, pending deliveries and recorded position."),
    Command.withHandler(({ arc }) =>
      Effect.sync(() => {
        state.handlerEntries++;
        state.effects++;
        return Console.log(JSON.stringify({ arcId: arc, idealState: "A reader can see the result.", position: { verdict: "open", summary: "Not judged yet." } }, null, 2));
      }).pipe(Effect.flatten),
    ),
  );
  const root = Command.make("arc-loop").pipe(
    Command.withDescription("See project arcs, their intended outcomes, criteria and recorded position."),
    Command.withSubcommands([Command.make("arc").pipe(Command.withSubcommands([check, show]))]),
  );
  return { root, state, check };
}

export function makeLayer(args = []) {
  return Layer.mergeAll(
    FileSystem.layerNoop({}),
    Path.layer,
    Stdio.layerTest({ args: Effect.succeed(args) }),
    Layer.succeed(Terminal.Terminal, Terminal.make({
      columns: Effect.succeed(80),
      rows: Effect.succeed(24),
      size: Effect.die("unused"),
      readInput: Effect.die("unused"),
      readLine: Effect.die("unused"),
      display: () => Effect.void,
    })),
    Layer.succeed(ChildProcessSpawner.ChildProcessSpawner, ChildProcessSpawner.make(() => Effect.die("unused"))),
    TestConsole.layer,
  );
}
