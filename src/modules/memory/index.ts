import type { Store } from "../artifact-store/index.ts";
import {
  checkId, digest, lessonMoments, validate,
  type Lesson, type LessonMoment, type RunKey, type Result,
} from "../records/index.ts";

const root = ["memory"];
const path = (id: string) => [...root, checkId("lesson", id)];
const files = ["lesson.json", "archive.json"];
const isMoment = (value: unknown): value is LessonMoment =>
  typeof value === "string" && (lessonMoments as readonly string[]).includes(value);
const needleOf = (query?: string) => query?.trim().toLowerCase() ?? "";

export type LessonIndexEntry = {
  readonly id: string;
  readonly heading: string;
  readonly headingSource: "title" | "statement";
  readonly appliesWhen: string;
  readonly moments: readonly LessonMoment[];
  readonly momentMatch?: "declared" | "unmarked";
  readonly archivedReason?: string;
};
export type LessonIndex = {
  readonly entries: readonly LessonIndexEntry[];
  readonly total: number;
  readonly matched: number;
  readonly scope: { readonly archived: boolean; readonly query: string | null; readonly moment: LessonMoment | null };
  readonly omissions: { readonly otherArchiveScope: number; readonly moment: number; readonly query: number };
  readonly detail: string;
};
export type LessonShow = Lesson & { readonly archived: boolean; readonly archivedReason?: string };

// An archived ID still resolves: a turn's historical reference never changes meaning.
export function readProjectLesson(store: Store, id: string) {
  const p = path(id);
  store.restrict(p, files);
  const lesson = store.read(p, "lesson");
  if (lesson.lessonId !== id) throw Error("LESSON_MISMATCH");
  return lesson;
}
function archiveNote(store: Store, id: string, lesson: Lesson) {
  const p = path(id);
  const note = store.optional(p, "archive") ? store.read(p, "archive") : undefined;
  if (note && (note.lessonId !== id || note.lessonSha256 !== digest(lesson)))
    throw Error("ARCHIVE_MISMATCH");
  return note;
}
function readAll(store: Store) {
  return store.ids(root, "lesson").map(id => {
    const lesson = readProjectLesson(store, id);
    return { lesson, note: archiveNote(store, id, lesson) };
  });
}
function matches(lesson: Lesson, note: { reason: string } | undefined, needle: string) {
  return !needle || [
    lesson.lessonId, lesson.title ?? "", lesson.statement, lesson.appliesWhen, lesson.reconsiderWhen,
    ...(lesson.moments ?? []), note?.reason ?? "",
  ].some(value => value.toLowerCase().includes(needle));
}
// An explicit moment narrows deliberately tagged records, but never hides older
// lessons without markers; the agent still judges applicability from meaning.
function inMoment(lesson: Lesson, moment?: LessonMoment) {
  return !moment || !lesson.moments?.length || lesson.moments.includes(moment);
}

export function createMemory(store: Store, readReceipt: (k: RunKey) => { result: Result }) {
  function assertMoment(moment?: LessonMoment) {
    if (moment !== undefined && !isMoment(moment)) throw Error("INVALID_LESSON_MOMENT");
  }
  function add(input: unknown) {
    const lesson = validate("lesson", input);
    if (lesson.source.kind === "run") {
      const { result } = readReceipt(lesson.source);
      if (digest(result) !== lesson.source.resultSha256) throw Error("LESSON_SOURCE_MISMATCH");
    }
    // A reference is an attributed pointer. Reading or validating external content is not implied.
    const dest = path(lesson.lessonId);
    store.reserve(dest, "lesson", files);
    return store.put(dest, "lesson", lesson);
  }
  function archive(id: string, reason: string) {
    const lesson = readProjectLesson(store, id);
    return store.put(path(id), "archive", validate("archive", {
      schemaVersion: 3, lessonId: id, lessonSha256: digest(lesson), reason,
    }));
  }
  // Full records, kept for explicit full reads and historical callers.
  function list(archived = false, query = "", moment?: LessonMoment) {
    assertMoment(moment);
    const needle = needleOf(query);
    const entries = readAll(store).flatMap(({lesson, note}) => {
      if (Boolean(note) !== archived) return [];
      if (!inMoment(lesson, moment)) return [];
      if (!matches(lesson, note, needle)) return [];
      return [{ ...lesson, ...(note ? { archivedReason: note.reason } : {}) }];
    });
    return { entries };
  }
  // Complete compact index: heading and conditions first, without page cutoffs.
  // Excluded scopes are counted so potential omissions are never silent.
  function index(options: { archived?: boolean; query?: string; moment?: LessonMoment } = {}): LessonIndex {
    const archived = options.archived ?? false;
    const moment = options.moment;
    assertMoment(moment);
    const needle = needleOf(options.query);
    const rows = readAll(store);
    const scope = rows.filter(({note}) => Boolean(note) === archived);
    const scoped = scope.filter(({lesson}) => inMoment(lesson, moment));
    const selected = scoped.filter(({lesson, note}) => matches(lesson, note, needle));
    const entries = selected.map(({lesson, note}): LessonIndexEntry => ({
      id: lesson.lessonId,
      heading: lesson.title ?? lesson.statement,
      headingSource: lesson.title ? "title" : "statement",
      appliesWhen: lesson.appliesWhen,
      moments: lesson.moments ?? [],
      ...(moment ? { momentMatch: lesson.moments?.length ? "declared" as const : "unmarked" as const } : {}),
      ...(note ? { archivedReason: note.reason } : {}),
    }));
    return {
      entries,
      total: scope.length,
      matched: entries.length,
      scope: { archived, query: options.query?.trim() || null, moment: moment ?? null },
      omissions: {
        otherArchiveScope: rows.length - scope.length,
        moment: scope.length - scoped.length,
        query: scoped.length - selected.length,
      },
      detail: "memory show <lesson-id> reveals the original statement, source and reconsideration condition; memory list --archived reads retired lessons; memory list --full returns full records.",
    };
  }
  // Stable historical reading, including retired lessons. Never applies a lesson.
  function show(id: string): LessonShow {
    const lesson = readProjectLesson(store, id);
    const note = archiveNote(store, id, lesson);
    return { ...lesson, archived: Boolean(note), ...(note ? { archivedReason: note.reason } : {}) };
  }
  return { add, list, index, show, archive };
}
