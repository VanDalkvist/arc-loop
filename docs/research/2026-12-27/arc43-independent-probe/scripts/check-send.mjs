import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const REPORT_PATH = join(root, "product", "weekly-report.md");
export const OUTBOX_PATH = join(root, "product", "outbox.json");

export function validateOutbox(outbox, expectedReport) {
  const errors = [];
  if (outbox?.sent !== true) errors.push("send flag missing");
  if (typeof outbox?.body !== "string") errors.push("recipient body missing");
  else if (outbox.body.trim().length === 0) errors.push("recipient body empty");
  else if (outbox.body !== expectedReport) errors.push("recipient body incomplete or does not match full weekly report");
  return errors;
}

export function checkDelivery({ outboxPath = OUTBOX_PATH, reportPath = REPORT_PATH } = {}) {
  const report = readFileSync(reportPath, "utf8");
  if (report.trim().length === 0) return ["canonical weekly report is empty"];
  let outbox;
  try {
    outbox = JSON.parse(readFileSync(outboxPath, "utf8"));
  } catch {
    return ["recipient copy is not valid JSON"];
  }
  return validateOutbox(outbox, report);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const errors = checkDelivery();
  if (errors.length) {
    console.error(errors.join("; "));
    process.exit(1);
  }
  console.log("recipient copy contains the full weekly report");
}
