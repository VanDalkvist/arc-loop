import { createHash, randomUUID } from "node:crypto";
import { closeSync, existsSync, fsyncSync, lstatSync, openSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { Schema } from "effect";
import { fail, failureCode } from "../failure/index.ts";
import { type ReadArc, type ReadLessons, ToolContractId, ToolDescriptorFields, ToolId, compileToolInputSchema, decodeToolManifest } from "../tool-sdk/index.ts";

type JsonObject = Record<string, unknown>;
const PackageName = Schema.String.check(Schema.isPattern(/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/u));
const PackageVersion = Schema.String.check(Schema.isPattern(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u));
const Revision = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/u));
const Nonblank = Schema.String.check(Schema.isPattern(/\S/u));
const { entry: _entry, export: _export, measurement: _measurement, ...metadata } = ToolDescriptorFields;
const MeasurementBinding = Schema.Struct({
  contract: ToolContractId, criterion: Nonblank, fingerprint: Revision,
});
const Binding = Schema.Struct({
  ...metadata, measurement: Schema.optionalKey(MeasurementBinding),
  package: PackageName, version: PackageVersion, revision: Revision,
});
const StoredConnection = Schema.Struct({
  ...Binding.fields, state: Schema.Literals(["active", "disabled", "archived"]),
  settings: Schema.JsonObject, reason: Schema.optionalKey(Nonblank),
});
const ConfigSchema = Schema.Struct({
  schemaVersion: Schema.Literal(1), connections: Schema.Array(StoredConnection),
});
export type ToolBinding = typeof Binding.Type;
export type Connection = typeof StoredConnection.Type;
export type ConnectionView = Connection & { issue?: string };
export type CatalogState = "active" | "not_connected" | "unavailable" | "disabled_by_owner" | "archived_by_owner";
export type CatalogEntry = {
  readonly state: CatalogState;
  readonly binding: ToolBinding;
  readonly trustedBundled: boolean;
  readonly source: "project" | "distribution";
  readonly issue?: string;
  readonly reason?: string;
  readonly connectable?: boolean;
};
export type ConnectResult = {
  readonly status: "already_active_by_default" | "connected" | "refreshed" | "already_active";
  readonly connected: readonly ToolBinding[];
  readonly refreshed: readonly ToolBinding[];
  readonly unchanged: readonly ToolBinding[];
  readonly note: string;
};
type Provider = {
  binding: ToolBinding; target: string; exportName: string;
  contract?: { target: string; inputName: string; interpretName: string };
};
/** A provider-owned pure measurement contract, loaded only for an active pinned binding. */
export type MeasurementContract = {
  readonly tool: { readonly id: string; readonly package: string };
  readonly contract: string;
  readonly criterion: string;
  readonly fingerprint: string;
  readonly input: (context: { readonly target: string; readonly revision: string; readonly source: string }) => unknown;
  readonly interpret: (response: unknown, context: { readonly target: string; readonly revision: string }) => unknown;
};
type Config = { schemaVersion: (typeof ConfigSchema.Type)["schemaVersion"]; connections: Connection[] };
const decodeConfig = Schema.decodeUnknownSync(Schema.fromJsonString(ConfigSchema), { onExcessProperty: "error" });
const decodeJsonObject = Schema.decodeUnknownSync(Schema.JsonObject, { onExcessProperty: "error" });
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
  ...(row.moments ? { moments: row.moments } : {}),
  ...(row.measurement ? { measurement: row.measurement } : {}),
});
function validPackage(packageName: string) {
  if (!Schema.is(PackageName)(packageName)) fail("EXPECTED_INSTALLED_PACKAGE_NAME");
}
type CheckTransport = (inputSchema: JsonObject) => unknown;
function validSchema(inputSchema: JsonObject, checkTransport: CheckTransport) {
  const validate = compileToolInputSchema(inputSchema);
  // Admission also requires the declared schema to be presentable by Incur.
  // This is transport compatibility; runtime input authority belongs to Effect.
  try { checkTransport(inputSchema); }
  catch (cause) { return fail("INVALID_PROVIDER_INPUT_SCHEMA", "INVALID_PROVIDER_INPUT_SCHEMA: unsupported by the Incur transport: " + message(cause), { cause }); }
  return validate;
}

// Native package exports resolution is anchored to the consumer project. The explicit local
// installation and realpath check prevent ancestor/global or arbitrary file resolution.
// A contract is one self-contained CommonJS module. Its bytes and the
// selected export names are the whole semantic identity; hidden helper
// dependencies would change interpretation without changing the fingerprint.
function contractIsSelfContained(source: string) {
  return !/\brequire\s*\(|\bmodule\.require\b|\bimport\s*\(|\bimport\s+[^;\n]*\bfrom\b|\bexport\s+[^;\n]*\bfrom\b|\bnew\s+Function\b|(?<![.\w])eval\s*\(/u.test(source);
}
function describe(projectDir: string, checkTransport: CheckTransport, packageName: string, toolId?: string): Provider[] {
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
    !Schema.is(PackageVersion)(manifest.version) || !manifest.exports ||
    !Object.hasOwn(manifest.exports, "./arc-loop-tools")) fail("INVALID_PROVIDER_MANIFEST");
  const catalogPath = inside("arc-loop-tools");
  if (extname(catalogPath) !== ".json") fail("EXPECTED_PROVIDER_JSON");
  const catalogBytes = readFileSync(catalogPath);
  let parsed;
  try { parsed = decodeToolManifest(JSON.parse(catalogBytes.toString("utf8"))); }
  catch { return fail("INVALID_PROVIDER_DESCRIPTOR"); }
  const ids = new Set<string>();
  for (const d of parsed.tools) {
    if (ids.has(d.id)) fail("DUPLICATE_PROVIDER_TOOL", "DUPLICATE_PROVIDER_TOOL:" + d.id);
    ids.add(d.id);
  }
  return parsed.tools.filter(d => toolId === undefined || d.id === toolId).map(d => {
    validSchema(d.inputSchema, checkTransport);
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
    let measurement: {
      binding: { contract: string; criterion: string; fingerprint: string };
      target: string; inputName: string; interpretName: string;
    } | undefined;
    if (d.measurement) {
      const contractTarget = inside(d.measurement.entry.slice(2));
      // The synchronous contract interpreter is a plain CommonJS module so a repin
      // in one process can drop its require cache entry and load the new bytes.
      if (extname(contractTarget) !== ".cjs") fail("EXPECTED_PROVIDER_CONTRACT_CJS");
      const contractBytes = readFileSync(contractTarget);
      if (!contractIsSelfContained(contractBytes.toString("utf8"))) fail("PROVIDER_CONTRACT_NOT_SELF_CONTAINED");
      const fingerprint = hash(canonical({
        contract: d.measurement.contract,
        criterion: d.measurement.criterion,
        input: d.measurement.input,
        interpret: d.measurement.interpret,
        moduleSha256: hash(contractBytes),
      }));
      measurement = {
        binding: { contract: d.measurement.contract, criterion: d.measurement.criterion, fingerprint },
        target: contractTarget, inputName: d.measurement.input, interpretName: d.measurement.interpret,
      };
    }
    const revision = hash(canonical({
      manifestSha256: hash(manifestBytes),
      descriptorSha256: hash(catalogBytes),
      entry: relative(packageRoot, target),
      entrySha256: hash(readFileSync(target)),
      ...(measurement ? {
        contract: relative(packageRoot, measurement.target),
        contractSha256: hash(readFileSync(measurement.target)),
      } : {}),
    }));
    return { binding: {
      id: d.id, package: packageName, version: manifest.version, revision,
      role: d.role, execution: d.execution, purpose: d.purpose.trim(), inputSchema: d.inputSchema,
      ...(d.moments ? { moments: d.moments } : {}),
      ...(measurement ? { measurement: measurement.binding } : {}),
    }, target, exportName: d.export,
    ...(measurement ? { contract: { target: measurement.target, inputName: measurement.inputName, interpretName: measurement.interpretName } } : {}) };
  });
}
function inspectError(error: unknown): string {
  return ["ENOENT", "MODULE_NOT_FOUND"].includes(errorCode(error) ?? "")
    ? "PROVIDER_NOT_INSTALLED" : message(error);
}

export interface ProjectToolOptions {
  presentInputSchema: CheckTransport;
  readArc?: ReadArc;
  /** Read-only project lesson index; core owns parsing, provenance and archive state. */
  readLessons?: ReadLessons;
  /** Distribution-owned coordinates; external packages remain unrestricted. */
  distribution?: { root: string; packages: readonly string[]; defaults: readonly string[] };
}
export function createProjectTools(projectDir: string, options: ProjectToolOptions) {
  const { presentInputSchema } = options;
  const root = resolve(projectDir);
  const file = join(root, "arc-loop.tools.json");
  const lock = file + ".lock";
  const shipped = new Set(options.distribution?.packages ?? []);
  const defaultTools = new Set(options.distribution?.defaults ?? []);
  const distributionRoot = options.distribution ? resolve(options.distribution.root) : undefined;
  const trustedBundled = (packageName: string) => shipped.has(packageName) && defaultTools.has(packageName);
  function sources(packageName: string): string[] {
    return shipped.has(packageName) && distributionRoot && distributionRoot !== root ? [distributionRoot, root] : [root];
  }
  type CatalogIssue = { package: string; id?: string; code: string };
  const issueCode=(e:unknown)=>failureCode(e,"READ_FAILED");
  function initial(report?: (issue:CatalogIssue)=>void): Config {
    const rows: Connection[] = [], ids = new Set<string>();
    for (const name of shipped) {
      if (!options.distribution!.defaults.includes(name)) continue;
      let providers: Provider[];
      try { providers = describe(distributionRoot!, presentInputSchema, name); }
      catch (error) { report?.({package:name,code:issueCode(error)}); continue; } // A missing installation cannot supply a tool or suppress a neighbor.
      for (const p of providers) {
        if (ids.has(p.binding.id)) fail("DUPLICATE_DISTRIBUTION_TOOL_ID", "DUPLICATE_DISTRIBUTION_TOOL_ID:" + p.binding.id);
        ids.add(p.binding.id);
        rows.push({ ...p.binding, state: "active", settings: {} });
      }
    }
    return { schemaVersion: 1, connections: rows };
  }
  function read(report?: (issue:CatalogIssue)=>void): Config {
    try {
      if (!lstatSync(file).isFile()) return fail("INVALID_PROJECT_TOOLS_FILE");
      const raw = readFileSync(file, "utf8");
      let parsed;
      try { parsed = decodeConfig(raw); }
      catch { return fail("INVALID_PROJECT_TOOLS_FILE"); }
      const rows = parsed.connections;
      const keys = new Set<string>(), activeIds = new Set<string>();
      for (const row of rows) {
        if (keys.has(key(row)) || (selected(row) && activeIds.has(row.id)) ||
          (row.state === "archived" ? row.reason === undefined : row.reason !== undefined))
          fail("INVALID_PROJECT_TOOLS_FILE");
        keys.add(key(row));
        if (selected(row)) activeIds.add(row.id);
      }
      return { ...parsed, connections: [...rows] };
    } catch (error) {
      // No file: inherit the shipped set without writing. An existing empty file is authoritative.
      if (errorCode(error) === "ENOENT") return initial(report);
      throw error;
    }
  }
  function saveEncoded(encoded: string) {
    const tmp = file + "." + randomUUID() + ".tmp";
    const fd = openSync(tmp, "wx", 0o600);
    try {
      try {
        writeFileSync(fd, encoded);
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
      const encoded = canonical({ ...config, connections: sorted(config.connections) });
      let current: string | undefined;
      try { current = readFileSync(file, "utf8"); }
      catch (error) { if (errorCode(error) !== "ENOENT") throw error; }
      if (current !== encoded) saveEncoded(encoded);
      return result;
    } finally {
      try { closeSync(fd); } finally { unlinkSync(lock); }
    }
  }
  function select(rows: Connection[], name: string, id?: string): Connection[] {
    validPackage(name);
    if (id !== undefined && !Schema.is(ToolId)(id)) fail("INVALID_TOOL_ID");
    const scoped = rows.filter(row => row.package === name && (id === undefined || row.id === id));
    const current = scoped.filter(selected);
    if (!current.length) fail(scoped.length ? "ARCHIVED_REVISION" : "UNKNOWN_CONNECTION");
    return current;
  }
  function checked(row: Connection): Provider {
    let firstError: unknown, found = false;
    for (const location of sources(row.package)) {
      try {
        const p = describe(location, presentInputSchema, row.package, row.id)[0];
        if (!p) continue;
        found = true;
        if (canonical(p.binding) === canonical(toolBinding(row))) return p;
      } catch (error) { firstError ??= error; }
    }
    if (!found && firstError) throw firstError;
    return fail("PROVIDER_REVISION_CHANGED");
  }
  function add(packageName: string, toolId?: string, settings: JsonObject = {}): Connection[] {
    if (toolId !== undefined && !Schema.is(ToolId)(toolId)) fail("INVALID_TOOL_ID");
    let settingsValue;
    try { settingsValue = decodeJsonObject(settings); }
    catch { return fail("INVALID_TOOL_SETTINGS"); }
    return mutate(config => {
      // Explicit project installation is a deliberate choice on add. Every later call still requires the exact pin.
      const source = shipped.has(packageName) && !existsSync(join(root, "node_modules", packageName)) ? distributionRoot! : root;
      const providers = describe(source, presentInputSchema, packageName, toolId);
      if (!providers.length) fail("UNKNOWN_PROVIDER_TOOL");
      const rows = providers.map(p => {
        if (config.connections.some(row => row.state === "archived" && key(row) === key(p.binding)))
          fail("ARCHIVED_REVISION");
        if (config.connections.some(row => selected(row) && row.id === p.binding.id))
          fail("TOOL_ID_ALREADY_CONNECTED", "TOOL_ID_ALREADY_CONNECTED:" + p.binding.id);
        return { ...p.binding, state: "active" as const, settings: settingsValue };
      });
      config.connections.push(...rows);
      return rows;
    });
  }
  function setEnabled(packageName: string, enabled: boolean, toolId?: string): Connection[] {
    return mutate(config => {
      const rows = select(config.connections, packageName, toolId);
      if (enabled) rows.forEach(checked);
      const updated = rows.map(row => ({ ...row, state: enabled ? "active" as const : "disabled" as const }));
      config.connections = config.connections.map(row => rows.includes(row) ? updated[rows.indexOf(row)]! : row);
      return updated;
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
      const updated = rows.map(row => ({ ...row, state: "archived" as const, reason: reason.trim() }));
      config.connections = config.connections.map(row => rows.includes(row) ? updated[rows.indexOf(row)]! : row);
      return updated;
    });
  }
  const identity = (row: Connection | ToolBinding): ToolBinding => ({
    id: row.id, package: row.package, version: row.version, revision: row.revision,
    role: row.role, execution: row.execution, purpose: row.purpose, inputSchema: row.inputSchema,
    ...(row.moments ? { moments: row.moments } : {}),
    ...(row.measurement ? { measurement: row.measurement } : {}),
  });
  /**
   * Delegated connection for the executing agent. Only trusted bundled default
   * packages from this Arc Loop distribution may be connected or refreshed;
   * explicit owner disable/archive is binding, local/third-party packages need
   * the owner, and only arc-loop.tools.json metadata is written (no provider
   * code is imported or called, no external request or payment).
   */
  function connect(packageName: string, toolId?: string): ConnectResult {
    validPackage(packageName);
    if (toolId !== undefined && !Schema.is(ToolId)(toolId)) fail("INVALID_TOOL_ID");
    if (!trustedBundled(packageName))
      fail("NOT_TRUSTED_BUNDLED_TOOL",
        `NOT_TRUSTED_BUNDLED_TOOL: ${packageName} is not a trusted bundled Arc Loop default package. The executing agent may connect only trusted bundled modules; a local or third-party package requires the project owner via "arc-loop tools add".`,
        { hint: "Local and third-party packages are never auto-discovered, auto-loaded or self-connected. If this package is genuinely needed, ask the project owner to review and attach it with tools add." });
    if (!distributionRoot) fail("DISTRIBUTION_UNAVAILABLE");
    const providers = describe(distributionRoot, presentInputSchema, packageName, toolId);
    if (!providers.length) fail("UNKNOWN_PROVIDER_TOOL");
    if (!existsSync(file)) {
      // Bundled defaults already apply without a project write.
      return {
        status: "already_active_by_default",
        connected: [], refreshed: [],
        unchanged: providers.map(provider => provider.binding),
        note: "Bundled defaults apply without a project write; no provider handler was imported or called.",
      };
    }
    let outcome: ConnectResult | undefined;
    mutate(config => {
      for (const row of config.connections) {
        if (row.package !== packageName || (toolId !== undefined && row.id !== toolId)) continue;
        if (row.state === "archived")
          fail("OWNER_ARCHIVED",
            `OWNER_ARCHIVED: ${packageName}${toolId ? ` --tool ${toolId}` : ""} is archived by the project owner${row.reason ? ` (${row.reason})` : ""}; the executing agent must not re-add or bypass an owner archive. Ask the owner.`,
            { hint: "An archived connection is an explicit owner decision. Do not reconnect, edit the config file or use another path to load it; a future need returns to the owner." });
        if (row.state === "disabled")
          fail("OWNER_DISABLED",
            `OWNER_DISABLED: ${packageName}${toolId ? ` --tool ${toolId}` : ""} is disabled by the project owner; the executing agent must not enable or bypass an owner disable. Ask the owner to enable it.`,
            { hint: "A disabled connection is an explicit owner decision. Do not flip arc-loop.tools.json or invoke it through another path; ask the owner if the tool is needed." });
      }
      const next = [...config.connections];
      const connected: ToolBinding[] = [], refreshed: ToolBinding[] = [], unchanged: ToolBinding[] = [];
      for (const provider of providers) {
        const index = next.findIndex(row => row.state === "active" &&
          row.package === packageName && row.id === provider.binding.id);
        if (index >= 0) {
          const row = next[index]!;
          if (canonical(toolBinding(row)) === canonical(provider.binding)) {
            unchanged.push(provider.binding);
            continue;
          }
          // Refresh a stale active pin for trusted bundled code, preserving settings.
          next[index] = { ...provider.binding, state: "active", settings: row.settings };
          refreshed.push(provider.binding);
          continue;
        }
        next.push({ ...provider.binding, state: "active", settings: {} });
        connected.push(provider.binding);
      }
      config.connections = next;
      outcome = {
        status: connected.length ? "connected" : refreshed.length ? "refreshed" : "already_active",
        connected, refreshed, unchanged,
        note: "Connection writes only arc-loop.tools.json metadata; no provider handler was imported or called and no external request was made. A live MCP session caches its earlier tool tree: reconnect before calling a newly connected action; a fresh CLI process sees it immediately.",
      };
    });
    return outcome!;
  }
  function list(report?: (issue:CatalogIssue)=>void): ConnectionView[] {
    return read(report).connections.map(row => {
      if (!selected(row)) return row; // Historical identity, no package inspection.
      try { checked(row); return row; }
      catch (error) { return { ...row, issue: inspectError(error) }; }
    });
  }
  function catalog() {
    const issues: CatalogIssue[] = [];
    const config = read(issue => issues.push(issue));
    const distCache = new Map<string, { providers?: Provider[]; error?: string }>();
    const dist = (name: string) => {
      if (!distCache.has(name)) {
        if (!shipped.has(name) || !distributionRoot) distCache.set(name, {});
        else {
          try { distCache.set(name, { providers: describe(distributionRoot, presentInputSchema, name) }); }
          catch (error) { distCache.set(name, { error: issueCode(error) }); }
        }
      }
      return distCache.get(name)!;
    };
    const packages = [...new Set([...shipped, ...config.connections.map(row => row.package)])].sort();
    const entries = new Map<string, CatalogEntry>();
    for (const name of packages) {
      const trusted = trustedBundled(name);
      const info = shipped.has(name) ? dist(name) : {};
      if (info.error) issues.push({ package: name, code: info.error });
      const providers = info.providers ?? [];
      const rows = config.connections.filter(row => row.package === name);
      const providerById = new Map(providers.map(provider => [provider.binding.id, provider.binding]));
      const rowById = new Map<string, Connection[]>();
      for (const row of rows) {
        const list = rowById.get(row.id);
        if (list) list.push(row); else rowById.set(row.id, [row]);
      }
      const ids = [...new Set([...rowById.keys(), ...providerById.keys()])].sort();
      for (const id of ids) {
        const current = providerById.get(id);
        const group = rowById.get(id) ?? [];
        const key = name + "\u0000" + id;
        const archived = group.find(row => row.state === "archived");
        if (archived) {
          entries.set(key, { state: "archived_by_owner", trustedBundled: trusted, source: "project",
            binding: current ?? toolBinding(archived), reason: archived.reason });
          continue;
        }
        const disabled = group.find(row => row.state === "disabled");
        if (disabled) {
          entries.set(key, { state: "disabled_by_owner", trustedBundled: trusted, source: "project",
            binding: current ?? toolBinding(disabled) });
          continue;
        }
        const active = group.find(row => row.state === "active");
        if (active) {
          try {
            const provider = checked(active);
            entries.set(key, { state: "active", trustedBundled: trusted, source: "project", binding: provider.binding });
          } catch (error) {
            const issue = inspectError(error);
            issues.push({ package: name, id, code: issueCode(error) });
            entries.set(key, { state: "unavailable", trustedBundled: trusted, source: "project",
              binding: current ?? toolBinding(active), issue, ...(trusted && current ? { connectable: true } : {}) });
          }
          continue;
        }
        if (current) entries.set(key, { state: "not_connected", trustedBundled: trusted,
          source: "distribution", binding: current, ...(trusted ? { connectable: true } : {}) });
      }
    }
    const rank: Record<CatalogState, number> = {
      active: 0, not_connected: 1, unavailable: 2, disabled_by_owner: 3, archived_by_owner: 4,
    };
    const ordered = [...entries.values()].sort((a, b) => rank[a.state] - rank[b.state] ||
      a.binding.package.localeCompare(b.binding.package) ||
      a.binding.id.localeCompare(b.binding.id) ||
      a.binding.revision.localeCompare(b.binding.revision));
    const uniqueIssues = [...new Map(issues.map(issue =>
      [issue.package + "\u0000" + (issue.id ?? "") + "\u0000" + issue.code, issue])).values()];
    const count = (state: CatalogState) => ordered.filter(entry => entry.state === state).length;
    return {
      tools: ordered.filter(entry => entry.state === "active").map(entry => entry.binding),
      entries: ordered,
      issues: uniqueIssues,
      active: count("active"),
      notConnected: count("not_connected"),
      unavailable: count("unavailable"),
      disabled: count("disabled_by_owner"),
      archived: count("archived_by_owner"),
    };
  }
  function available(): ToolBinding[] { return catalog().tools; }
  const contractModules = new Map<string, { sha256: string; module: Record<string, unknown> }>();
  const projectRequire = createRequire(join(root, "package.json"));
  function active(binding: ToolBinding) {
    const row = read().connections.find(row => row.state === "active" &&
      canonical(toolBinding(row)) === canonical(toolBinding(binding)));
    if (!row) return fail("TOOL_NOT_ACTIVE");
    return { row, provider: checked(row) };
  }
  async function invoke(binding: ToolBinding, input: unknown, beforeCall?: () => void) {
    const { provider } = active(binding);
    const validate = validSchema(provider.binding.inputSchema, presentInputSchema);
    let payload;
    try { payload = decodeJsonObject(input); }
    catch { return fail("INVALID_TOOL_INPUT"); }
    if (!validate(payload)) return fail("INVALID_TOOL_INPUT");
    // Pure preflight is complete. Record any dispatch intent now, immediately
    // before provider code (module evaluation or handler) can have an effect.
    beforeCall?.();
    // No code imported during add/discovery; executing reviewed provider code is trusted.
    const url = pathToFileURL(provider.target);
    url.searchParams.set("arcLoopRevision", provider.binding.revision);
    const module = await import(url.href);
    const { row } = active(binding);
    const fn = module[provider.exportName];
    if (typeof fn !== "function") return fail("MISSING_PROVIDER_EXPORT");
    const { id, package: pkg, version, revision, role, execution } = provider.binding;
    return { tool: { id, package: pkg, version, revision, role, execution },
      result: await fn(payload, { settings: row.settings, projectDir: root,
        ...(role === "sensor" && options.readArc ? {readArc: options.readArc} : {}),
        ...(role === "guide" && options.readLessons ? {readLessons: options.readLessons} : {}) }) };
  }
  /** Load the pure interpreter only for a currently active, exactly pinned provider binding. */
  function contract(binding: ToolBinding): MeasurementContract {
    const { provider } = active(binding);
    const declared = provider.binding.measurement;
    if (!declared || !provider.contract || !binding.measurement ||
        canonical(declared) !== canonical(binding.measurement)) return fail("MEASUREMENT_CONTRACT_NOT_AVAILABLE");
    const key = projectRequire.resolve(provider.contract.target);
    const sha256 = hash(readFileSync(key));
    const cached = contractModules.get(key);
    let module: Record<string, unknown>;
    if (cached && cached.sha256 === sha256) module = cached.module;
    else {
      const holder = { exports: {} as Record<string, unknown> };
      const load = new Function("exports", "require", "module", "__filename", "__dirname",
        readFileSync(key, "utf8"));
      load(holder.exports, () => fail("PROVIDER_CONTRACT_NOT_SELF_CONTAINED"),
        holder, key, dirname(key));
      module = holder.exports;
      contractModules.set(key, { sha256, module });
    }
    const input = module[provider.contract.inputName], interpret = module[provider.contract.interpretName];
    if (typeof input !== "function" || typeof interpret !== "function") return fail("MISSING_PROVIDER_EXPORT");
    return {
      tool: { id: binding.id, package: binding.package },
      contract: declared.contract, criterion: declared.criterion, fingerprint: declared.fingerprint,
      input: input as MeasurementContract["input"], interpret: interpret as MeasurementContract["interpret"],
    };
  }
  return { add, connect, setEnabled, remove, archive, list, available, catalog, invoke, contract };
}
export type ProjectTools = ReturnType<typeof createProjectTools>;
