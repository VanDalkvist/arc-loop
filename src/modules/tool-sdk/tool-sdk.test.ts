import test from "node:test";
import assert from "node:assert/strict";
import { JsonSchema, Schema, SchemaRepresentation } from "effect";
import { z } from "incur";
import {
  ToolRole, ToolExecution, ToolDescriptor, ToolManifest, ToolContext,
  type ToolHandler, type ToolInputSchema, decodeToolManifest, toolManifestJsonSchema,
} from "./index.ts";

const fromPortable = (document: JsonSchema.JsonSchema) => {
  const schema = SchemaRepresentation.fromJsonSchemaDocument(JsonSchema.fromSchemaDraft2020_12(document), {patterns:"apply"});
  const decode = Schema.decodeUnknownResult(Schema.make<Schema.Codec<unknown>>(schema.ast), {onExcessProperty:"error"});
  return (value: unknown) => decode(value)._tag === "Success";
};

const inputSchema: ToolInputSchema = {
  type: "object",
  properties: { rule: { type: "string", pattern: "^AP-[0-9]{3}$" } },
  required: ["rule"],
  additionalProperties: false,
  "$defs": { unused: { enum: ["a", "b"] } },
  "x-fixture": { nested: [true, null, 3] },
};
const descriptor: ToolDescriptor = {
  id: "fixture-guide", role: "guide", execution: "inferential", purpose: "  🙂  ",
  inputSchema, entry: "./tools/inspect", export: "$guide",
};
const manifest: ToolManifest = { tools: [descriptor] };
const withField = (field: string, value: unknown) =>
  ({ tools: [{ ...descriptor, [field]: value }] });

interface Input { rule: string }
const implementation: ToolHandler<Input, { rule: string; project: string }> = (input, context) =>
  ({ rule: input.rule, project: context.projectDir });
void implementation;

test("SDK exposes inferred role and execution axes, decoder preserves provider JSON keywords", () => {
  const role: ToolRole = Schema.decodeUnknownSync(ToolRole)("gate");
  const execution: ToolExecution = Schema.decodeUnknownSync(ToolExecution)("inferential");
  assert.equal(role, "gate");
  assert.equal(execution, "inferential");
  assert.deepEqual(decodeToolManifest(manifest), manifest);
  assert.deepEqual(decodeToolManifest(manifest).tools[0].inputSchema, inputSchema);
  assert.deepEqual(Schema.decodeUnknownSync(ToolContext, { onExcessProperty: "error" })({
    projectDir: "/fixture", settings: { arbitrary: [1, null, false] },
  }), { projectDir: "/fixture", settings: { arbitrary: [1, null, false] } });
  // JSON schema fields are open JSON data; executable and semantic validity are host concerns.
  assert.throws(() => decodeToolManifest(withField("inputSchema", { type: "object", nested: { fn: () => 1 } })));
  assert.throws(() => decodeToolManifest(withField("inputSchema", { type: "object", n: Infinity })));
});

test("strict Effect manifest, published JSON and native Zod roundtrip agree on common wire subset", async () => {
  const cases: ReadonlyArray<[string, unknown, boolean]> = [
    ["valid", manifest, true],
    ["independent role/execution axes", { tools: [{ ...descriptor, role: "gate", execution: "inferential" }] }, true],
    ["empty", { tools: [] }, false],
    ["outer extra", { ...manifest, extra: true }, false],
    ["descriptor extra", withField("extra", "x"), false],
    ["invalid role", withField("role", "reviewer"), false],
    ["invalid execution", withField("execution", "gate"), false],
    ["invalid id", withField("id", "Invalid"), false],
    ["blank Unicode purpose", withField("purpose", "\u2003\u00a0\n"), false],
    ["invalid entry", withField("entry", "../outside"), false],
    ["invalid export", withField("export", "has-dash"), false],
    ["inputSchema missing type", withField("inputSchema", { properties: {} }), false],
    ["inputSchema wrong type", withField("inputSchema", { type: "string" }), false],
    ["inputSchema array", withField("inputSchema", []), false],
  ];
  const json = JSON.parse(JSON.stringify(toolManifestJsonSchema));
  assert.equal(json.$schema, "https://json-schema.org/draft/2020-12/schema");
  const emitted = fromPortable(json);
  const converted = z.fromJSONSchema(json);
  const roundtrip = fromPortable(z.toJSONSchema(converted, { io: "input" }));
  const standard = Schema.toStandardSchemaV1(ToolManifest, { parseOptions: { onExcessProperty: "error" } });
  for (const [label, value, expected] of cases) {
    let effect = true;
    try { decodeToolManifest(value); } catch { effect = false; }
    const result = await standard["~standard"].validate(value);
    assert.deepEqual([
      effect, !result.issues, emitted(value), converted.safeParse(value).success, roundtrip(value),
    ], Array(5).fill(expected), label);
  }
  assert.deepEqual(converted.parse(manifest), manifest);
});

test("representation caveat: unsupported refinements are not advertised as exact wire constraints", () => {
  const noUnicode = Schema.String.check(Schema.isPattern(/^AP-[0-9]{3}$/));
  assert.throws(() => Schema.decodeUnknownSync(noUnicode)("wrong"));
  assert.equal(fromPortable(Schema.toJsonSchemaDocument(noUnicode).schema)("wrong"), true);
  const utf16Length = Schema.String.check(Schema.isMinLength(2));
  assert.throws(() => Schema.decodeUnknownSync(utf16Length)("x"));
  assert.equal(fromPortable(Schema.toJsonSchemaDocument(utf16Length).schema)("x"), true);
});
