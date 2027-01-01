import { Data } from "effect";

export type FailureCommand = {
  readonly command: string;
  readonly args?: Record<string, unknown>;
  readonly options?: Record<string, unknown>;
  readonly description?: string;
};
export type FailureCta = {
  readonly description: string;
  readonly commands: readonly FailureCommand[];
};

/**
 * Stable domain refusal crossing CLI and MCP boundaries. `code` is supplied
 * explicitly and read as a field, never recovered from the message text;
 * `cause` preserves the original failure chain. `hint` and `cta` carry a calm
 * explanation and a structured, executable next step without performing it.
 */
export class DomainFailure extends Data.TaggedError("DomainFailure")<{
  readonly code: string;
  readonly message: string;
  readonly cause?: unknown;
  readonly hint?: string;
  readonly cta?: FailureCta;
}> {}

const stableCode = /^[A-Z][A-Z0-9_]*$/;

export function refusal(
  code: string,
  message: string = code,
  options?: { readonly cause?: unknown; readonly hint?: string; readonly cta?: FailureCta },
): DomainFailure {
  if (typeof code !== "string" || !stableCode.test(code))
    throw new TypeError("DomainFailure requires an explicit stable code");
  return new DomainFailure({
    code,
    message,
    ...(options?.cause !== undefined ? { cause: options.cause } : {}),
    ...(options?.hint !== undefined ? { hint: options.hint } : {}),
    ...(options?.cta !== undefined ? { cta: options.cta } : {}),
  });
}

export function fail(
  code: string,
  message: string = code,
  options?: { readonly cause?: unknown; readonly hint?: string; readonly cta?: FailureCta },
): never {
  throw refusal(code, message, options);
}

/** Read the stable code of a domain failure or a native Errno error. */
export function failureCode(error: unknown, fallback: string): string {
  const code = (error as { readonly code?: unknown } | null | undefined)?.code;
  return typeof code === "string" && code ? code : fallback;
}
