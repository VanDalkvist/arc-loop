import { readFileSync, writeFileSync } from "node:fs";

// The checked-in editor contract and package export are projections of the
// same Effect Schema. Fail the build rather than distribute stale schema bytes.
const target = process.argv[2];
if (target !== "src" && target !== "dist") throw Error("usage: emit-tool-manifest.mjs src|dist");
const dir = new URL(`../${target}/modules/tool-sdk/`, import.meta.url);
const { toolManifestJsonSchema } = await import(new URL(target === "src" ? "index.ts" : "index.js", dir).href);
const encoded = JSON.stringify(toolManifestJsonSchema, null, 2) + "\n";
if (target === "dist") {
  const source = new URL("../src/modules/tool-sdk/manifest.schema.json", import.meta.url);
  if (!readFileSync(source).equals(Buffer.from(encoded)))
    throw Error("STALE_TOOL_MANIFEST_SCHEMA: node scripts/emit-tool-manifest.mjs src");
}
writeFileSync(new URL("manifest.schema.json", dir), encoded);
