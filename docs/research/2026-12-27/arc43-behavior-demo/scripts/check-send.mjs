import { readFileSync } from "node:fs";
const outbox = JSON.parse(readFileSync("product/outbox.json", "utf8"));
process.exit(outbox.sent === true ? 0 : 1);
