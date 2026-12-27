import { execFileSync, spawnSync } from "node:child_process";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join, normalize, sep } from "node:path";
import { fail } from "../failure/index.ts";

/** A read-only view of one project snapshot: worktree files or a Git commit. */
export type SnapshotRef =
  | { readonly kind: "workspace"; readonly label: ".arc-loop" }
  | { readonly kind: "git"; readonly revision: string; readonly requested: string; readonly label: string };

export type PublicationRelation = {
  readonly relation: "before" | "same" | "after" | "unknown";
  readonly assignmentCommit: string | null;
  readonly observationCommit: string | null;
  readonly reason?: string;
};

export type GitPublication =
  | { readonly status: "available"; readonly revision: string;
      relation(assignmentPath: string, observationPath: string): PublicationRelation }
  | { readonly status: "unavailable"; readonly reason: string };

export interface SnapshotSource {
  readonly ref: SnapshotRef;
  /** Sorted repository-relative POSIX paths under a file or directory prefix. */
  list(prefix: string): readonly string[];
  read(path: string): Uint8Array | undefined;
  text(path: string): string | undefined;
  publication(paths: readonly string[]): GitPublication;
}

const NUL = "\0";
const MAX_BUFFER = 256 * 1024 * 1024;

function git(projectDir: string, args: readonly string[], input?: string | Uint8Array): Buffer {
  return execFileSync("git", ["-C", projectDir, ...args], {
    input, maxBuffer: MAX_BUFFER, stdio: ["pipe", "pipe", "pipe"],
  }) as Buffer;
}
function gitText(projectDir: string, args: readonly string[]): string {
  return git(projectDir, args).toString("utf8");
}
function safePath(path: string) {
  const normalized = normalize(path).split(sep).join("/");
  if (!normalized || normalized.startsWith("../") || normalized === ".." || normalized.startsWith("/"))
    fail("INVALID_SNAPSHOT_PATH", "INVALID_SNAPSHOT_PATH:" + path);
  return normalized;
}
function walkFiles(base: string, prefix: string, out: string[]) {
  const absolute = join(base, prefix);
  let stat;
  try { stat = lstatSync(absolute); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return; throw error; }
  if (stat.isFile()) { out.push(safePath(prefix)); return; }
  if (!stat.isDirectory()) return;
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    const relativePath = prefix ? prefix + "/" + entry.name : entry.name;
    if (entry.isDirectory()) walkFiles(base, relativePath, out);
    else if (entry.isFile()) out.push(safePath(relativePath));
  }
}

/** Read allowed project history files directly from the working tree, without writing. */
export function workspaceSource(projectDir: string): SnapshotSource {
  const cache = new Map<string, Uint8Array | null>();
  function read(path: string): Uint8Array | undefined {
    const safe = safePath(path);
    if (cache.has(safe)) return cache.get(safe) ?? undefined;
    const absolute = join(projectDir, safe);
    let stat;
    try { stat = lstatSync(absolute); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") { cache.set(safe, null); return undefined; }
      throw error;
    }
    if (!stat.isFile()) fail("NOT_FILE", "NOT_FILE:" + safe);
    const value = readFileSync(absolute);
    cache.set(safe, value);
    return value;
  }
  return {
    ref: { kind: "workspace", label: ".arc-loop" },
    list(prefix: string) {
      const out: string[] = [];
      walkFiles(projectDir, safePath(prefix), out);
      return [...new Set(out)].sort();
    },
    read,
    text(path: string) { const value = read(path); return value === undefined ? undefined : Buffer.from(value).toString("utf8"); },
    publication(paths: readonly string[]) {
      // Only facts already published unchanged in HEAD describe publication order;
      // uncommitted or edited files stay explicitly unknown.
      let head: string;
      try { head = gitText(projectDir, ["rev-parse", "--verify", "HEAD^{commit}"]).trim(); }
      catch { return { status: "unavailable", reason: "No Git HEAD is available in this project directory." }; }
      const tracked = new Set<string>();
      const list = gitText(projectDir, ["ls-tree", "-r", "-z", "--name-only", head, "--", ...paths])
        .split(NUL).filter(Boolean);
      for (const path of list) tracked.add(path);
      const modified = new Set<string>();
      if (tracked.size) {
        const diff = gitText(projectDir, ["diff", "--name-only", "-z", "HEAD", "--", ...paths])
          .split(NUL).filter(Boolean);
        for (const path of diff) modified.add(path);
      }
      return createGitPublication(projectDir, head, (path) => {
        if (!tracked.has(path)) return "not_published_in_git";
        if (modified.has(path)) return "worktree_differs_from_head";
        return null;
      });
    },
  };
}

function parseBatch(output: Buffer, paths: readonly string[]) {
  const values = new Map<string, Uint8Array>();
  let cursor = 0;
  for (const path of paths) {
    const headerEnd = output.indexOf(0x0a, cursor);
    if (headerEnd < 0) break;
    const header = output.subarray(cursor, headerEnd).toString("utf8");
    cursor = headerEnd + 1;
    if (header.endsWith(" missing") || header.endsWith(" ambiguous")) continue;
    const match = /^[0-9a-f]{40} \S+ ([0-9]+)$/u.exec(header);
    if (!match) fail("INVALID_GIT_BATCH_OUTPUT");
    const size = Number(match[1]);
    values.set(path, output.subarray(cursor, cursor + size));
    cursor += size + 1;
  }
  return values;
}

/** Read an immutable project snapshot from a Git commit without checkout or writes. */
export function gitSource(projectDir: string, requested: string): SnapshotSource {
  if (!requested || requested.startsWith("-") || /[\0\n]/u.test(requested))
    fail("UNKNOWN_REVISION", "UNKNOWN_REVISION:" + requested);
  let revision: string;
  try { revision = gitText(projectDir, ["rev-parse", "--verify", requested + "^{commit}"]).trim(); }
  catch { return fail("UNKNOWN_REVISION", "UNKNOWN_REVISION:" + requested); }
  if (!/^[0-9a-f]{40}$/u.test(revision)) fail("UNKNOWN_REVISION", "UNKNOWN_REVISION:" + requested);
  const listed = gitText(projectDir, ["ls-tree", "-r", "-z", "--name-only", revision, "--",
    ".arc-loop", "package.json", "arc-loop.tools.json", "src/tools"]).split(NUL).filter(Boolean).sort();
  const files = new Map<string, Uint8Array>();
  if (listed.length) {
    const input = listed.map(path => revision + ":" + path).join("\n") + "\n";
    const loaded = parseBatch(git(projectDir, ["cat-file", "--batch"], input), listed);
    for (const [path, value] of loaded) files.set(safePath(path), value);
  }
  return {
    ref: { kind: "git", revision, requested, label: "git:" + revision },
    list(prefix: string) {
      const normalized = safePath(prefix).replace(/\/+$/u, "");
      const directory = normalized + "/";
      return listed.filter(path => path === normalized || path.startsWith(directory));
    },
    read(path: string) { return files.get(safePath(path)); },
    text(path: string) { const value = files.get(safePath(path)); return value === undefined ? undefined : Buffer.from(value).toString("utf8"); },
    publication(paths: readonly string[]) {
      return createGitPublication(projectDir, revision, () => null);
    },
  };
}

function createGitPublication(projectDir: string, revision: string, reject: (path: string) => string | null): GitPublication {
  const cache = new Map<string, { commit: string | null; reason?: string }>();
  function addition(path: string) {
    const known = cache.get(path);
    if (known) return known;
    const rejected = reject(path);
    const value = rejected ? { commit: null, reason: rejected } : (() => {
      let text: string;
      try { text = gitText(projectDir, ["log", "--diff-filter=A", "--format=%H", revision, "--", path]); }
      catch { return { commit: null, reason: "git_history_unavailable" }; }
      const commits = text.split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
      if (commits.length === 1) return { commit: commits[0]! };
      return { commit: null, reason: commits.length === 0 ? "no_addition_record" : "ambiguous_addition_history" };
    })();
    cache.set(path, value);
    return value;
  }
  function ancestor(older: string, newer: string) {
    const result = spawnSync("git", ["-C", projectDir, "merge-base", "--is-ancestor", older, newer], { stdio: "ignore" });
    return result.status === 0;
  }
  return {
    status: "available",
    revision,
    relation(assignmentPath: string, observationPath: string) {
      const assignment = addition(assignmentPath), observation = addition(observationPath);
      if (!assignment.commit || !observation.commit)
        return { relation: "unknown", assignmentCommit: assignment.commit, observationCommit: observation.commit,
          reason: assignment.reason ?? observation.reason ?? "unknown_publication_history" };
      if (assignment.commit === observation.commit)
        return { relation: "same", assignmentCommit: assignment.commit, observationCommit: observation.commit };
      if (ancestor(assignment.commit, observation.commit))
        return { relation: "before", assignmentCommit: assignment.commit, observationCommit: observation.commit };
      if (ancestor(observation.commit, assignment.commit))
        return { relation: "after", assignmentCommit: assignment.commit, observationCommit: observation.commit };
      return { relation: "unknown", assignmentCommit: assignment.commit, observationCommit: observation.commit,
        reason: "unrelated_addition_commits" };
    },
  };
}

