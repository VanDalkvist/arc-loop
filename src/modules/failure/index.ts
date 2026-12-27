import { Data } from "effect";

/**
 * Stable domain refusal crossing CLI and MCP boundaries. `code` is read as a
 * field, never recovered from the human-readable message; `cause` preserves
 * the original failure chain.
 */
export class DomainFailure extends Data.TaggedError("DomainFailure")<{
  readonly code: string;
  readonly message: string;
  readonly cause?: unknown;
}> {}

const prefix = /^[A-Z_]+(?=:|$)/;

export function refusal(
  message: string,
  options?: { readonly code?: string; readonly cause?: unknown },
): DomainFailure {
  const code = options?.code ?? prefix.exec(message)?.[0] ?? "INVALID_INPUT";
  return new DomainFailure({
    code,
    message,
    ...(options?.cause !== undefined ? { cause: options.cause } : {}),
  });
}

export function fail(
  message: string,
  options?: { readonly code?: string; readonly cause?: unknown },
): never {
  throw refusal(message, options);
}

/** Read the stable code of a domain failure or a native Errno error. */
export function failureCode(error: unknown, fallback: string): string {
  const code = (error as { readonly code?: unknown } | null | undefined)?.code;
  return typeof code === "string" && code ? code : fallback;
}
