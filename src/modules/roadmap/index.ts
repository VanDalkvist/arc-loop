import { openStore } from "../artifact-store/index.ts";
import { createHistory } from "../history/index.ts";
import type { Arc } from "../records/index.ts";

type Status = "reached" | "open" | "unknown" | "not_reached";
export type RoadmapEntry = {
  arc: Arc;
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
    const started = store.publishedIds([...path, "loops"], "loop", "loop").length > 0;
    const decisionId = store.publishedIds([...path, "assessments"], "decision", "arcAssessment").at(-1);
    if (!decisionId) return { arc, started, status: "unknown" };
    const decision = store.read([...path, "assessments", decisionId], "arcAssessment");
    if (decision.arcId !== id || decision.decisionId !== decisionId)
      throw new Error("Assessment identity mismatch: " + id + "/" + decisionId);
    if (!history.assessments.some(row => row.arcId === id && row.decisionId === decisionId &&
      row.verdict === decision.verdict))
      throw new Error("Assessment not in native history: " + id + "/" + decisionId);
    return { arc, started, status: decision.verdict, decisionId };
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
  const output = [
    "# Roadmap Arc Loop",
    "",
    "Готовые возможности и следующие обещания продукта. Каждая строка — исходный желаемый результат одной арки, а не список реализованных деталей.",
    "",
    `**${reached.length} достигнуто · ${open.length} в работе или открыто · ${planned.length} сформулировано · ${negative.length} не достигнуто**`,
    "",
    "Обновление: `npm run roadmap` (`npm run roadmap -- --check` проверяет актуальность). Файл создаётся из записей в `.arc-loop/arcs/`; править его вручную не нужно.",
    "",
    "Статус — последняя опубликованная локальная оценка арки, не подтверждение действующего Vision и не повторное измерение. Номера отражают порядок записи, без обещаний сроков или приоритета.",
    "",
  ];
  const section = (heading: string, rows: RoadmapEntry[], lead: string) => {
    output.push(`## ${heading} (${rows.length})`, "", lead, "");
    if (!rows.length) output.push("Пока нет.", "");
    for (const {arc, status, decisionId} of rows) {
      const root = ".arc-loop/arcs/" + arc.arcId;
      const link = `[${arc.arcId}](${root}/arc.json)`;
      const assessment = decisionId
        ? `[оценка](${root}/assessments/${decisionId}/arcAssessment.json)`
        : "оценки пока нет";
      const linked = arc.schemaVersion === 4 && arc.vision
        ? `; [Vision ${arc.vision.version}](.arc-loop/vision/versions/${arc.vision.version}/vision.json): ${[...new Set(arc.vision.contributions.map(c=>c.visionCriterionId))].join(", ")}`
        : "";
      const local = status === "open" ? "открыта" : "";
      output.push(`- **${link}** — ${inline(arc.idealState)}  `,
        `  ${local ? local + " · " : ""}${assessment}${linked}.`);
    }
    output.push("");
  };
  section("Достигнуто", reached, "Есть записанная оценка reached. По ссылке — её основания и ограничения.");
  section("В работе или открыто", open, "Арка имеет открытое решение или начатый вопрос, но достижение пока не установлено.");
  section("Сформулировано", planned, "Обещание записано, вопросы и оценка пока отсутствуют.");
  section("Не достигнуто", negative, "Последний вывод отрицательный. Предыдущие решения остаются в истории.");
  return output.join("\n");
}
