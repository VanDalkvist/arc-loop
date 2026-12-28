import { readFileSync } from "node:fs";
const event = JSON.parse(readFileSync(new URL("../content/event.json", import.meta.url), "utf8"));
for (const key of ["event", "date", "time", "venue", "summary"]) {
  if (!event[key]) throw new Error(`missing ${key}`);
}
console.log(`event content ok: ${event.event} on ${event.date}`);
