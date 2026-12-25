import { Effect, Exit, Cause, Runtime } from "effect";
import { TestConsole } from "effect/testing";
import { Command, Flag } from "effect/cli";
import { makeLayer } from "./effect-app.mjs";
let called = 0;
const cmd = Command.make("x", { name: Flag.String("name").pipe(Flag.withDefault("a")) }).pipe(
  Command.withHandler((input) => { called++; return Effect.succeed({ ok: true, data: { name: input.name } }); }),
);
const program = Effect.gen(function* () {
  const exit = yield* Effect.exit(Command.runWith(cmd, { version: "0.35.0" })(["--name", "b"]));
  const logs = yield* TestConsole.logLines;
  const errors = yield* TestConsole.errorLines;
  return { exit: Exit.isSuccess(exit) ? "success" : "failure", called, logs: logs.map(String), errors: errors.map(String) };
}).pipe(Effect.provide(makeLayer(["--name", "b"])));
console.log(JSON.stringify(await Effect.runPromise(program)));
