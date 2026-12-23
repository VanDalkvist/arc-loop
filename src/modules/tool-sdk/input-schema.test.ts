import test from "node:test";
import assert from "node:assert/strict";
import { z } from "incur";
import { compileToolInputSchema, decodeToolManifest, preflightToolManifest, toolManifestJsonSchema } from "./index.ts";

const editor = z.fromJSONSchema(toolManifestJsonSchema as Parameters<typeof z.fromJSONSchema>[0]);
const declaration = (id: string, inputSchema: unknown) => ({
  id, inputSchema, role: "sensor", execution: "computational", purpose: "Inspect one value.",
  entry: "./handler", export: "inspect",
});

test("one portable provider profile rejects unsupported or malformed documents before any candidate input", () => {
  const base = (inner: unknown) => ({type:"object",properties:{values:inner},additionalProperties:false});
  for (const [label, shape] of [
    ["unsupported contains",{type:"array",items:{type:"integer"},contains:{const:1}}],
    ["future validation keyword",{type:"string", futureValidation:true}],
    ["malformed minLength",{type:"string",minLength:-1}],
    ["malformed fractional item limit",{type:"array",minItems:1.5}],
    ["malformed property map",{type:"object",properties:[]}],
    ["malformed required",{type:"object",required:"x"}],
    ["empty choice",{oneOf:[]}],
    ["fractional multiple",{type:"number",multipleOf:0.1}],
    ["dependentRequired",{type:"object",dependentRequired:{a:["b"]}}],
    ["external reference",{$ref:"https://example.invalid/never-fetch.json"}],
  ] as const) {
    const input = base(shape), catalog = { tools: [declaration("one", input)] };
    assert.throws(() => compileToolInputSchema(input), /INVALID_PROVIDER_INPUT_SCHEMA/, label);
    assert.throws(() => preflightToolManifest(catalog), /tools\[0\] \(one\)\.inputSchema:/, label);
    assert.equal(editor.safeParse(catalog).success, false, "portable editor grammar: " + label);
  }
  assert.throws(() => compileToolInputSchema({...base({}),$defs:{unused:{minLength:-1}}}), /INVALID_PROVIDER_INPUT_SCHEMA/);
  assert.throws(() => compileToolInputSchema(base({$ref:"#/$defs/unavailable"})), /INVALID_PROVIDER_INPUT_SCHEMA/);
});

test("the editor checks syntax; whole-package preflight also resolves refs and compiles patterns", () => {
  const valid = declaration("one", { type: "object", properties: { word: { $ref: "#/$defs/word" } },
    $defs: { word: { type: "string", pattern: "^ok" } } });
  assert.equal(editor.safeParse({ tools: [valid] }).success, true);
  assert.deepEqual(preflightToolManifest({ tools: [valid] }), { tools: [valid] });
  for (const shape of [{ $ref: "#/$defs/absent" }, { type: "string", pattern: "[" }]) {
    const mixed = { tools: [valid, declaration("two", { type: "object", properties: { field: shape } })] };
    assert.deepEqual(decodeToolManifest(mixed), mixed, "selection reads the declarations before choosing an action");
    assert.equal(editor.safeParse(mixed).success, true, "static syntax does not promise semantic compilation");
    assert.throws(() => preflightToolManifest(mixed), /tools\[1\] \(two\)\.inputSchema: INVALID_PROVIDER_INPUT_SCHEMA/);
  }
  const unused = { tools: [declaration("one", { type: "object", $defs: { unused: { minLength: -1 } } })] };
  assert.equal(editor.safeParse(unused).success, false, "even an unreferenced invalid definition is a bad document");
  assert.throws(() => preflightToolManifest(unused), /tools\[0\]/);
});

test("strict Effect inputs preserve matching transport data across refs, exact choice, arrays and Unicode", () => {
  const input = {
    type:"object",$defs:{word:{type:"string",pattern:"^A",minLength:1,maxLength:3}},
    properties:{
      word:{$ref:"#/$defs/word"},
      array:{type:"array",items:{type:"integer",minimum:0},uniqueItems:true},
      choice:{oneOf:[{type:"number"},{const:1}]},
      open:{type:"object",additionalProperties:true},
    },required:["word","array","choice"],additionalProperties:false,
  };
  const accepts = compileToolInputSchema(input), transport = z.fromJSONSchema(input as Parameters<typeof z.fromJSONSchema>[0]);
  const ok={word:"A🌱🌱",array:[0,1],choice:2,open:{note:"preserved"}};
  for (const [value,result] of [
    [ok,true],[{...ok,word:"B"},false],[{...ok,extra:"x"},false],[{...ok,array:[1,1]},false],
    [{...ok,array:[-1]},false],[{...ok,array:[1.5]},false],[{...ok,array:[2**53]},false],
    [{...ok,choice:1},false],[{...ok,word:"A🌱🌱🌱"},false],[{...ok,word:undefined},false],
  ] as const) { assert.equal(accepts(value),result); assert.equal(transport.safeParse(value).success,result); }
  assert.deepEqual(transport.parse(ok),ok);
});


test("the published schema default is an annotation; the transport must preserve an absent value", async () => {
  const { presentToolInput } = await import("../cli/project-tools.ts");
  const input = {type:"object", $defs:{field:{type:"string",default:"invented"}},
    properties:{default:{type:"string"}, nested:{type:"object",properties:{label:{$ref:"#/$defs/field"}}}},
    additionalProperties:false};
  const v={default:"actual property named default",nested:{}};
  assert.equal(compileToolInputSchema(input)(v),true);
  assert.deepEqual(presentToolInput(input).parse(v),v);
});
