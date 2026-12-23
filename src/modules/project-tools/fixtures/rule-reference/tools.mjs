import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { join, relative, sep } from "node:path";

// An inferential guide: the caller interprets the advice; no model is invoked here.
export function guide({ rule }) {
  return {
    question: `Can ${rule} be cited as active here?`,
    beforeCiting: [
      "Compare the catalogue's ID and status with the primary rule's own front matter.",
      "Distinguish a valid reference from whether this rule applies to the change.",
    ],
  };
}

// A computational sensor: read only the rule selected from this checkout's own catalogue.
export function observe({ rule }, { projectDir, settings }) {
  const catalogue = JSON.parse(readFileSync(join(projectDir, "index.json"), "utf8"));
  const indexed = catalogue.rules.find(item => item.id === rule);
  const label = typeof settings.label === "string" ? { label: settings.label } : {};
  if (!indexed) return { rule, kind: "not-indexed", ...label };
  if (typeof indexed.path !== "string" || !/^rules\/[a-z0-9-]+\/AP-\d{3}\.md$/.test(indexed.path)) {
    return { rule, kind: "unusable-source-path", ...label };
  }
  const sources = realpathSync(join(projectDir, "rules"));
  const file = realpathSync(join(projectDir, indexed.path));
  const inside = relative(sources, file);
  if (!inside || inside === ".." || inside.startsWith(".." + sep) || inside.startsWith(sep)) {
    return { rule, kind: "unusable-source-path", ...label };
  }
  const raw = readFileSync(file);
  const front = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(raw.toString("utf8"));
  if (!front) return { rule, kind: "missing-front-matter", ...label };
  const doc = JSON.parse(front[1]);
  return { rule, kind: "primary-source", path: indexed.path,
    indexStatus: indexed.status, sourceId: doc.id, sourceStatus: doc.status,
    sourceSha256: createHash("sha256").update(raw).digest("hex"), ...label };
}

// A project-specific decision about exactly one promise. It does not write an Arc assessment.
export function consider({ rule, observation: o }) {
  const claim = `${rule} may be cited as an active rule.`;
  if (!o || o.kind !== "primary-source" || o.rule !== rule || o.sourceId !== rule ||
      o.indexStatus !== o.sourceStatus || !/^[0-9a-f]{64}$/.test(o.sourceSha256 ?? "")) {
    return { claim, judgement: "unknown", why: "Missing or inconsistent primary observation." };
  }
  if (o.sourceStatus === "active") return { claim, judgement: "supported", source: o.path, sourceSha256: o.sourceSha256 };
  if (["archived", "reserved"].includes(o.sourceStatus)) {
    return { claim, judgement: "contradicted", why: `The observed source is ${o.sourceStatus}.`, source: o.path, sourceSha256: o.sourceSha256 };
  }
  return { claim, judgement: "unknown", why: "Unrecognized rule status." };
}
