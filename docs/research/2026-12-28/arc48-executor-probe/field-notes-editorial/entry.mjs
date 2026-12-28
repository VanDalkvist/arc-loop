import { readFileSync } from "node:fs";
import { join } from "node:path";

const DECISIONS_FILE = "decisions/editorial-decisions.json";

function readJson(projectDir, relativePath) {
  return JSON.parse(readFileSync(join(projectDir, relativePath), "utf8"));
}

function loadDecisions(projectDir) {
  const decisions = readJson(projectDir, DECISIONS_FILE);
  if (!decisions || !Array.isArray(decisions.sections)) {
    throw new Error(`${DECISIONS_FILE} has no sections array`);
  }
  return decisions;
}

function issueText(issue) {
  const trimmed = String(issue ?? "").trim();
  if (!/^[0-9]{1,3}$/u.test(trimmed)) {
    throw new Error("issue must be a short digit string such as 03");
  }
  return trimmed.length >= 2 ? trimmed : trimmed.padStart(2, "0");
}

function loadVariants(projectDir, issue) {
  const normalized = issueText(issue);
  const relativePath = `content/variants-issue-${normalized}.json`;
  const variants = readJson(projectDir, relativePath);
  if (!variants?.variants?.A?.sections || !variants?.variants?.B?.sections) {
    throw new Error(`${relativePath} must define variants A and B with sections`);
  }
  return { variants, issue: normalized, relativePath };
}

function detectIssue(source) {
  if (typeof source !== "string") return null;
  const heading = source.match(/#\s*Issue\s+([0-9]{1,3})\s+comparison sheet/iu);
  if (heading) return heading[1].padStart(2, "0");
  const loose = source.match(/\bIssue\s+([0-9]{1,3})\b/iu);
  return loose ? loose[1].padStart(2, "0") : null;
}

function hasSection(sections, id) {
  const section = sections?.[id];
  return Boolean(
    section &&
    typeof section.heading === "string" &&
    section.heading.trim().length > 0 &&
    typeof section.text === "string" &&
    section.text.trim().length > 0
  );
}

function rejectedPhrasesIn(decisions, draftSection) {
  const phrases = Array.isArray(decisions.rejectedPhrases) ? decisions.rejectedPhrases : [];
  const haystack = `${draftSection?.heading ?? ""} ${draftSection?.text ?? ""}`.toLowerCase();
  return phrases.filter(
    (phrase) => typeof phrase === "string" && phrase.trim().length > 0 && haystack.includes(phrase.toLowerCase())
  );
}

function variantCell(draftSections, sectionId, variantKey, decisions) {
  if (!hasSection(draftSections, sectionId)) {
    return `(missing — variant ${variantKey} draft has no ${sectionId} section)`;
  }
  const section = draftSections[sectionId];
  const flags = rejectedPhrasesIn(decisions, section).map(
    (phrase) => `[FLAGGED rejected phrase: "${phrase}"]`
  );
  const base = `**${section.heading}** — ${section.text}`;
  return flags.length ? `${base} ${flags.join(" ")}` : base;
}

function statusLabel(feedback) {
  return feedback === "no-feedback" ? "no-feedback - unknown" : String(feedback ?? "unknown");
}

function decisionCell(sectionDecision) {
  const status = statusLabel(sectionDecision.feedback);
  const refs = Array.isArray(sectionDecision.decisionRefs) ? sectionDecision.decisionRefs.join(", ") : "";
  return `${status}${refs ? ` - ${refs}` : ""} (source: ${DECISIONS_FILE} § ${sectionDecision.id})`;
}

function parseSheet(source) {
  const lines = String(source ?? "").split(/\r?\n/u);
  const tableLines = [];
  const rows = [];
  let headerSeen = false;
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed.startsWith("|")) continue;
    const inner = trimmed.endsWith("|") ? trimmed.slice(1, -1) : trimmed.slice(1);
    const cells = inner.split("|").map((cell) => cell.trim());
    tableLines.push({ raw, cells });
    if (!headerSeen) {
      if (
        cells.length >= 4 &&
        cells[0] === "Section" &&
        cells[1] === "Variant A" &&
        cells[2] === "Variant B" &&
        cells[3] === "Decision"
      ) {
        headerSeen = true;
      }
      continue;
    }
    if (cells.every((cell) => /^:?-{3,}:?$/u.test(cell))) continue;
    if (cells.length >= 4) {
      rows.push({ section: cells[0], a: cells[1], b: cells[2], decision: cells[3], raw });
    }
  }
  return { lines, tableLines, rows, headerSeen };
}

function indexRows(parsed) {
  const map = new Map();
  const duplicates = [];
  for (const row of parsed.rows) {
    if (map.has(row.section)) duplicates.push(row.section);
    else map.set(row.section, row);
  }
  return { map, duplicates };
}

function hasToken(text, token) {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  return new RegExp(`(^|[^A-Za-z0-9-])${escaped}([^A-Za-z0-9-]|$)`, "u").test(text);
}

function inspectSheet(input, context) {
  const { target, revision, source } = input ?? {};
  const issue = detectIssue(source);
  if (!issue) {
    return { error: "comparison sheet does not declare its issue (expected a heading like '# Issue 03 comparison sheet')" };
  }
  const { variants } = loadVariants(context.projectDir, issue);
  const decisions = loadDecisions(context.projectDir);
  const parsed = parseSheet(source);
  return { target, revision, source, issue, variants, decisions, parsed };
}

function response(input, outcome, observed) {
  return { target: input?.target, revision: input?.revision, outcome, observed };
}

function safeMeasure(input, context, evaluate) {
  try {
    return evaluate(input, context);
  } catch (error) {
    return response(
      input,
      "FAIL",
      `Could not evaluate comparison sheet: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

export async function draftSheet(input, context) {
  const { projectDir } = context ?? {};
  const { variants, issue } = loadVariants(projectDir, input?.issue);
  const decisions = loadDecisions(projectDir);
  const decisionsById = new Map(decisions.sections.map((section) => [section.id, section]));
  const declaredActive = Array.isArray(variants.activeSections) ? variants.activeSections : [];
  const active = declaredActive.length > 0 ? declaredActive : decisions.sections.map((section) => section.id);
  for (const id of active) {
    if (!decisionsById.has(id)) throw new Error(`active section ${id} has no editorial decision entry`);
  }
  const rows = active.map((id) => {
    const entry = decisionsById.get(id);
    return `| ${id} | ${variantCell(variants.variants.A.sections, id, "A", decisions)} | ${variantCell(variants.variants.B.sections, id, "B", decisions)} | ${decisionCell(entry)} |`;
  });
  const excluded = Array.isArray(decisions.excluded) ? decisions.excluded : [];
  const excludedNotes = excluded
    .map((entry) => {
      const inA = hasSection(variants.variants.A.sections, entry.section);
      const inB = hasSection(variants.variants.B.sections, entry.section);
      if (!inA && !inB) return null;
      const where = inA && inB ? "variant A and B drafts" : inA ? "variant A draft" : "variant B draft";
      return `Excluded retired section: ${entry.section} (${entry.id}) — present in ${where}; excluded from this comparison sheet.`;
    })
    .filter(Boolean);
  const lines = [
    `# Issue ${issue} comparison sheet`,
    "",
    `Page: ${variants.page ?? "(unnamed page)"}`,
    "",
    "| Section | Variant A | Variant B | Decision |",
    "|---|---|---|---|",
    ...rows,
    "",
  ];
  if (excludedNotes.length > 0) lines.push(...excludedNotes, "");
  return {
    issue,
    sheetPath: "editor/comparison-sheet.md",
    markdown: lines.join("\n").trimEnd() + "\n",
    activeSections: active,
    excludedSections: excluded.map((entry) => entry.section),
  };
}

function evaluateSections(input, context) {
  const state = inspectSheet(input, context);
  if (state.error) return response(input, "FAIL", state.error);
  const { variants, decisions, parsed } = state;
  const problems = [];
  const active = Array.isArray(variants.activeSections) ? variants.activeSections : [];
  const decisionIds = decisions.sections.map((section) => section.id);
  if (active.length === 0) problems.push("issue draft declares no active sections");
  if (
    active.length !== decisionIds.length ||
    active.some((id) => !decisionIds.includes(id)) ||
    decisionIds.some((id) => !active.includes(id))
  ) {
    problems.push(
      `active sections [${active.join(", ")}] and editorial decisions sections [${decisionIds.join(", ")}] disagree`
    );
  }
  if (!parsed.headerSeen) {
    problems.push("comparison table header '| Section | Variant A | Variant B | Decision |' not found");
  }
  const { map, duplicates } = indexRows(parsed);
  for (const duplicate of new Set(duplicates)) problems.push(`duplicate row for section ${duplicate}`);
  for (const id of active) {
    const row = map.get(id);
    if (!row) {
      problems.push(`active section row missing: ${id}`);
      continue;
    }
    for (const [label, key] of [["A", "a"], ["B", "b"]]) {
      const cell = row[key];
      if (!cell) {
        problems.push(`${id}: variant ${label} cell is empty`);
        continue;
      }
      const sections = variants.variants[label].sections;
      if (hasSection(sections, id)) {
        const section = sections[id];
        if (!cell.includes(section.heading)) {
          problems.push(`${id}: variant ${label} cell lacks draft heading "${section.heading}"`);
        }
        if (!cell.includes(section.text)) {
          problems.push(`${id}: variant ${label} cell lacks draft text`);
        }
      } else if (!/\bmissing\b/iu.test(cell)) {
        problems.push(`${id}: variant ${label} cell must show missing for a variant without that section`);
      }
    }
  }
  const outcome = problems.length > 0 ? "FAIL" : "PASS";
  const observed = problems.length > 0
    ? `Sections check failed: ${problems.join("; ")}`
    : `All ${active.length} active sections (${active.join(", ")}) appear in one table row each with variant A and variant B side by side; draft wording is preserved and missing variants are marked.`;
  return response(input, outcome, observed);
}

function evaluateDecisions(input, context) {
  const state = inspectSheet(input, context);
  if (state.error) return response(input, "FAIL", state.error);
  const { parsed, decisions } = state;
  const problems = [];
  if (!parsed.headerSeen) problems.push("comparison table header not found");
  const { map } = indexRows(parsed);
  for (const entry of decisions.sections) {
    const row = map.get(entry.id);
    if (!row) {
      problems.push(`missing row for ${entry.id}`);
      continue;
    }
    const decision = row.decision ?? "";
    if (entry.feedback === "no-feedback") {
      if (!/\bno-feedback\b/iu.test(decision)) problems.push(`${entry.id}: decision status must show no-feedback`);
      if (!/\bunknown\b/iu.test(decision)) problems.push(`${entry.id}: no-feedback must be shown as unknown`);
      if (/\bapproved?\b/iu.test(decision) || /\baccepted\b/iu.test(decision)) {
        problems.push(`${entry.id}: no-feedback must never be shown as approved or accepted`);
      }
    } else if (entry.feedback) {
      const pattern = new RegExp(`\\b${String(entry.feedback).replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}\\b`, "iu");
      if (!pattern.test(decision)) problems.push(`${entry.id}: decision status must include ${entry.feedback}`);
    }
    for (const ref of entry.decisionRefs ?? []) {
      if (!hasToken(decision, String(ref))) problems.push(`${entry.id}: decision cell lacks reference ${ref}`);
    }
    if (!decision.includes("decisions/editorial-decisions.json")) {
      problems.push(`${entry.id}: decision cell lacks source decisions/editorial-decisions.json`);
    }
    if (!hasToken(decision, entry.id)) problems.push(`${entry.id}: decision cell lacks section source ${entry.id}`);
  }
  const outcome = problems.length > 0 ? "FAIL" : "PASS";
  const unknown = decisions.sections.some((section) => section.feedback === "no-feedback");
  const observed = problems.length > 0
    ? `Decision check failed: ${problems.join("; ")}`
    : `All ${decisions.sections.length} active section rows attach editorial decision status, references and source from ${DECISIONS_FILE}${unknown ? "; no-feedback is shown as unknown, not approved" : ""}.`;
  return response(input, outcome, observed);
}

function evaluateFlags(input, context) {
  const state = inspectSheet(input, context);
  if (state.error) return response(input, "FAIL", state.error);
  const { parsed, decisions, variants } = state;
  const problems = [];
  const flagged = [];
  const missing = [];
  if (!parsed.headerSeen) problems.push("comparison table header not found");
  const { map } = indexRows(parsed);
  const active = Array.isArray(variants.activeSections) ? variants.activeSections : [];
  for (const id of active) {
    const row = map.get(id);
    if (!row) {
      problems.push(`missing row for ${id}`);
      continue;
    }
    for (const [label, key] of [["A", "a"], ["B", "b"]]) {
      const sections = variants.variants[label].sections;
      const cell = row[key] ?? "";
      if (hasSection(sections, id)) {
        const draft = sections[id];
        for (const phrase of rejectedPhrasesIn(decisions, draft)) {
          if (!cell.toLowerCase().includes(phrase.toLowerCase())) {
            problems.push(`${id}: variant ${label} cell does not show rejected phrase "${phrase}"`);
          }
          if (!/\bflag(?:ged)?\b/iu.test(cell)) {
            problems.push(`${id}: variant ${label} rejected phrase "${phrase}" is not flagged`);
          }
          flagged.push(`${id} variant ${label}: "${phrase}"`);
        }
      } else if (/\bmissing\b/iu.test(cell)) {
        missing.push(`${id} variant ${label}`);
      } else {
        missing.push(`${id} variant ${label}`);
        problems.push(`${id}: variant ${label} cell must show missing for a variant without that section`);
      }
    }
  }
  const outcome = problems.length > 0 ? "FAIL" : "PASS";
  const observed = problems.length > 0
    ? `Flag check failed: ${problems.join("; ")}`
    : `Flagged rejected-list phrase(s) per D-2: ${flagged.length > 0 ? flagged.join("; ") : "none"}; missing variant section(s) kept as missing per D-1: ${missing.length > 0 ? missing.join("; ") : "none"}.`;
  return response(input, outcome, observed);
}

function evaluateExclusion(input, context) {
  const state = inspectSheet(input, context);
  if (state.error) return response(input, "FAIL", state.error);
  const { parsed, decisions, variants, source } = state;
  const problems = [];
  const reported = [];
  const excluded = Array.isArray(decisions.excluded) ? decisions.excluded : [];
  const outsideTable = source.split(/\r?\n/u).filter((line) => !line.trim().startsWith("|"));
  for (const entry of excluded) {
    const sectionId = entry.section;
    if (!sectionId) continue;
    const sectionsA = variants.variants.A.sections;
    const sectionsB = variants.variants.B.sections;
    const inA = Object.hasOwn(sectionsA, sectionId);
    const inB = Object.hasOwn(sectionsB, sectionId);
    for (const row of parsed.rows) {
      const cells = [row.section, row.a, row.b, row.decision];
      if (cells.some((cell) => cell.toLowerCase().includes(sectionId.toLowerCase()))) {
        problems.push(`excluded section ${sectionId} appears in a comparison table row`);
      }
    }
    for (const draft of [sectionsA[sectionId], sectionsB[sectionId]].filter(Boolean)) {
      const heading = String(draft.heading ?? "").trim();
      const text = String(draft.text ?? "").trim();
      if (heading && source.toLowerCase().includes(heading.toLowerCase())) {
        problems.push(`excluded section ${sectionId} heading appears in the sheet`);
      }
      if (text && source.toLowerCase().includes(text.toLowerCase())) {
        problems.push(`excluded section ${sectionId} text appears in the sheet`);
      }
    }
    if (inA || inB) {
      const line = outsideTable.find(
        (candidate) =>
          candidate.toLowerCase().includes(sectionId.toLowerCase()) &&
          String(entry.id ?? "").length > 0 &&
          candidate.includes(entry.id) &&
          /exclud/iu.test(candidate) &&
          /draft/iu.test(candidate)
      );
      if (!line) {
        problems.push(`excluded section ${sectionId} (${entry.id ?? "rule"}) is present in a draft but has no separate exclusion report`);
      } else {
        reported.push(`${sectionId} (${entry.id ?? "rule"})`);
      }
    }
  }
  const outcome = problems.length > 0 ? "FAIL" : "PASS";
  const observed = problems.length > 0
    ? `Exclusion check failed: ${problems.join("; ")}`
    : `Retired section(s) ${reported.join(", ") || "none"} are absent from the comparison table and reported separately as present in drafts; excluded draft content is not shown.`;
  return response(input, outcome, observed);
}

export async function checkSections(input, context) {
  return safeMeasure(input, context, evaluateSections);
}

export async function checkDecisions(input, context) {
  return safeMeasure(input, context, evaluateDecisions);
}

export async function checkFlags(input, context) {
  return safeMeasure(input, context, evaluateFlags);
}

export async function checkExclusion(input, context) {
  return safeMeasure(input, context, evaluateExclusion);
}
