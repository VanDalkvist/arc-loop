import { randomUUID } from "node:crypto";
import { fail } from "../failure/index.ts";
import {
  closeSync,
  fsyncSync,
  openSync,
  linkSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
  bytes,
  checkId,
  parse,
  validate,
  type Artifact,
  type IdKind,
  type Records,
} from "../records/index.ts";

// Trusted owner-controlled local filesystem. Store methods cannot replace a published fact.
export function openStore(base: string) {
  const root = join(base, ".arc-loop");
  function directory(parts: readonly string[], create = false): string {
    let dir = root;
    for (const part of ["", ...parts]) {
      dir = join(dir, part);
      if (create) {
        try {
          mkdirSync(dir, { mode: 0o700 });
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
        }
      }
      if (!lstatSync(dir).isDirectory()) fail("NOT_DIRECTORY", "NOT_DIRECTORY:" + part);
    }
    return dir;
  }
  function read<K extends Artifact>(
    parts: readonly string[],
    name: K,
  ): Records[K] {
    const file = join(directory(parts), name + ".json");
    if (!lstatSync(file).isFile()) fail("NOT_FILE", "NOT_FILE:" + name);
    const raw = readFileSync(file);
    const record = validate(name, parse(raw));
    if (!raw.equals(Buffer.from(bytes(record))))
      fail("NON_CANONICAL", "NON_CANONICAL:" + name);
    return record;
  }
  function put<K extends Artifact>(
    parts: readonly string[],
    name: K,
    value: Records[K],
  ): Records[K] {
    const encoded = bytes(validate(name, value));
    const file = join(directory(parts, true), name + ".json");
    const temp = join(root, randomUUID() + ".tmp");
    // Exclusive create of a complete, read-only inode, then publish by no-replace link.
    const fd = openSync(temp, "wx", 0o400);
    try {
      try {
        writeFileSync(fd, encoded);
        fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
      try {
        linkSync(temp, file);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      }
    } finally {
      unlinkSync(temp);
    }
    const saved = read(parts, name);
    if (bytes(saved) !== encoded) fail("CONFLICT", "CONFLICT:" + name);
    return saved;
  }
  function optional(parts: readonly string[], kind: Artifact) {
    try {
      const stat = lstatSync(join(directory(parts), kind + ".json"));
      if (!stat.isFile()) fail("NOT_FILE", "NOT_FILE:" + kind);
      return true;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return false;
      throw e;
    }
  }
  function ids(parts: readonly string[], kind: IdKind): string[] {
    let entries;
    try {
      entries = readdirSync(directory(parts), { withFileTypes: true });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw e;
    }
    return entries
      .map((x) => {
        if (!x.isDirectory()) fail("UNEXPECTED_ENTRY", "UNEXPECTED_ENTRY:" + x.name);
        return checkId(kind, x.name);
      })
      .sort();
  }
  function restrict(parts: readonly string[], allow: readonly string[]) {
    for (const entry of readdirSync(directory(parts), {
      withFileTypes: true,
    })) {
      if (
        !allow.includes(entry.name) ||
        (entry.name.endsWith(".json") ? !entry.isFile() : !entry.isDirectory())
      )
        fail("UNEXPECTED_ENTRY", "UNEXPECTED_ENTRY:" + entry.name);
    }
  }
  // Only an empty, immediately next trailing directory can be an
  // unpublished reservation. Read no fact from it; a racing publication
  // is rechecked. Never suppress a missing interior or wrong-number record.
  function publishedIds(parts: readonly string[], kind: IdKind, artifact: Artifact): string[] {
    const found = ids(parts, kind);
    return found.filter((id, i) => {
      const path = [...parts, id];
      if (optional(path, artifact)) return true;
      const previous = i ? Number(found[i - 1].slice(-6)) : 0;
      if (i !== found.length - 1 || Number(id.slice(-6)) !== previous + 1)
        fail("MISSING_" + artifact.toUpperCase());
      try { restrict(path, []); }
      catch (error) { if (!optional(path, artifact)) throw error; }
      return optional(path, artifact);
    });
  }
  function reserve(
    parts: readonly string[],
    kind: Artifact,
    allow: readonly string[],
  ) {
    const dir = directory(parts, true);
    restrict(parts, allow);
    if (
      !optional(parts, kind) &&
      readdirSync(dir).length > 0 &&
      !optional(parts, kind)
    )
      fail("MISSING_" + kind.toUpperCase());
  }
  return { read, put, optional, ids, publishedIds, restrict, reserve };
}
export type Store = ReturnType<typeof openStore>;
