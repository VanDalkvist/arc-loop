import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { digest, type Instrument } from "../records/index.ts";
import { fail } from "../failure/index.ts";

// Locate the executing source, never the consumer's checkout. The digest covers
// first-party source, wire schema and declared dependency inputs, not an attestation
// of the OS or installed dependencies.
export function identifyInstrument(): Instrument {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const runtime = relative(root, fileURLToPath(new URL("../../", import.meta.url)));
  if (runtime !== "src" && runtime !== "dist")
    fail("UNSUPPORTED_INSTRUMENT_FILE", "UNSUPPORTED_INSTRUMENT_FILE:" + runtime);
  const directories = [runtime];
  const dependencyInput = runtime === "src" ? "package-lock.json" : "dist/dependency-input.json";
  const files = ["package.json"];
  // The same scope applies to the actual checkout and the Git tree. Module tests
  // and fixtures, like the agent's authored skill, do not evaluate receipts.
  const production = (path: string) =>
    !path.startsWith("src/skills/") && !path.split("/").includes("fixtures") &&
    !path.endsWith(".test.ts") && !path.endsWith(".test.js");
  for (const path of [...files, dependencyInput]) {
    if (!lstatSync(join(root, path)).isFile())
      fail("UNSUPPORTED_INSTRUMENT_FILE", "UNSUPPORTED_INSTRUMENT_FILE:" + path);
  }
  function walk(dir: string) {
    if (!lstatSync(join(root, dir)).isDirectory())
      fail("UNSUPPORTED_INSTRUMENT_FILE", "UNSUPPORTED_INSTRUMENT_FILE:" + dir);
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (!production(path)) continue;
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) files.push(path);
      else fail("UNSUPPORTED_INSTRUMENT_FILE", "UNSUPPORTED_INSTRUMENT_FILE:" + path);
    }
  }
  directories.forEach(walk);
  if (runtime === "src") files.push(dependencyInput);
  const manifest = files.sort().map((path) => ({
    path,
    sha256: createHash("sha256").update(readFileSync(join(root, path))).digest("hex"),
  }));
  const sourceSha256 = digest(manifest);
  // Emitted bytes are not a Git source tree, even when built inside one.
  if (runtime === "dist") return { sourceSha256 };
  try {
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (relative(root, git("rev-parse", "--show-toplevel")) !== "")
      return { sourceSha256 };
    const revision = git("rev-parse", "HEAD");
    const entries = git("ls-tree", "-r", "-z", revision, "--", ...directories, "package.json", "package-lock.json")
      .split("\0").filter(Boolean).map(entry => {
        const tab = entry.indexOf("\t");
        return { mode: entry.slice(0, tab).split(" ")[0], path: entry.slice(tab + 1) };
      }).filter(entry => production(entry.path));
    if (entries.some(entry => !["100644", "100755"].includes(entry.mode))) return { sourceSha256 };
    const tree = entries.map(entry => entry.path).sort();
    if (JSON.stringify(tree) !== JSON.stringify(files)) return { sourceSha256 };
    // Compare the actual bytes, including ignored files and unstaged/index changes.
    for (const item of manifest) {
      const blob = execFileSync("git", ["show", revision + ":" + item.path], {
        cwd: root, stdio: ["ignore", "pipe", "ignore"],
      });
      if (createHash("sha256").update(blob).digest("hex") !== item.sha256)
        return { sourceSha256 };
    }
    return { sourceSha256, gitRevision: revision };
  } catch {
    return { sourceSha256 };
  }
}
