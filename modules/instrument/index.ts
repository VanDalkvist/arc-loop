import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { digest, type Instrument } from "../records/index.ts";

// Locate the executing source, never the consumer's checkout. The digest covers
// first-party source, wire schema and declared dependency inputs, not an attestation
// of the OS or installed dependencies.
export function identifyInstrument(): Instrument {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const directories = ["composition", "modules", "schemas"];
  const files = ["package.json", "package-lock.json"];
  function walk(dir: string) {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) files.push(path);
      else throw Error("UNSUPPORTED_INSTRUMENT_FILE:" + path);
    }
  }
  directories.forEach(walk);
  const manifest = files.sort().map((path) => ({
    path,
    sha256: createHash("sha256").update(readFileSync(join(root, path))).digest("hex"),
  }));
  const sourceSha256 = digest(manifest);
  try {
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (relative(root, git("rev-parse", "--show-toplevel")) !== "")
      return { sourceSha256 };
    const revision = git("rev-parse", "HEAD");
    const tree = git("ls-tree", "-r", "--name-only", "HEAD", "--", ...directories, "package.json", "package-lock.json").split("\n").sort();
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
