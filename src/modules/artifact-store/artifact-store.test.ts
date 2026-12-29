import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as nodeFs from "node:fs";
import {
  accessSync,
  chmodSync,
  constants as fsConstants,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openStore } from "./index.ts";
import { bytes, validate } from "../records/index.ts";

const parts = ["arcs", "arc-000001"] as const;
const record = (idealState: string) =>
  validate("arc", {
    schemaVersion: 4,
    arcId: "arc-000001",
    idealState,
    criteria: [{ id: "ISC-1", criterion: "The store preserves one published record." }],
  });
const artifactPath = (root: string) =>
  join(root, ".arc-loop", "arcs", "arc-000001", "arc.json");
const tempFiles = (root: string) =>
  readdirSync(join(root, ".arc-loop")).filter((name) => name.endsWith(".tmp"));
const errno = (code: string, message: string) =>
  Object.assign(new Error(message), { code });

type Step = "open" | "write" | "fsync" | "close" | "link" | "unlink";
type Fault = (real: (...args: any[]) => any, ...args: any[]) => any;

function injected(faults: Partial<Record<Step, Fault>> = {}) {
  const calls: Step[] = [];
  const wrap = (step: Step, real: (...args: any[]) => any) =>
    (...args: any[]) => {
      calls.push(step);
      const fault = faults[step];
      return fault ? fault(real, ...args) : real(...args);
    };
  const fs = {
    openSync: wrap("open", (path: string, flags: string, mode: number) => nodeFs.openSync(path, flags, mode)),
    writeFileSync: wrap("write", (fd: number, data: string) => nodeFs.writeFileSync(fd, data)),
    fsyncSync: wrap("fsync", (fd: number) => nodeFs.fsyncSync(fd)),
    closeSync: wrap("close", (fd: number) => nodeFs.closeSync(fd)),
    linkSync: wrap("link", (existing: string, next: string) => nodeFs.linkSync(existing, next)),
    unlinkSync: wrap("unlink", (path: string) => nodeFs.unlinkSync(path)),
  };
  return { fs, calls, count: (step: Step) => calls.filter((x) => x === step).length };
}
const before = (error: Error): Fault => () => {
  throw error;
};
const after = (error: Error): Fault => (real, ...args) => {
  real(...args);
  throw error;
};

test("put preserves canonical bytes, idempotent repeat, conflict, access policy and store methods", (t) => {
  const root = mkdtempSync(join(tmpdir(), "arc-store-"));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const store = openStore(root);
  const first = store.put(parts, "arc", record("Ideal one"));
  const file = artifactPath(root);
  const canonical = Buffer.from(bytes(first));
  assert.deepEqual(readFileSync(file), canonical);
  assert.equal(statSync(file).mode & 0o777, 0o400);
  assert.equal(statSync(join(root, ".arc-loop")).mode & 0o777, 0o700);
  assert.deepEqual(store.read(parts, "arc"), first);
  assert.equal(store.optional(parts, "arc"), true);
  assert.deepEqual(store.ids(["arcs"], "arc"), ["arc-000001"]);
  assert.deepEqual(store.publishedIds(["arcs"], "arc", "arc"), ["arc-000001"]);
  store.restrict(["arcs"], ["arc-000001"]);
  store.reserve(parts, "arc", ["arc.json"]);
  assert.deepEqual(readdirSync(join(root, ".arc-loop")), ["arcs"]);
  assert.deepEqual(tempFiles(root), []);
  if (process.getuid?.() !== 0) {
    assert.throws(() => accessSync(file, fsConstants.W_OK), /EACCES/);
  }
  const inode = statSync(file).ino;
  assert.deepEqual(store.put(parts, "arc", record("Ideal one")), first);
  assert.equal(statSync(file).ino, inode);
  assert.deepEqual(tempFiles(root), []);
  assert.throws(
    () => store.put(parts, "arc", record("Ideal other")),
    (error: any) => error?.code === "CONFLICT" && /CONFLICT/.test(error.message),
  );
  assert.equal(statSync(file).ino, inode);
  assert.deepEqual(readFileSync(file), canonical);
  assert.deepEqual(tempFiles(root), []);
  // An invalid record refuses before touching the filesystem or the port.
  const port = injected();
  const untouched = join(root, "fresh-project");
  assert.throws(
    () => openStore(untouched, port.fs).put(parts, "arc", { schemaVersion: 4 } as any),
    /INVALID_ARC/,
  );
  assert.equal(existsSync(join(untouched, ".arc-loop")), false);
  assert.equal(port.calls.length, 0);
});

type Case = {
  name: string;
  failures: Step[];
  after?: Step[];
  expect: {
    errors: Step[];
    publication: "published" | "absent" | "other" | "unknown";
    temps: number;
    artifact: boolean;
  };
};
const codes: Record<Step, string> = {
  open: "EACCES",
  write: "EIO",
  fsync: "EIO",
  close: "EBUSY",
  link: "EIO",
  unlink: "EBUSY",
};
const cases: Case[] = [
  { name: "acquisition", failures: ["open"], expect: { errors: ["open"], publication: "absent", temps: 0, artifact: false } },
  { name: "write", failures: ["write"], expect: { errors: ["write"], publication: "absent", temps: 0, artifact: false } },
  { name: "fsync", failures: ["fsync"], expect: { errors: ["fsync"], publication: "absent", temps: 0, artifact: false } },
  { name: "close", failures: ["close"], after: ["close"], expect: { errors: ["close"], publication: "absent", temps: 0, artifact: false } },
  { name: "link", failures: ["link"], expect: { errors: ["link"], publication: "absent", temps: 0, artifact: false } },
  { name: "link-ambiguous", failures: ["link"], after: ["link"], expect: { errors: ["link"], publication: "published", temps: 0, artifact: true } },
  { name: "unlink", failures: ["unlink"], expect: { errors: ["unlink"], publication: "published", temps: 1, artifact: true } },
  { name: "write+close", failures: ["write", "close"], after: ["close"], expect: { errors: ["write", "close"], publication: "absent", temps: 0, artifact: false } },
  { name: "link+unlink", failures: ["link", "unlink"], expect: { errors: ["link", "unlink"], publication: "absent", temps: 1, artifact: false } },
];

function faultsOf(testCase: Case, errors: Map<Step, Error>): Partial<Record<Step, Fault>> {
  const faults: Partial<Record<Step, Fault>> = {};
  for (const step of testCase.failures) {
    const error = errors.get(step)!;
    faults[step] = testCase.after?.includes(step) ? after(error) : before(error);
  }
  return faults;
}

test("put failures keep primary cause, secondary failures, readback publication and one cleanup", (t) => {
  const value = record("Ideal one");
  for (const testCase of cases) {
    const root = mkdtempSync(join(tmpdir(), "arc-store-fault-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const errors = new Map<Step, Error & { code: string }>();
    for (const step of testCase.failures) errors.set(step, errno(codes[step], step + " injected " + codes[step]));
    const port = injected(faultsOf(testCase, errors));
    let caught: any;
    try {
      openStore(root, port.fs).put(parts, "arc", value);
    } catch (error) {
      caught = error;
    }
    assert.ok(caught instanceof AggregateError, testCase.name + ": " + caught);
    const failure: any = caught;
    assert.equal(failure.code, errors.get(testCase.expect.errors[0])!.code, testCase.name);
    assert.equal(failure.cause, errors.get(testCase.expect.errors[0]), testCase.name);
    assert.equal(failure.publication, testCase.expect.publication, testCase.name);
    assert.deepEqual(caught.errors, testCase.expect.errors.map((step) => errors.get(step)), testCase.name);
    assert.match(caught.message, new RegExp("publication=" + testCase.expect.publication), testCase.name);
    for (const step of testCase.expect.errors) assert.ok(caught.message.includes(step + " injected"), testCase.name);
    const openSucceeded = !testCase.failures.includes("open");
    const writeSucceeded = openSucceeded && !testCase.failures.includes("write");
    const fsynced = writeSucceeded && !testCase.failures.includes("fsync");
    const closed = openSucceeded && !testCase.failures.includes("close");
    assert.equal(port.count("close"), openSucceeded ? 1 : 0, testCase.name);
    assert.equal(port.count("write"), openSucceeded ? 1 : 0, testCase.name);
    assert.equal(port.count("fsync"), writeSucceeded ? 1 : 0, testCase.name);
    assert.equal(port.count("link"), writeSucceeded && fsynced && closed ? 1 : 0, testCase.name);
    assert.equal(port.count("unlink"), openSucceeded ? 1 : 0, testCase.name);
    assert.equal(tempFiles(root).length, testCase.expect.temps, testCase.name);
    const file = artifactPath(root);
    assert.equal(existsSync(file), testCase.expect.artifact, testCase.name);
    if (testCase.expect.artifact) {
      assert.deepEqual(readFileSync(file), Buffer.from(bytes(value)), testCase.name);
    }
  }
});

test("CLI keeps errno code and shows publication state on a real failed put", { timeout: 30000 }, (t) => {
  const project = mkdtempSync(join(tmpdir(), "arc-store-cli-"));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  const entry = fileURLToPath(new URL("../../composition/arc-loop.ts", import.meta.url));
  const create = (ideal: string) =>
    spawnSync(
      process.execPath,
      [
        entry,
        "arc",
        "create",
        "--ideal",
        ideal,
        "--criteria",
        JSON.stringify([{ id: "ISC-1", criterion: "The store preserves one published record." }]),
        "--json",
      ],
      { cwd: project, encoding: "utf8" },
    );
  const first = create("Ideal one");
  assert.equal(first.status, 0, first.stdout + first.stderr);
  if (process.getuid?.() === 0) return;
  chmodSync(join(project, ".arc-loop"), 0o500);
  try {
    const denied = create("Ideal two");
    assert.equal(denied.status, 2, denied.stdout + denied.stderr);
    const body = JSON.parse(denied.stdout);
    assert.equal(body.code, "EACCES");
    assert.match(body.message, /publication=absent/);
  } finally {
    chmodSync(join(project, ".arc-loop"), 0o700);
  }
});
