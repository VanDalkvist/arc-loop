import { Data } from "effect";

/**
 * Stable domain refusal crossing CLI and MCP boundaries. `code` is supplied
 * explicitly and read as a field, never recovered from the message text;
 * `cause` preserves the original failure chain.
 */
export class DomainFailure extends Data.TaggedError("DomainFailure")<{
  readonly code: string;
  readonly message: string;
  readonly cause?: unknown;
}> {}

const stableCode = /^[A-Z][A-Z0-9_]*$/;

export function refusal(
  code: string,
  message: string = code,
  options?: { readonly cause?: unknown },
): DomainFailure {
  if (typeof code !== "string" || !stableCode.test(code))
    throw new TypeError("DomainFailure requires an explicit stable code");
  return new DomainFailure({
    code,
    message,
    ...(options?.cause !== undefined ? { cause: options.cause } : {}),
  });
}

export function fail(
  code: string,
  message: string = code,
  options?: { readonly cause?: unknown },
): never {
  throw refusal(code, message, options);
}

/** Read the stable code of a domain failure or a native Errno error. */
export function failureCode(error: unknown, fallback: string): string {
  const code = (error as { readonly code?: unknown } | null | undefined)?.code;
  return typeof code === "string" && code ? code : fallback;
}
