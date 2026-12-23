import { randomUUID } from "node:crypto";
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
      if (!lstatSync(dir).isDirectory()) throw Error("NOT_DIRECTORY:" + part);
    }
    return dir;
  }
  function read<K extends Artifact>(
    parts: readonly string[],
    name: K,
  ): Records[K] {
    const file = join(directory(parts), name + ".json");
    if (!lstatSync(file).isFile()) throw Error("NOT_FILE:" + name);
    const raw = readFileSync(file);
    const record = validate(name, parse(raw));
    if (!raw.equals(Buffer.from(bytes(record))))
      throw Error("NON_CANONICAL:" + name);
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
    if (bytes(saved) !== encoded) throw Error("CONFLICT:" + name);
    return saved;
  }
  function optional(parts: readonly string[], kind: Artifact) {
    try {
      const stat = lstatSync(join(directory(parts), kind + ".json"));
      if (!stat.isFile()) throw Error("NOT_FILE:" + kind);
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
        if (!x.isDirectory()) throw Error("UNEXPECTED_ENTRY:" + x.name);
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
        throw Error("UNEXPECTED_ENTRY:" + entry.name);
    }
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
      throw Error("MISSING_" + kind.toUpperCase());
  }
  return { read, put, optional, ids, restrict, reserve };
}
export type Store = ReturnType<typeof openStore>;
