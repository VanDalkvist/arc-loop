import { Errors } from "incur";
import { failureCode } from "../failure/index.ts";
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
  throw new Errors.IncurError({
    code,
    message,
    exitCode: 2,
    retryable: false,
    cause: cause instanceof Error ? cause : undefined,
  });
}
