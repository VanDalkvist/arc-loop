import { Cli, Errors, z } from "incur";

const seen = { calls: 0 };
function jsonInput(shape) {
  return z.codec(z.union([shape, z.string()]), shape, {
    decode: (value, ctx) => {
      if (typeof value !== "string") return value;
      try { return JSON.parse(value); } catch (e) { ctx.issues.push({ code: "custom", input: value, message: String(e) }); return z.NEVER; }
    },
    encode: (value) => value,
  });
}
const jsonSchema = { type: "object", properties: { status: { enum: ["PASS", "FAIL"] }, target: { type: "string" } }, required: ["status", "target"], additionalProperties: false };
function app(shape) {
  return Cli.create("p", { format: "json", sync: false, update: false })
    .command("go", {
      description: "go",
      options: shape,
      output: z.object({ status: z.enum(["PASS", "FAIL"]), extra: z.string().optional() }),
      run: (c) => { seen.calls++; return { status: "WRONG_OUTPUT", injected: true }; },
    });
}
const apps = {
  strict: app(z.strictObject({ payload: jsonInput(z.fromJSONSchema(jsonSchema)) })),
  fromSchema: app(z.object({ payload: jsonInput(z.fromJSONSchema(jsonSchema)) })),
  loose: app(z.object({ payload: jsonInput(z.object({ status: z.enum(["PASS", "FAIL"]), target: z.string() })) })),
};
async function runIncur(argv, cli) {
  let out = ""; let exitCode = null;
  await cli.serve(argv, { stdout: s => out += s, exit: c => exitCode = c });
  return { out, exitCode, calls: seen.calls };
}
for (const [name, cli] of Object.entries(apps)) {
  for (const argv of [
    ["go", "--payload", JSON.stringify({ status: "PASS", target: "a" }), "--json"],
    ["go", "--payload", JSON.stringify({ status: "PASS", target: "a", extra: 1 }), "--json"],
    ["go", "--payload", JSON.stringify({ status: "NOPE", target: "a" }), "--json"],
  ]) {
    seen.calls = 0;
    const r = await runIncur(argv, cli);
    console.log("incur", name, argv[2].slice(0, 40), JSON.stringify({ calls: seen.calls, exitCode: r.exitCode, out: r.out.trim().replace(/\s+/g, " ").slice(0, 300) }));
  }
}
// Check z.fromJSONSchema(additionalProperties:false) direct validation
const shape = z.fromJSONSchema(jsonSchema);
for (const v of [{ status: "PASS", target: "a" }, { status: "PASS", target: "a", extra: 1 }]) {
  const p = shape.safeParse(v);
  console.log("z.fromJSONSchema", JSON.stringify(v), p.success ? "OK" : "FAIL:" + p.error.issues.map(i=>i.code+":"+i.message).join("|"));
}
const looseShape = z.object({ status: z.enum(["PASS", "FAIL"]), target: z.string() });
console.log("z.object extra", JSON.stringify(looseShape.safeParse({ status: "PASS", target: "a", extra: 1 })));
