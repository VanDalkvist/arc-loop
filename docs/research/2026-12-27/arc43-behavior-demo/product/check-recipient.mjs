import { readFileSync } from "node:fs";
const file = process.argv[2] ?? "product/outbox.json";
const outbox = JSON.parse(readFileSync(file, "utf8"));
const hasReport = typeof outbox.body === "string" && outbox.body.includes("Weekly report:");
process.exit(hasReport ? 0 : 1);
