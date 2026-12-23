import type { Store } from "../artifact-store/index.ts";
import { checkId, digest, validate, type RunKey, type Result } from "../records/index.ts";

const root = ["memory"];
const path = (id: string) => [...root, checkId("lesson", id)];
const files = ["lesson.json", "archive.json"];

// An archived ID still resolves: a turn's historical reference never changes meaning.
export function readProjectLesson(store: Store, id: string) {
  const p = path(id);
  store.restrict(p, files);
  const lesson = store.read(p, "lesson");
  if (lesson.lessonId !== id) throw Error("LESSON_MISMATCH");
  return lesson;
}

export function createMemory(store: Store, readReceipt: (k: RunKey) => { result: Result }) {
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
  function list(archived = false, query = "") {
    const needle = query.trim().toLowerCase();
    const entries = store.ids(root, "lesson").flatMap((id) => {
      const lesson = readProjectLesson(store, id), p = path(id);
      const note = store.optional(p, "archive") ? store.read(p, "archive") : undefined;
      if (note && (note.lessonId !== id || note.lessonSha256 !== digest(lesson))) {
        throw Error("ARCHIVE_MISMATCH");
      }
      if (Boolean(note) !== archived) return [];
      if (needle && ![id, lesson.statement, lesson.appliesWhen, lesson.reconsiderWhen, note?.reason ?? ""]
        .some(value => value.toLowerCase().includes(needle))) return [];
      return [{ ...lesson, ...(note ? { archivedReason: note.reason } : {}) }];
    });
    return { entries };
  }
  return { add, list, archive };
}
