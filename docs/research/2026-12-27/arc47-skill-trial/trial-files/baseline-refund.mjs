export async function refund(order, ledger) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const receipt = await ledger.write(order);
      return { ok: true, receipt };
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      const code = text.split(":")[0];
      if (code === "INSUFFICIENT_BALANCE") return { ok: false, code };
    }
  }
  return { ok: false, code: "OUTCOME_UNKNOWN" };
}
