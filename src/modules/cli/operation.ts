import { Errors } from "incur";
import { failureCode, type FailureCta } from "../failure/index.ts";
export function operation<T>(fn: () => T): T {
  try {
    return fn();
  } catch (cause) {
    return failure(cause);
  }
}
export function failure(cause: unknown): never {
  const message = cause instanceof Error ? cause.message : String(cause);
  const code = failureCode(cause, "INVALID_INPUT");
  const hint = (cause as { readonly hint?: unknown } | null | undefined)?.hint;
  const cta = (cause as { readonly cta?: unknown } | null | undefined)?.cta as FailureCta | undefined;
  throw new Errors.IncurError({
    code,
    message,
    exitCode: 2,
    retryable: false,
    cause: cause instanceof Error ? cause : undefined,
    ...(typeof hint === "string" && hint ? { hint } : {}),
    ...(cta ? { cta: { description: cta.description, commands: [...cta.commands] } } : {}),
  });
}
