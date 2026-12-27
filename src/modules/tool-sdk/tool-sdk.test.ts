import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JsonSchema, Schema, SchemaRepresentation } from "effect";
import { z } from "incur";
import {
  ToolRole, ToolExecution, ToolMoments, ToolDescriptor, ToolManifest, ToolAuthorManifest, ToolContext,
  type ToolHandler, type ToolInputSchema, decodeToolManifest, preflightToolManifest, toolManifestJsonSchema,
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
  assert.deepEqual(Schema.decodeUnknownSync(ToolMoments)("deviation"), "deviation");
  assert.deepEqual(decodeToolManifest(manifest), manifest);
  assert.deepEqual(decodeToolManifest(manifest).tools[0].inputSchema, inputSchema);
  assert.deepEqual(Schema.decodeUnknownSync(ToolContext, { onExcessProperty: "error" })({
    projectDir: "/fixture", settings: { arbitrary: [1, null, false] },
  }), { projectDir: "/fixture", settings: { arbitrary: [1, null, false] } });
  const readLessons = () => ({ entries: [] });
  assert.equal(Schema.decodeUnknownSync(ToolContext, { onExcessProperty: "error" })({
    projectDir: "/fixture", settings: {}, readLessons,
  }).readLessons, readLessons);
  // The host may select a sound action without preflighting an unrelated one.
  const unselected = withField("inputSchema", {...inputSchema, "x-fixture": {nested: [true, null, 3]}});
  assert.deepEqual(decodeToolManifest(unselected), unselected);
  assert.throws(() => preflightToolManifest(unselected), /tools\[0\].+inputSchema/);
  assert.deepEqual(preflightToolManifest(manifest), manifest);
  // An envelope may contain opaque JSON data, not arbitrary JavaScript values.
  assert.throws(() => decodeToolManifest(withField("inputSchema", { type: "object", nested: { fn: () => 1 } })));
  assert.throws(() => decodeToolManifest(withField("inputSchema", { type: "object", n: Infinity })));
});

test("strict Effect manifest, published JSON and native Zod roundtrip agree on common wire subset", async () => {
  const cases: ReadonlyArray<[string, unknown, boolean]> = [
    ["valid", manifest, true],
    ["editor URI", { ...manifest, $schema: "https://example.invalid/manifest.schema.json" }, true],
    ["relative editor pointer", { ...manifest, $schema: "./manifest.schema.json" }, true],
    ["blank editor pointer", { ...manifest, $schema: " \u2003\n" }, false],
    ["non-string editor pointer", { ...manifest, $schema: 3 }, false],
    ["null editor pointer", { ...manifest, $schema: null }, false],
    ["nested editor pointer is not a descriptor field", withField("$schema", "https://example.invalid/manifest.schema.json"), false],
    ["independent role/execution axes", { tools: [{ ...descriptor, role: "gate", execution: "inferential" }] }, true],
    ["declared decision moments", withField("moments", ["planning", "deviation", "assessment"]), true],
    ["duplicate decision moment", withField("moments", ["deviation", "deviation"]), false],
    ["unknown decision moment", withField("moments", ["deviation", "after-lunch"]), false],
    ["empty decision moments", withField("moments", []), false],
    ["provider measurement declaration", { tools: [{ ...descriptor, measurement: {
      contract: "fixture-clean", criterion: "The assigned file is clean.",
      entry: "./contract", input: "input", interpret: "interpret",
    } }] }, true],
    ["measurement without interpret", { tools: [{ ...descriptor, measurement: {
      contract: "fixture-clean", criterion: "The assigned file is clean.",
      entry: "./contract", input: "input",
    } }] }, false],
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
  const actual = readFileSync(new URL("./manifest.schema.json", import.meta.url), "utf8");
  assert.equal(actual, JSON.stringify(toolManifestJsonSchema, null, 2) + "\n",
    "regenerate the editor-facing artifact with node scripts/emit-tool-manifest.mjs src");
  const json = JSON.parse(actual);
  assert.equal(json.$schema, "https://json-schema.org/draft/2020-12/schema");
  assert.equal(json.properties.$schema.type, "string");
  assert.equal(json.properties.$schema.pattern, "\\S");
  assert.equal(json.required.includes("$schema"), false);
  assert.equal(json.additionalProperties, false);
  const emitted = fromPortable(json);
  const converted = z.fromJSONSchema(json);
  const roundtrip = fromPortable(z.toJSONSchema(converted, { io: "input" }));
  const standard = Schema.toStandardSchemaV1(ToolAuthorManifest, { parseOptions: { onExcessProperty: "error" } });
  for (const [label, value, expected] of cases) {
    let effect = true;
    try { preflightToolManifest(value); } catch { effect = false; }
    const result = await standard["~standard"].validate(value);
    assert.deepEqual([
      effect, !result.issues, emitted(value), converted.safeParse(value).success, roundtrip(value),
    ], Array(5).fill(expected), label);
  }
  assert.deepEqual(converted.parse(manifest), manifest);
  assert.deepEqual(converted.parse({ ...manifest, $schema: "./editor.json" }),
    { ...manifest, $schema: "./editor.json" });
});

test("representation caveat: unsupported refinements are not advertised as exact wire constraints", () => {
  const noUnicode = Schema.String.check(Schema.isPattern(/^AP-[0-9]{3}$/));
  assert.throws(() => Schema.decodeUnknownSync(noUnicode)("wrong"));
  assert.equal(fromPortable(Schema.toJsonSchemaDocument(noUnicode).schema)("wrong"), true);
  const utf16Length = Schema.String.check(Schema.isMinLength(2));
  assert.throws(() => Schema.decodeUnknownSync(utf16Length)("x"));
  assert.equal(fromPortable(Schema.toJsonSchemaDocument(utf16Length).schema)("x"), true);
});

test("editor schema metadata is retained as opaque data and never fetched", t => {
  const request = t.mock.method(globalThis, "fetch", () => { throw Error("unexpected network lookup"); });
  const pointer = "https://example.invalid/not-a-runtime-schema";
  const value = { $schema: pointer, tools: [descriptor] };
  assert.deepEqual(decodeToolManifest(value), value);
  assert.throws(() => decodeToolManifest({ ...value, extra: "unsupported" }));
  assert.equal(request.mock.callCount(), 0);
});
