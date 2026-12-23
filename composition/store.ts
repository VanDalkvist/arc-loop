import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";

const ajv = new Ajv2020({ strict: true });
export function validate<T>(kind: string, value: unknown): T {
  const schema = new URL(`../schemas/v1/${kind}.schema.json`, import.meta.url);
  const check = ajv.compile(JSON.parse(readFileSync(schema, "utf8")));
  if (!check(value))
    throw Error(
      `INVALID_${kind.toUpperCase()}: ${ajv.errorsText(check.errors)}`,
    );
  return value as T;
}
export function bytes(value: unknown) {
  return (
    JSON.stringify(
      value,
      (_, v) =>
        v && typeof v === "object" && !Array.isArray(v)
          ? Object.fromEntries(
              Object.keys(v)
                .sort()
                .map((k) => [k, v[k]]),
            )
          : v,
      2,
    ) + "\n"
  );
}
export const digest = (value: unknown) =>
  createHash("sha256").update(bytes(value)).digest("hex");

// Only operate in a trusted working directory. Reject redirected artifact paths.
export function directory(parts: string[], allowed: string[], create: boolean) {
  let path = ".";
  for (const part of parts) {
    path = join(path, part);
    if (create && !existsSync(path)) mkdirSync(path);
    if (!lstatSync(path).isDirectory()) throw Error("NOT_DIRECTORY");
  }
  for (const entry of readdirSync(path)) {
    if (
      !allowed.includes(entry) ||
      lstatSync(join(path, entry)).isSymbolicLink()
    )
      throw Error("UNEXPECTED_ENTRY");
  }
  return path;
}
export function read<T>(dir: string, kind: string): T {
  const path = join(dir, kind + ".json");
  if (!lstatSync(path).isFile()) throw Error(`NOT_FILE:${kind}`);
  const data = readFileSync(path, "utf8");
  const value = validate<T>(kind, JSON.parse(data));
  if (bytes(value) !== data) throw Error(`NON_CANONICAL:${kind}`);
  return value;
}
// Publish complete files only. A competing writer cannot replace a previous record.
export function put(dir: string, kind: string, value: unknown) {
  const data = bytes(validate(kind, value));
  const file = join(dir, kind + ".json");
  if (!existsSync(file)) {
    const temp = join(".arc-loop", randomUUID() + ".tmp");
    writeFileSync(temp, data, { flag: "wx", mode: 0o600 });
    try {
      linkSync(temp, file);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    } finally {
      unlinkSync(temp);
    }
  }
  if (bytes(read(dir, kind)) !== data) throw Error(`CONFLICT:${kind}`);
}
