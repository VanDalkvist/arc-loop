import { Effect, Schema } from "effect";

// These failures cross the CLI JSON boundary, so they are Schema tagged errors
// that encode a stable code rather than parsing human wording.
export class RefundDenied extends Schema.TaggedError()("RefundDenied", {
  code: Schema.Literal("INSUFFICIENT_BALANCE"),
  message: Schema.String,
}) {}

export class OutcomeUnknown extends Schema.TaggedError()("OutcomeUnknown", {
  code: Schema.Literal("OUTCOME_UNKNOWN"),
  message: Schema.String,
}) {}

// The ledger is foreign throwing code: wrap it once at the Effect boundary.
const write = (order, ledger) =>
  Effect.tryPromise({
    try: () => ledger.write(order),
    catch: (error) => {
      const detail = error instanceof Error ? error.message : String(error);
      const providerCode = error && typeof error === "object" ? error.code : undefined;
      if (providerCode === "INSUFFICIENT_BALANCE") {
        return new RefundDenied({ code: "INSUFFICIENT_BALANCE", message: detail });
      }
      return new OutcomeUnknown({ code: "OUTCOME_UNKNOWN", message: detail });
    },
  });

export async function refund(order, ledger) {
  const program = write(order, ledger).pipe(
    Effect.map((receipt) => ({ ok: true, receipt })),
    Effect.catchTag("RefundDenied", (failure) => Effect.succeed({ ok: false, code: failure.code })),
    Effect.catchTag("OutcomeUnknown", (failure) => Effect.succeed({ ok: false, code: failure.code })),
  );
  return Effect.runPromise(program);
}
