import { createHash, randomUUID } from "node:crypto";
import { closeSync, fsyncSync, lstatSync, openSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { Ajv2020 } from "ajv/dist/2020.js";
import { z } from "incur";

type JsonObject = Record<string, unknown>;
type Role = "guide" | "sensor" | "gate";
type Execution = "computational" | "inferential";
type State = "active" | "disabled" | "archived";
export type ToolBinding = {
  id: string;
  package: string;
  version: string;
  revision: string;
  role: Role;
  execution: Execution;
  purpose: string;
  inputSchema: JsonObject;
};
export type Connection = ToolBinding & { state: State; settings: JsonObject; reason?: string };
export type ConnectionView = Connection & { issue?: string };
type Provider = { binding: ToolBinding; target: string; exportName: string };
type Config = { schemaVersion: 1; connections: Connection[] };
const pkgPattern = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
const idPattern = /^[a-z][a-z0-9-]{0,62}$/;
const versionPattern = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const shaPattern = /^[a-f0-9]{64}$/;
const role = z.enum(["guide", "sensor", "gate"]);
const execution = z.enum(["computational", "inferential"]);
const schemaObject = z.record(z.string(), z.json());
const storedConnection = z.strictObject({
  id: z.string().regex(idPattern), package: z.string().regex(pkgPattern),
  version: z.string().regex(versionPattern), revision: z.string().regex(shaPattern),
  role, execution, purpose: z.string().trim().min(1), inputSchema: schemaObject,
  state: z.enum(["active", "disabled", "archived"]), settings: schemaObject,
  reason: z.string().trim().min(1).optional(),
});
const configSchema = z.strictObject({ schemaVersion: z.literal(1), connections: z.array(storedConnection) });
const descriptor = z.strictObject({
  id: z.string().regex(idPattern), role, execution, purpose: z.string().trim().min(1),
  inputSchema: schemaObject,
  entry: z.string().regex(/^\.\/[a-zA-Z0-9][a-zA-Z0-9._-]*(?:\/[a-zA-Z0-9][a-zA-Z0-9._-]*)*$/),
  export: z.string().regex(/^[A-Za-z_$][A-Za-z0-9_$]*$/),
});
const catalog = z.strictObject({ tools: z.array(descriptor).min(1) });
const validator = new Ajv2020({ strict: false, addUsedSchema: false });
const fail = (code: string): never => { throw Error(code); };
const hash = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const message = (error: unknown) => error instanceof Error ? error.message : String(error);
const errorCode = (error: unknown) => (error as NodeJS.ErrnoException)?.code;
const canonical = (value: unknown) => JSON.stringify(value, (_k, v) =>
  v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v, 2) + "\n";
const key = (b: ToolBinding) => [b.package, b.id, b.version, b.revision].join(":");
const sorted = (rows: Connection[]) => rows.slice().sort((a,b) =>
  key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
const selected = (row: Connection) => row.state !== "archived";
const toolBinding = (row: ToolBinding): ToolBinding => ({
  id: row.id, package: row.package, version: row.version, revision: row.revision,
  role: row.role, execution: row.execution, purpose: row.purpose, inputSchema: row.inputSchema,
});
function validPackage(packageName: string) {
  if (!pkgPattern.test(packageName)) fail("EXPECTED_INSTALLED_PACKAGE_NAME");
}
function validSchema(inputSchema: JsonObject) {
  if (inputSchema.type !== "object" || !validator.validateSchema(inputSchema))
    fail("INVALID_PROVIDER_INPUT_SCHEMA");
  try { return { parser: z.fromJSONSchema(inputSchema), validate: validator.compile(inputSchema) }; }
  catch { return fail("INVALID_PROVIDER_INPUT_SCHEMA"); }
}

// Native package exports resolution is anchored to the consumer project. The explicit local
// installation and realpath check prevent ancestor/global or arbitrary file resolution.
function describe(projectDir: string, packageName: string, toolId?: string): Provider[] {
  validPackage(packageName);
  const require = createRequire(join(projectDir, "package.json"));
  const packageRoot = realpathSync(join(projectDir, "node_modules", packageName));
  const inside = (subpath: string) => {
    const target = realpathSync(require.resolve(packageName + "/" + subpath));
    const local = relative(packageRoot, target);
    if (!local || local === ".." || local.startsWith(".." + sep) || local.startsWith(sep))
      fail("OUTSIDE_INSTALLED_PACKAGE");
    return target;
  };
  const manifestPath = join(packageRoot, "package.json");
  if (!lstatSync(manifestPath).isFile()) fail("INVALID_PROVIDER_MANIFEST");
  const manifestBytes = readFileSync(manifestPath);
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  if (manifest.name !== packageName || typeof manifest.version !== "string" ||
    !versionPattern.test(manifest.version) || !manifest.exports ||
    !Object.hasOwn(manifest.exports, "./arc-loop-tools")) fail("INVALID_PROVIDER_MANIFEST");
  const catalogPath = inside("arc-loop-tools");
  if (extname(catalogPath) !== ".json") fail("EXPECTED_PROVIDER_JSON");
  const catalogBytes = readFileSync(catalogPath);
  const parsed = catalog.safeParse(JSON.parse(catalogBytes.toString("utf8")));
  if (!parsed.success) return fail("INVALID_PROVIDER_DESCRIPTOR");
  const ids = new Set<string>();
  for (const d of parsed.data.tools) {
    if (ids.has(d.id)) fail("DUPLICATE_PROVIDER_TOOL:" + d.id);
    ids.add(d.id);
  }
  return parsed.data.tools.filter(d => toolId === undefined || d.id === toolId).map(d => {
    validSchema(d.inputSchema);
    const target = inside(d.entry.slice(2));
    const extension = extname(target);
    // ESM named exports only. The revision-specific import URL can then distinguish
    // an explicit repin in an already running process (CommonJS require caches cannot).
    if (extension !== ".mjs") {
      if (extension !== ".js") fail("EXPECTED_PROVIDER_ESM");
      let cursor = dirname(target);
      for (;;) {
        try {
          const metadata = JSON.parse(readFileSync(join(cursor,"package.json"),"utf8"));
          if (metadata.type !== "module") fail("EXPECTED_PROVIDER_ESM");
          break;
        } catch (error) {
          if (errorCode(error) !== "ENOENT" || cursor === packageRoot) throw error;
          cursor = dirname(cursor);
        }
      }
    }
    const revision = hash(canonical({
      manifestSha256: hash(manifestBytes),
      descriptorSha256: hash(catalogBytes),
      entry: relative(packageRoot, target),
      entrySha256: hash(readFileSync(target)),
    }));
    return { binding: {
      id: d.id, package: packageName, version: manifest.version, revision,
      role: d.role, execution: d.execution, purpose: d.purpose, inputSchema: d.inputSchema,
    }, target, exportName: d.export };
  });
}
function inspectError(error: unknown): string {
  return ["ENOENT", "MODULE_NOT_FOUND"].includes(errorCode(error) ?? "")
    ? "PROVIDER_NOT_INSTALLED" : message(error);
}

export function createProjectTools(projectDir: string) {
  const root = resolve(projectDir);
  const file = join(root, "arc-loop.tools.json");
  const lock = file + ".lock";
  function read(): Config {
    try {
      if (!lstatSync(file).isFile()) return fail("INVALID_PROJECT_TOOLS_FILE");
      const parsed = configSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
      if (!parsed.success) return fail("INVALID_PROJECT_TOOLS_FILE");
      const rows = parsed.data.connections;
      const keys = new Set<string>(), activeIds = new Set<string>();
      for (const row of rows) {
        if (keys.has(key(row)) || (selected(row) && activeIds.has(row.id)) ||
          (row.state === "archived" ? row.reason === undefined : row.reason !== undefined))
          fail("INVALID_PROJECT_TOOLS_FILE");
        keys.add(key(row));
        if (selected(row)) activeIds.add(row.id);
      }
      return parsed.data;
    } catch (error) {
      if (errorCode(error) === "ENOENT") return { schemaVersion: 1, connections: [] };
      throw error;
    }
  }
  function save(config: Config) {
    const tmp = file + "." + randomUUID() + ".tmp";
    const fd = openSync(tmp, "wx", 0o600);
    try {
      try {
        writeFileSync(fd, canonical({ ...config, connections: sorted(config.connections) }));
        fsyncSync(fd);
      } finally { closeSync(fd); }
      renameSync(tmp, file);
    } finally {
      try { unlinkSync(tmp); } catch (error) {
        if (errorCode(error) !== "ENOENT") throw error;
      }
    }
  }
  function mutate<T>(fn: (config: Config) => T): T {
    let fd;
    try { fd = openSync(lock, "wx", 0o600); }
    catch (error) {
      if (errorCode(error) === "EEXIST") return fail("PROJECT_TOOLS_WRITE_LOCKED");
      throw error;
    }
    try {
      const config = read();
      const result = fn(config);
      save(config);
      return result;
    } finally {
      try { closeSync(fd); } finally { unlinkSync(lock); }
    }
  }
  function select(rows: Connection[], name: string, id?: string): Connection[] {
    validPackage(name);
    if (id !== undefined && !idPattern.test(id)) fail("INVALID_TOOL_ID");
    const scoped = rows.filter(row => row.package === name && (id === undefined || row.id === id));
    const current = scoped.filter(selected);
    if (!current.length) fail(scoped.length ? "ARCHIVED_REVISION" : "UNKNOWN_CONNECTION");
    return current;
  }
  function checked(row: Connection): Provider {
    const provider = describe(root, row.package, row.id)[0];
    if (!provider || canonical(provider.binding) !== canonical(toolBinding(row)))
      return fail("PROVIDER_REVISION_CHANGED");
    return provider;
  }
  function add(packageName: string, toolId?: string, settings: JsonObject = {}): Connection[] {
    if (toolId !== undefined && !idPattern.test(toolId)) fail("INVALID_TOOL_ID");
    const settingsValue = schemaObject.safeParse(settings);
    if (!settingsValue.success) return fail("INVALID_TOOL_SETTINGS");
    return mutate(config => {
      const providers = describe(root, packageName, toolId);
      if (!providers.length) fail("UNKNOWN_PROVIDER_TOOL");
      const rows = providers.map(p => {
        if (config.connections.some(row => row.state === "archived" && key(row) === key(p.binding)))
          fail("ARCHIVED_REVISION");
        if (config.connections.some(row => selected(row) && row.id === p.binding.id))
          fail("TOOL_ID_ALREADY_CONNECTED:" + p.binding.id);
        return { ...p.binding, state: "active" as const, settings: settingsValue.data };
      });
      config.connections.push(...rows);
      return rows;
    });
  }
  function setEnabled(packageName: string, enabled: boolean, toolId?: string): Connection[] {
    return mutate(config => {
      const rows = select(config.connections, packageName, toolId);
      if (enabled) rows.forEach(checked);
      rows.forEach(row => row.state = enabled ? "active" : "disabled");
      return rows;
    });
  }
  function remove(packageName: string, toolId?: string): Connection[] {
    return mutate(config => {
      const rows = select(config.connections, packageName, toolId);
      config.connections = config.connections.filter(row => !rows.includes(row));
      return rows;
    });
  }
  function archive(packageName: string, reason: string, toolId?: string): Connection[] {
    if (typeof reason !== "string" || !reason.trim()) fail("ARCHIVE_REASON_REQUIRED");
    return mutate(config => {
      const rows = select(config.connections, packageName, toolId);
      rows.forEach(row => { row.state = "archived"; row.reason = reason.trim(); });
      return rows;
    });
  }
  function list(): ConnectionView[] {
    return read().connections.map(row => {
      if (!selected(row)) return row; // Historical identity, no package inspection.
      try { checked(row); return row; }
      catch (error) { return { ...row, issue: inspectError(error) }; }
    });
  }
  function available(): ToolBinding[] {
    return list().flatMap(row => row.state === "active" && !row.issue ? [toolBinding(row)] : []);
  }
  async function invoke(binding: ToolBinding, input: unknown) {
    function current() {
      const row = read().connections.find(row => row.state === "active" &&
        canonical(toolBinding(row)) === canonical(toolBinding(binding)));
      if (!row) return fail("TOOL_NOT_ACTIVE");
      return { row, provider: checked(row) };
    }
    const { provider } = current();
    const schema = validSchema(provider.binding.inputSchema);
    const validated = schema.parser.safeParse(input);
    if (!schema.validate(input) || !validated.success) return fail("INVALID_TOOL_INPUT");
    // No code imported during add/discovery; executing reviewed provider code is trusted.
    const url = pathToFileURL(provider.target);
    url.searchParams.set("arcLoopRevision", provider.binding.revision);
    const module = await import(url.href);
    const { row } = current();
    const fn = module[provider.exportName];
    if (typeof fn !== "function") return fail("MISSING_PROVIDER_EXPORT");
    const { id, package: pkg, version, revision, role, execution } = provider.binding;
    return { tool: { id, package: pkg, version, revision, role, execution },
      result: await fn(validated.data, { settings: row.settings, projectDir: root }) };
  }
  return { add, setEnabled, remove, archive, list, available, invoke };
}
export type ProjectTools = ReturnType<typeof createProjectTools>;
