import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { decodeToolManifest } from "arc-loop/tool-sdk";
import schema from "arc-loop/tool-sdk/manifest.schema.json" with { type: "json" };

test("this package's portable declarations use the published Arc Loop author contract", () => {
  const declaration = JSON.parse(readFileSync(new URL("./arc-loop-tools.json", import.meta.url), "utf8"));
  assert.equal(schema.$schema, "https://json-schema.org/draft/2020-12/schema");
  assert.deepEqual(decodeToolManifest(declaration), declaration);
  assert.throws(() => decodeToolManifest({ tools: [{ ...declaration.tools[0], execution: "guide" }] }));
});
