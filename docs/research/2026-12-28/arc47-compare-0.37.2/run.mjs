// Restores old and new source paths from git snapshots, runs the same probe,
// and records static counts. No checkout state is modified.
import { execFileSync } from "node:child_process";
import { mkdtempSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const [root, oldRev, newRev] = process.argv.slice(2);
if (!root || !oldRev || !newRev) throw Error("usage: node run.mjs <repo-root> <old-rev> <new-rev>");
const here = dirname(fileURLToPath(import.meta.url));
function archive(rev) {
  const dir = mkdtempSync(join(tmpdir(), `arc47-compare-${rev}-`));
  execFileSync("sh", ["-c", `git -C "${root}" archive ${rev} src package.json | tar -x -C "${dir}"`]);
  symlinkSync(join(root, "node_modules"), join(dir, "node_modules"));
  return dir;
}
function run(probe, args, cwd) {
  return JSON.parse(execFileSync(process.execPath, [probe, ...args], { cwd, encoding: "utf8", maxBuffer: 16 << 20 }));
}
function count(rev, pattern) {
  try {
    const out = execFileSync("git", ["-C", root, "grep", "-n", "-E", pattern, rev, "--", "src/modules", "src/composition"], { encoding: "utf8" }).trim();
    return out ? out.split("\n") : [];
  } catch (error) { if (error.status === 1) return []; throw error; }
}
const oldDir = archive(oldRev), newDir = archive(newRev);
try {
  const oldPath = run(join(here, "typed-boundary.mjs"), [oldDir, "old"], root);
  const newPath = run(join(here, "typed-boundary.mjs"), [newDir, "new"], root);
  console.log(JSON.stringify({
    oldRev, newRev,
    probe: { old: oldPath, new: newPath },
    staticMessagesParsedForCode: {
      old: count(oldRev, "prefix\\.exec|\\^\\[A-Z_\\]\\+"),
      new: count(newRev, "prefix\\.exec|\\^\\[A-Z_\\]\\+"),
    },
  }, null, 2));
} finally {
  rmSync(oldDir, { recursive: true, force: true });
  rmSync(newDir, { recursive: true, force: true });
}
