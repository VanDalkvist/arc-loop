import { Errors } from "incur";
export function operation<T>(fn: () => T): T {
  try {
    return fn();
  } catch (cause) {
    return failure(cause);
  }
}
export function failure(cause: unknown): never {
  const message = cause instanceof Error ? cause.message : String(cause);
  const code =
    (cause as NodeJS.ErrnoException)?.code ?? /^[A-Z_]+(?=:|$)/.exec(message)?.[0] ?? "INVALID_INPUT";
  throw new Errors.IncurError({
    code,
    message,
    exitCode: 2,
    retryable: false,
    cause: cause instanceof Error ? cause : undefined,
  });
}
