import { openStore } from "../artifact-store/index.ts";
import { createHistory } from "../history/index.ts";
import type { Arc, ArcVisionBinding } from "../records/index.ts";

type Status = "reached" | "open" | "unknown" | "not_reached";
export type RoadmapEntry = {
  arc: Arc;
  vision?: ArcVisionBinding;
  visionOrigin?: "at-open" | "continuation";
  status: Status;
  started: boolean;
  decisionId?: string;
};

// A document view of native records, not another assessment or ISA.
export function readRoadmap(projectDir: string): RoadmapEntry[] {
  const store = openStore(projectDir);
  const history = createHistory(projectDir).runs();
  if (history.integrity.status !== "ok")
    throw new Error("Cannot generate roadmap with inconsistent native history: " +
      history.integrity.issues.map(i => i.code + " " + (i.path ?? i.run ?? "")).join("; "));
  return store.publishedIds(["arcs"], "arc", "arc").map(id => {
    const path = ["arcs", id];
    const arc = store.read(path, "arc");
    if (arc.arcId !== id) throw new Error("Arc identity mismatch: " + id);
    let vision: ArcVisionBinding | undefined;
    let visionOrigin: "at-open" | "continuation" | undefined;
    if (arc.schemaVersion === 4) {
      if ("vision" in arc) { vision = arc.vision; visionOrigin = "at-open"; }
      else if (store.optional(path, "visionContinuation")) {
        vision = store.read(path, "visionContinuation").vision;
        visionOrigin = "continuation";
      }
    }
    const linked = vision ? { vision, visionOrigin } : {};
    const started = store.publishedIds([...path, "loops"], "loop", "loop").length > 0;
    const decisionId = store.publishedIds([...path, "assessments"], "decision", "arcAssessment").at(-1);
    if (!decisionId) return { arc, ...linked, started, status: "unknown" };
    const decision = store.read([...path, "assessments", decisionId], "arcAssessment");
    if (decision.arcId !== id || decision.decisionId !== decisionId)
      throw new Error("Assessment identity mismatch: " + id + "/" + decisionId);
    if (!history.assessments.some(row => row.arcId === id && row.decisionId === decisionId &&
      row.verdict === decision.verdict))
      throw new Error("Assessment not in native history: " + id + "/" + decisionId);
    return { arc, ...linked, started, status: decision.verdict, decisionId };
  });
}

// Keep source wording. HTML escaping prevents raw markup and Markdown delimiters
// from turning an ideal state into a heading, image, link, table, or task list.
const inline = (value: string) => value.replace(/\s+/gu, " ").trim()
  .replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;")
  .replace(/[\\`*_{}\[\]|~]/gu, "\\$&");

export function renderRoadmap(entries: readonly RoadmapEntry[]): string {
  const ordered = [...entries].sort((a,b) => a.arc.arcId < b.arc.arcId ? -1 : a.arc.arcId > b.arc.arcId ? 1 : 0);
  const reached = ordered.filter(e => e.status === "reached");
  const open = ordered.filter(e => e.status === "open" || (e.status === "unknown" && e.started));
  const planned = ordered.filter(e => e.status === "unknown" && !e.started);
  const negative = ordered.filter(e => e.status === "not_reached");
  // One shared template drives the summary, section headings and order.
  const groups = [
    { icon: "🟡", label: "В работе или открыто", rows: open,
      help: "Есть начатый вопрос или открытая оценка." },
    { icon: "⚪", label: "Запланировано", rows: planned,
      help: "Обещание записано, работа ещё не начата." },
    { icon: "🔴", label: "Не достигнуто", rows: negative,
      help: "Последняя оценка отрицательная. Прежние решения сохранены в истории." },
    { icon: "🟢", label: "Достигнуто", rows: reached,
      help: "Оценка подтверждает результат самой арки. По ссылкам — исходное обещание и основания решения." },
  ];
  const output = [
    "# Arc Loop / Дорожная карта",
    "",
    "Что уже умеет Arc Loop и какую часть работы ещё предстоит сделать.",
    "",
    `**${reached.length} из ${ordered.length} арок достигнуто**`,
    "",
    "| " + groups.map(g => `${g.icon} ${g.label}`).join(" | ") + " |",
    "|" + groups.map(() => ":---:").join("|") + "|",
    "| " + groups.map(g => `**${g.rows.length}**`).join(" | ") + " |",
    "",
  ];
  for (const {icon, label, rows, help} of groups) {
    output.push(`## ${icon} ${label} · ${rows.length}`, "", help, "");
    if (!rows.length) output.push("Пока нет.", "");
    for (const {arc, vision, visionOrigin, status, decisionId} of rows) {
      const root = ".arc-loop/arcs/" + arc.arcId;
      const link = `[Арка ${Number(arc.arcId.slice(4))}](${root}/arc.json)`;
      const assessment = decisionId
        ? `[Решение ${Number(decisionId.slice(9))}](${root}/assessments/${decisionId}/arcAssessment.json)`
        : "Оценки пока нет";
      const linked = vision
        ? ` · [Vision${visionOrigin === "continuation" ? " (continued)" : ""}: ${[...new Set(vision.contributions.map(c=>c.visionCriterionId))].join(", ")}](.arc-loop/vision/versions/${vision.version}/vision.json)`
        : "";
      const local = status === "open" ? "Открыта · " : "";
      output.push(`- **${link}** — ${inline(arc.idealState)}  `,
        `  ${local}${assessment}${linked}`);
    }
    output.push("");
  }
  output.push(
    "---", "",
    "Источник: \`.arc-loop/arcs/\`. Номера отражают порядок записи арок, без сроков и приоритета. Достижение арки само по себе не подтверждает текущий Vision.",
    "",
    "Обновление карты: \`npm run roadmap\` · Проверка актуальности: \`npm run roadmap -- --check\`.",
    "",
  );
  return output.join("\n");
}
