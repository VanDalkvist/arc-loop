import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Ajv2020 } from "ajv/dist/2020.js";

test("portable root schema rejects an unrecognized record even when operation validators are unchanged", () => {
  const read = (file: string) => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
  const validate = new Ajv2020({ strict: true }).compile(read("./records.schema.json"));
  const arc = { schemaVersion: 2, arcId: "arc-000001", idealState: "Recipient opens the report." };
  assert.equal(validate(arc), true);
  for (const other of [{ ...arc, schemaVersion: 1 }, {}, "text"]) {
    assert.equal(validate(other), false, "external consumers must validate the whole envelope");
  }
});
