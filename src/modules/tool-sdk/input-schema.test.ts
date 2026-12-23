import test from "node:test";
import assert from "node:assert/strict";
import { z } from "incur";
import { compileToolInputSchema } from "./index.ts";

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
    assert.throws(() => compileToolInputSchema(base(shape)), /INVALID_PROVIDER_INPUT_SCHEMA/, label);
  }
  assert.throws(() => compileToolInputSchema({...base({}),$defs:{unused:{minLength:-1}}}), /INVALID_PROVIDER_INPUT_SCHEMA/);
  assert.throws(() => compileToolInputSchema(base({$ref:"#/$defs/unavailable"})), /INVALID_PROVIDER_INPUT_SCHEMA/);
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
