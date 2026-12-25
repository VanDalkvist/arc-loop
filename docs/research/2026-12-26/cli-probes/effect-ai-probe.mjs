import { Effect, Layer, Schema } from "effect";
import { McpProtocol, McpServer, McpTest, Tool, Toolkit } from "effect/ai";

const Session = Schema.Struct({
  arc: Schema.String,
  plan: Schema.optionalKey(Schema.String),
  target: Schema.optionalKey(Schema.String),
  sample: Schema.optionalKey(Schema.String),
  address: Schema.optionalKey(Schema.String),
});
const Receipt = Schema.Struct({
  address: Schema.String,
  assignment: Schema.Struct({ target: Schema.String, revision: Schema.String }),
  result: Schema.Struct({ status: Schema.Literals(["SATISFIED", "FAILED"]), observed: Schema.String }),
});
let entries = 0, effects = 0;
const ArcCheck = Tool.make("arc_check", {
  description: "Measure one mapped local check...",
  parameters: Session,
  success: Receipt,
});
const tools = Toolkit.make(ArcCheck);
const registration = McpServer.toolkit(tools).pipe(
  Layer.provide(tools.toLayer({
    arc_check: (p) => Effect.sync(() => {
      entries++;
      const address = p.address, target = p.target;
      if (address && (target || p.sample || p.plan)) throw new Error("SELECT_TARGET_OR_ADDRESS");
      if (!address && !target) throw new Error("SELECT_TARGET_OR_ADDRESS");
      effects++;
      return address
        ? { address, assignment: { target: "src/bad.ts", revision: "sha256:rev1" }, result: { status: "FAILED", observed: "resumed saved response" } }
        : { address: p.arc + "/loop-000001/turn-000001/run-000001", assignment: { target, revision: "sha256:rev1" }, result: { status: target.endsWith("bad.ts") ? "FAILED" : "SATISFIED", observed: "wrong value at line 3" } };
    }),
  })),
);
const program = Effect.gen(function* () {
  const client = yield* McpTest.makeClient(registration, { protocols: [McpProtocol.v2025_11_25] });
  const list = yield* client.listTools({});
  console.log("LIST", JSON.stringify(list.tools.map(t => ({ name: t.name, input: t.inputSchema, output: t.outputSchema ? "yes" : null }))));
  const calls = [
    { name: "arc_check", arguments: { arc: "arc-000001", plan: "arc-000001/loop-000001/turn-000001", target: "src/bad.ts", sample: "s1" } },
    { name: "arc_check", arguments: { arc: "arc-000001", plan: "arc-000001/loop-000001/turn-000001" } },
    { name: "arc_check", arguments: { arc: "arc-000001", target: "src/bad.ts", extra: 1 } },
    { name: "arc_check", arguments: {} },
  ];
  for (const c of calls) {
    entries = 0; effects = 0;
    try {
      const r = yield* client.callTool(c);
      console.log("CALL", JSON.stringify(c.arguments), "=>", JSON.stringify({ entries, effects, result: r }).slice(0, 1200));
    } catch (e) {
      console.log("CALL", JSON.stringify(c.arguments), "THREW", String(e), JSON.stringify({ entries, effects }));
    }
  }
}).pipe(Effect.scoped);
await Effect.runPromise(program);
