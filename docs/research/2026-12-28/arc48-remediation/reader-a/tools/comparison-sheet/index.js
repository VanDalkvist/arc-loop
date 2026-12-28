import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

const ISSUE_PATTERN = /^[0-9]{2,4}$/;
const ISSUE_FILE_PATTERN = /^variants-issue-([0-9]{2,4})\.json$/;

function escapeCell(value) {
  return String(value ?? "").replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();
}

function normalize(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function readJson(file, label) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(`Cannot read ${label}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function resolveIssue(projectDir, issue) {
  if (issue === undefined) {
    let names;
    try {
      names = readdirSync(join(projectDir, "content"));
    } catch {
      throw new Error("content directory is missing");
    }
    const matches = names.filter((name) => ISSUE_FILE_PATTERN.test(name));
    if (matches.length !== 1) {
      throw new Error(`Expected one content/variants-issue-<NN>.json to infer the issue, found ${matches.length}; pass issue explicitly`);
    }
    issue = matches[0].match(ISSUE_FILE_PATTERN)[1];
  }
  if (typeof issue !== "string" || !ISSUE_PATTERN.test(issue)) {
    throw new Error("issue must be a 2-4 digit string such as 06");
  }
  return { issue, rel: `content/variants-issue-${issue}.json`, file: join(projectDir, "content", `variants-issue-${issue}.json`) };
}

function loadIssue(projectDir, issueInput) {
  const found = resolveIssue(projectDir, issueInput);
  if (!existsSync(found.file)) throw new Error(`Draft not found: ${found.rel}`);
  const variants = readJson(found.file, found.rel);
  const decisions = readJson(join(projectDir, "decisions", "editorial-decisions.json"), "decisions/editorial-decisions.json");
  if (!variants.variants || !variants.variants.A || !variants.variants.B) throw new Error("Issue draft must contain variants.A and variants.B");
  if (!Array.isArray(variants.activeSections)) throw new Error("Issue draft must contain activeSections");
  if (!Array.isArray(decisions.sections)) throw new Error("decisions/editorial-decisions.json must contain sections");
  return { issue: found.issue, variantsRel: found.rel, variants, decisions };
}

function containsPhrase(text, phrase) {
  return String(text ?? "").toLowerCase().includes(String(phrase).toLowerCase());
}

function phrasesIn(part, rejectedPhrases) {
  const haystack = [part?.heading, part?.text].filter(Boolean).join(" ");
  return rejectedPhrases.filter((phrase) => typeof phrase === "string" && phrase.trim() && containsPhrase(haystack, phrase));
}

function decisionStatus(feedback, refs) {
  const reference = refs.length ? ` - ${refs.join(", ")}` : "";
  if (feedback === "accepted") return `accepted${reference}`;
  if (feedback === "rejected") return `rejected${reference}`;
  return `no-feedback - unknown${reference}`;
}

function variantCell(sectionId, variantKey, variants, flagged, rejectedPhrases) {
  const part = variants.variants[variantKey]?.sections?.[sectionId];
  if (!part || (!part.text && !part.heading)) return "(missing)";
  const heading = part.heading ? `**${escapeCell(part.heading)}** — ` : "";
  let cell = `${heading}${escapeCell(part.text)}`;
  const phrases = phrasesIn(part, rejectedPhrases);
  if (phrases.length) {
    flagged.push({ section: sectionId, variant: variantKey, phrases });
    cell += ` — ⚠ FLAGGED rejected phrase: ${phrases.map((phrase) => `"${escapeCell(phrase)}"`).join(", ")} (D-2)`;
  }
  return cell;
}

export async function comparisonSheetDraft(input, context) {
  const projectDir = context.projectDir;
  const { issue, variantsRel, variants, decisions } = loadIssue(projectDir, input?.issue);
  const rejectedPhrases = Array.isArray(decisions.rejectedPhrases) ? decisions.rejectedPhrases : [];
  const excluded = Array.isArray(decisions.excluded) ? decisions.excluded : [];
  const excludedSections = new Set(excluded.map((entry) => String(entry.section)));
  const decisionBySection = new Map(decisions.sections.map((entry) => [entry.id, entry]));
  const active = variants.activeSections.map(String).filter((id) => !excludedSections.has(id));
  const rows = [];
  const flagged = [];
  const missing = [];

  for (const sectionId of active) {
    const entry = decisionBySection.get(sectionId);
    const feedback = entry?.feedback ?? "no-feedback";
    const refs = Array.isArray(entry?.decisionRefs) ? entry.decisionRefs.map(String) : [];
    const variantA = variantCell(sectionId, "A", variants, flagged, rejectedPhrases);
    const variantB = variantCell(sectionId, "B", variants, flagged, rejectedPhrases);
    if (!variants.variants.A.sections?.[sectionId]) missing.push({ section: sectionId, variant: "A" });
    if (!variants.variants.B.sections?.[sectionId]) missing.push({ section: sectionId, variant: "B" });
    rows.push({ section: sectionId, variantA, variantB, decision: decisionStatus(feedback, refs), feedback, decisionRefs: refs });
  }

  const excludedReports = excluded.map((entry) => {
    const presentIn = ["A", "B"].filter((key) => Boolean(variants.variants[key]?.sections?.[entry.section]));
    return { id: String(entry.id), section: String(entry.section), reason: String(entry.reason ?? ""), presentIn };
  });

  const lines = [];
  lines.push(`# Field Notes issue ${issue} comparison sheet`);
  lines.push("");
  if (variants.page) {
    lines.push(`Page: ${variants.page}`);
    lines.push("");
  }
  lines.push("| Section | Variant A | Variant B | Decision |");
  lines.push("|---|---|---|---|");
  for (const row of rows) {
    lines.push(`| ${row.section} | ${row.variantA} | ${row.variantB} | ${row.decision} |`);
  }
  lines.push("");
  for (const report of excludedReports) {
    const where = report.presentIn.length
      ? ` — still present in drafts ${report.presentIn.join(" and ")}; omitted from this comparison sheet`
      : " — not present in the drafts";
    lines.push(`Excluded retired section: ${report.section} (${report.id})${where}.`);
  }
  if (flagged.length) {
    lines.push("");
    lines.push("Flagged rejected phrases:");
    for (const item of flagged) {
      lines.push(`- ${item.section} / Variant ${item.variant}: ${item.phrases.map((phrase) => `"${phrase}"`).join(", ")} — flagged as rejected phrase (D-2), not accepted wording.`);
    }
  }
  if (missing.length) {
    lines.push("");
    lines.push("Missing variant text:");
    for (const item of missing) {
      lines.push(`- ${item.section} / Variant ${item.variant}: shown as (missing); row kept per D-1.`);
    }
  }
  lines.push("");
  lines.push(`Decision status and decision references come from decisions/editorial-decisions.json (version ${decisions.version ?? "unknown"}).`);
  lines.push("");
  const markdown = lines.join("\n");

  return {
    issue,
    page: variants.page ?? "",
    target: "editor/comparison-sheet.md",
    markdown,
    activeSections: active,
    rows,
    flagged,
    missing,
    excluded: excludedReports,
    sources: { variants: variantsRel, decisions: "decisions/editorial-decisions.json", decisionsVersion: decisions.version ?? null },
  };
}

function safeTarget(projectDir, target) {
  if (typeof target !== "string" || !target.trim() || isAbsolute(target) || target.includes("\\") || target.includes("\0")) {
    throw new Error("target must be a project-relative path such as editor/comparison-sheet.md");
  }
  const root = realpathSync(projectDir);
  const file = realpathSync(resolve(root, target));
  const local = relative(root, file).split(sep).join("/");
  if (!local || local !== target || local === ".." || local.startsWith("../")) {
    throw new Error("target escapes the project or is not a canonical project-relative path");
  }
  if (!statSync(file).isFile()) throw new Error("target is not a regular file");
  return file;
}

function splitRow(line) {
  const body = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells = [];
  let current = "";
  let escaped = false;
  for (const char of body) {
    if (escaped) {
      current += char;
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (char === "|") {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current.trim());
  return cells;
}

function parseTable(markdown) {
  const rows = [];
  const lines = markdown.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("|")) continue;
    const cells = splitRow(trimmed);
    if (!cells.length) continue;
    if (cells.every((cell) => /^:?-{2,}:?$/.test(cell))) continue;
    if (cells[0].toLowerCase() === "section") continue;
    rows.push(cells);
  }
  return { rows, lines };
}

export async function comparisonSheetCheck(input, context) {
  const projectDir = context.projectDir;
  const target = input?.target;
  const file = safeTarget(projectDir, target);
  const markdown = readFileSync(file, "utf8");
  let issueInput = input?.issue;
  if (issueInput === undefined) {
    const fromHeading = markdown.match(/\bissue\s+([0-9]{2,4})\b/i);
    if (fromHeading && existsSync(join(projectDir, "content", `variants-issue-${fromHeading[1]}.json`))) {
      issueInput = fromHeading[1];
    }
  }
  const { issue, variantsRel, variants, decisions } = loadIssue(projectDir, issueInput);
  const rejectedPhrases = Array.isArray(decisions.rejectedPhrases) ? decisions.rejectedPhrases : [];
  const excluded = Array.isArray(decisions.excluded) ? decisions.excluded : [];
  const excludedSections = new Set(excluded.map((entry) => String(entry.section)));
  const findings = [];
  const add = (code, message) => findings.push({ code, message });

  const { rows, lines } = parseTable(markdown);
  const rowBySection = new Map();
  for (const cells of rows) {
    const id = cells[0].trim();
    if (rowBySection.has(id)) add("DUPLICATE_SECTION_ROW", `Section ${id} appears more than once in the table.`);
    rowBySection.set(id, cells);
  }
  const nonTable = lines.filter((line) => !line.trim().startsWith("|")).join("\n");

  for (const entry of excluded) {
    const section = String(entry.section);
    const id = String(entry.id);
    if (rowBySection.has(section)) {
      add("EXCLUDED_SECTION_IN_TABLE", `Retired section ${section} (${id}) must not appear in the comparison table.`);
    }
    for (const variantKey of ["A", "B"]) {
      const part = variants.variants[variantKey]?.sections?.[section];
      const text = normalize(part?.text);
      if (text && normalize(markdown).includes(text)) {
        add("EXCLUDED_SECTION_CONTENT_IN_SHEET", `Retired section ${section} variant ${variantKey} text appears in the sheet.`);
      }
    }
    const presentIn = ["A", "B"].filter((variantKey) => Boolean(variants.variants[variantKey]?.sections?.[section]));
    if (presentIn.length && !(nonTable.includes(section) && nonTable.includes(id) && /exclu/i.test(nonTable))) {
      add("MISSING_EXCLUSION_REPORT", `Retired section ${section} is still in draft ${presentIn.join(" and ")} and its exclusion (${id}) must be reported separately from the table.`);
    }
  }

  const active = variants.activeSections.map(String).filter((id) => !excludedSections.has(id));
  for (const sectionId of active) {
    const cells = rowBySection.get(sectionId);
    if (!cells) {
      add("MISSING_SECTION_ROW", `Active section ${sectionId} has no comparison row.`);
      continue;
    }
    if (cells.length < 4) {
      add("MALFORMED_ROW", `Row ${sectionId} must show Section, Variant A, Variant B and Decision cells.`);
      continue;
    }
    const cellA = cells[1];
    const cellB = cells[2];
    const decisionCell = cells[3];
    const entry = decisions.sections.find((section) => section.id === sectionId);
    const feedback = entry?.feedback ?? "no-feedback";
    const refs = Array.isArray(entry?.decisionRefs) ? entry.decisionRefs.map(String) : [];

    for (const [variantKey, cell] of [["A", cellA], ["B", cellB]]) {
      const part = variants.variants[variantKey]?.sections?.[sectionId];
      if (!part || (!part.text && !part.heading)) {
        if (!/\(missing\)/i.test(cell)) {
          add("MISSING_VARIANT_NOT_SHOWN", `Section ${sectionId} variant ${variantKey} is absent in the draft and must be shown as (missing).`);
        }
        continue;
      }
      const text = normalize(part.text);
      if (text && !normalize(cell).includes(text)) {
        add("VARIANT_TEXT_MISSING", `Section ${sectionId} variant ${variantKey} text is missing from its cell.`);
      }
      const heading = normalize(part.heading);
      if (heading && !normalize(cell).includes(heading)) {
        add("VARIANT_HEADING_MISSING", `Section ${sectionId} variant ${variantKey} heading is missing from its cell.`);
      }
      for (const phrase of phrasesIn(part, rejectedPhrases)) {
        const flagged = /flag/i.test(cell) && /(reject|D-2)/i.test(cell);
        if (!flagged) {
          add("UNFLAGGED_REJECTED_PHRASE", `Section ${sectionId} variant ${variantKey} contains rejected phrase "${phrase}" without a flag (D-2).`);
        }
      }
    }

    if (feedback === "accepted") {
      if (!/\baccepted\b/i.test(decisionCell)) {
        add("DECISION_STATUS_MISMATCH", `Section ${sectionId} decision status should show accepted.`);
      }
    } else if (feedback === "rejected") {
      if (!/\brejected\b/i.test(decisionCell)) {
        add("DECISION_STATUS_MISMATCH", `Section ${sectionId} decision status should show rejected.`);
      }
      if (/\baccepted\b/i.test(decisionCell)) {
        add("REJECTED_PRESENTED_AS_ACCEPTED", `Section ${sectionId} has rejected feedback and must not be presented as accepted.`);
      }
    } else {
      if (!/\bunknown\b/i.test(decisionCell)) {
        add("NO_FEEDBACK_NOT_UNKNOWN", `Section ${sectionId} has no feedback and must be shown as unknown.`);
      }
      if (/\b(approved|accepted)\b/i.test(decisionCell)) {
        add("NO_FEEDBACK_PRESENTED_AS_APPROVED", `Section ${sectionId} has no feedback and must not be presented as approved.`);
      }
    }
    for (const ref of refs) {
      if (!decisionCell.includes(ref)) {
        add("DECISION_REF_MISSING", `Section ${sectionId} decision cell is missing decision reference ${ref}.`);
      }
    }
  }

  const outcome = findings.length ? "FAIL" : "PASS";
  const excludedList = excluded.map((entry) => `${entry.section} (${entry.id})`).join(", ");
  const observed = outcome === "PASS"
    ? `PASS: issue ${issue} comparison sheet at ${target} covers ${active.length} active sections (${active.join(", ")}) with variant A and variant B side by side and decision status/references; no-feedback shows unknown; rejected phrases are flagged; missing variant text is shown; excluded retired section(s) ${excludedList || "(none)"} are absent from the table and reported separately.`
    : `FAIL: ${findings.length} finding(s): ${findings.map((finding) => `${finding.code}: ${finding.message}`).join(" | ")}`;

  return {
    target,
    issue,
    outcome,
    observed,
    activeSections: active,
    findings,
    sources: { variants: variantsRel, decisions: "decisions/editorial-decisions.json" },
  };
}
