// Restores old and new source paths from git snapshots, runs the same probes,
// and prints measured JSON. No checkout state is modified.
import { execFileSync } from "node:child_process";
import { mkdtempSync, symlinkSync, copyFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const [root, oldRev, newRev] = process.argv.slice(2);
if (!root || !oldRev || !newRev) throw Error("usage: node run.mjs <repo-root> <old-rev> <new-rev>");
const here = dirname(fileURLToPath(import.meta.url));
const probeDir = join(root, "docs/research/2026-12-26/arc-47-dispatch");
function archive(rev) {
  const dir = mkdtempSync(join(tmpdir(), `arc47-compare-${rev}-`));
  execFileSync("git", ["-C", root, "archive", rev, "src", "package.json"], { stdio: ["ignore", "pipe", "inherit"] })
    .toString(); // ensure command works; actual extraction below
  execFileSync("sh", ["-c", `git -C "${root}" archive ${rev} src package.json | tar -x -C "${dir}"`]);
  symlinkSync(join(root, "node_modules"), join(dir, "node_modules"));
  return dir;
}
function run(args, cwd) {
  return JSON.parse(execFileSync(process.execPath, args, { cwd, encoding: "utf8", maxBuffer: 16 << 20 }));
}
const oldDir = archive(oldRev), newDir = archive(newRev);
try {
  const typedOld = run([join(here, "typed-boundary.mjs"), oldDir, "old"], root);
  const typedNew = run([join(here, "typed-boundary.mjs"), newDir, "new"], root);
  // Reuse the existing dispatch probe as the same requirement/check on both snapshots.
  const dispatch = {};
  for (const [label, dir] of [["old", oldDir], ["new", newDir]]) {
    for (const file of readdirSync(probeDir).filter(name => name.endsWith(".mjs"))) copyFileSync(join(probeDir, file), join(dir, file));
    const raw = execFileSync(process.execPath, ["probe.mjs"], { cwd: dir, encoding: "utf8", maxBuffer: 32 << 20 });
    const rows = JSON.parse(raw);
    dispatch[label] = Object.fromEntries(rows.map(r => [r.name, {
      firstCode: r.first?.code ?? null, delivery: r.afterFirst?.delivery ?? null,
      dispatch: r.afterFirst?.dispatch ?? null, calls: r.afterFirst?.calls?.length ?? null,
      retry: r.afterFix?.retry?.code ?? null,
    }]));
  }
  const counts = {};
  for (const [label, rev] of [["old", oldRev], ["new", newRev]]) {
    const files = execFileSync("git", ["-C", root, "grep", "-n", "-E", "\\^\\[A-Z_\\]\\+\\(\\?=:\\|\\$\\)|/\\^\\[A-Z_\\]\\+", rev, "--", "src/modules"], { encoding: "utf8" })
      .trim().split("\n").filter(Boolean);
    counts[label] = { messageCodeParsingSites: files.length, lines: files };
  }
  console.log(JSON.stringify({ oldRev, newRev, typedOld, typedNew, dispatch, counts }, null, 2));
} finally {
  rmSync(oldDir, { recursive: true, force: true });
  rmSync(newDir, { recursive: true, force: true });
}
