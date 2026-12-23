import { writeFileSync } from "node:fs";

// Both the editor-facing source artifact and the packaged artifact come from
// the same authorial Effect schema. Tests compare the checked-in copy.
const target = process.argv[2];
if (target !== "src" && target !== "dist") throw Error("usage: emit-record-schema.mjs src|dist");
const dir = new URL(`../${target}/modules/records/`, import.meta.url);
const { portableRecordSchema } = await import(new URL(target === "src" ? "schema.ts" : "schema.js", dir).href);
writeFileSync(new URL("records.schema.json", dir), JSON.stringify(portableRecordSchema(), null, 2) + "\n");
