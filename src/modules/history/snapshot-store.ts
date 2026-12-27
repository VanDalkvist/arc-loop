import type { Store } from "../artifact-store/index.ts";
import { fail } from "../failure/index.ts";
import { bytes, checkId, parse, validate, type Artifact, type IdKind, type Records } from "../records/index.ts";
import type { SnapshotSource } from "./source.ts";

const enoent = (name: string) => Object.assign(new Error("ENOENT:" + name), { code: "ENOENT" });

/**
 * The same canonical Store contract over an immutable snapshot. Reads validate
 * schema and canonical bytes; any attempt to write is refused explicitly.
 */
export function createSnapshotStore(source: SnapshotSource): Store {
  const cache = new Map<string, Uint8Array | null>();
  const readBytes = (path: string) => {
    if (!cache.has(path)) cache.set(path, source.read(path) ?? null);
    return cache.get(path) ?? undefined;
  };
  const filePath = (parts: readonly string[], kind: Artifact) =>
    [".arc-loop", ...parts, kind + ".json"].join("/");
  function entries(parts: readonly string[]) {
    const prefix = [".arc-loop", ...parts].join("/");
    const files = source.list(prefix);
    const found = new Map<string, "file" | "dir">();
    let present = false;
    for (const path of files) {
      if (path === prefix) { found.set("", "file"); present = true; continue; }
      if (!path.startsWith(prefix + "/")) continue;
      present = true;
      const rest = path.slice(prefix.length + 1);
      const slash = rest.indexOf("/");
      if (slash < 0) found.set(rest, "file");
      else found.set(rest.slice(0, slash), "dir");
    }
    if (!present) throw enoent(prefix);
    return found;
  }
  function read<K extends Artifact>(parts: readonly string[], name: K): Records[K] {
    const path = filePath(parts, name);
    const raw = readBytes(path);
    if (raw === undefined) throw enoent(name);
    const record = validate(name, parse(raw));
    if (Buffer.from(raw).toString("utf8") !== bytes(record))
      fail("NON_CANONICAL", "NON_CANONICAL:" + name);
    return record;
  }
  function put<K extends Artifact>(_parts: readonly string[], _name: K, _value: Records[K]): Records[K] {
    return fail("READ_ONLY_SNAPSHOT", "History snapshots are read-only.");
  }
  function optional(parts: readonly string[], kind: Artifact) {
    const path = filePath(parts, kind);
    return readBytes(path) !== undefined;
  }
  function ids(parts: readonly string[], kind: IdKind) {
    let found: Map<string, "file" | "dir">;
    try { found = entries(parts); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return []; throw error; }
    return [...found].map(([name, type]) => {
      if (type !== "dir") fail("UNEXPECTED_ENTRY", "UNEXPECTED_ENTRY:" + name);
      return checkId(kind, name);
    }).sort();
  }
  function restrict(parts: readonly string[], allow: readonly string[]) {
    for (const [name, type] of entries(parts)) {
      const expected = name.endsWith(".json") ? "file" : "dir";
      if (!allow.includes(name) || type !== expected)
        fail("UNEXPECTED_ENTRY", "UNEXPECTED_ENTRY:" + name);
    }
  }
  function publishedIds(parts: readonly string[], kind: IdKind, artifact: Artifact) {
    const found = ids(parts, kind);
    return found.filter((id, i) => {
      const path = [...parts, id];
      if (optional(path, artifact)) return true;
      const previous = i ? Number(found[i - 1]!.slice(-6)) : 0;
      if (i !== found.length - 1 || Number(id.slice(-6)) !== previous + 1)
        fail("MISSING_" + artifact.toUpperCase());
      return false;
    });
  }
  function reserve(_parts: readonly string[], _kind: Artifact, _allow: readonly string[]): void {
    fail("READ_ONLY_SNAPSHOT", "History snapshots are read-only.");
  }
  return { read, put, optional, ids, publishedIds, restrict, reserve };
}
