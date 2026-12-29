import { randomUUID } from "node:crypto";
import { Effect, Exit } from "effect";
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

/** Local filesystem operations of put. The default is node:fs; tests inject failures. */
interface StoreFs {
  readonly openSync: (path: string, flags: string, mode: number) => number;
  readonly writeFileSync: (fd: number, data: string) => void;
  readonly fsyncSync: (fd: number) => void;
  readonly closeSync: (fd: number) => void;
  readonly linkSync: (existingPath: string, newPath: string) => void;
  readonly unlinkSync: (path: string) => void;
}

const nodeFs: StoreFs = {
  openSync: (path, flags, mode) => openSync(path, flags, mode),
  writeFileSync: (fd, data) => writeFileSync(fd, data),
  fsyncSync: (fd) => fsyncSync(fd),
  closeSync: (fd) => closeSync(fd),
  linkSync: (existingPath, newPath) => linkSync(existingPath, newPath),
  unlinkSync: (path) => unlinkSync(path),
};

// Runs one synchronous filesystem step as an Effect failure without changing
// the thrown value: the original Errno/DomainFailure identity and code stay.
const attempt = <A>(run: () => A) =>
  Effect.try({ try: run, catch: (error: unknown) => error });

// Actual artifact state of the path, read back after a failed put step instead
// of inferring a rollback from the failed operation.
type Publication = "published" | "other" | "absent" | "unknown";

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * One failed put: the first error is the primary cause, later errors are the
 * failures of later steps (close/link/cleanup), and `publication` is the state
 * read back from the artifact path. The primary error's code stays observable
 * through the existing transport.
 */
function putFailure(
  primary: unknown,
  secondary: readonly unknown[],
  publication: Publication,
): AggregateError {
  const details = secondary.length
    ? "; secondary: " + secondary.map(describeError).join("; ")
    : "";
  const error = new AggregateError(
    [primary, ...secondary],
    describeError(primary) + details + "; publication=" + publication,
  );
  const code = (primary as { readonly code?: unknown } | null | undefined)?.code;
  Object.assign(error, {
    cause: primary,
    publication,
    ...(typeof code === "string" && code ? { code } : {}),
  });
  return error;
}

// Trusted owner-controlled local filesystem. Store methods cannot replace a published fact.
export function openStore(base: string, fs: StoreFs = nodeFs) {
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
  function publication(
    parts: readonly string[],
    name: Artifact,
    encoded: string,
  ): Publication {
    try {
      return bytes(read(parts, name)) === encoded ? "published" : "other";
    } catch (error) {
      const code = (error as { readonly code?: unknown } | null | undefined)?.code;
      if (code === "ENOENT") return "absent";
      return (error as { readonly _tag?: unknown } | null | undefined)?._tag === "DomainFailure"
        ? "other"
        : "unknown";
    }
  }
  function put<K extends Artifact>(
    parts: readonly string[],
    name: K,
    value: Records[K],
  ): Records[K] {
    const encoded = bytes(validate(name, value));
    const file = join(directory(parts, true), name + ".json");
    const temp = join(root, randomUUID() + ".tmp");
    // Effect owns the lifecycle of the acquired temporary inode: close after
    // write/fsync, a failed step terminates the use phase before no-replace
    // link, and release unlinks the temp exactly once. Arc Loop keeps the domain
    // protocol: exclusive create, read-only mode, fsync, no-replace link,
    // EEXIST -> read/compare CONFLICT, canonical bytes and publication readback.
    const program = Effect.acquireUseRelease(
      attempt(() => fs.openSync(temp, "wx", 0o400)),
      (fd) =>
        Effect.gen(function* () {
          yield* Effect.ensuring(
            attempt(() => {
              fs.writeFileSync(fd, encoded);
              fs.fsyncSync(fd);
            }),
            Effect.sync(() => fs.closeSync(fd)),
          );
          yield* attempt(() => {
            try {
              fs.linkSync(temp, file);
            } catch (error) {
              if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
            }
          });
        }),
      () => attempt(() => fs.unlinkSync(temp)),
    );
    const exit = Effect.runSyncExit(program);
    if (Exit.isSuccess(exit)) {
      const saved = read(parts, name);
      if (bytes(saved) !== encoded) fail("CONFLICT", "CONFLICT:" + name);
      return saved;
    }
    // Cause keeps the failure order: the first reason is the primary cause and
    // later reasons are failures of close/link/cleanup.
    const errors: unknown[] = exit.cause.reasons.map((reason) =>
      reason._tag === "Fail"
        ? reason.error
        : reason._tag === "Die"
          ? reason.defect
          : reason,
    );
    throw putFailure(errors[0], errors.slice(1), publication(parts, name, encoded));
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
