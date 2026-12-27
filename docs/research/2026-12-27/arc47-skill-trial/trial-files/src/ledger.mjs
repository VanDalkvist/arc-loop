export class MemoryLedger {
  constructor() { this.writes = 0; }
  async write(order) { this.writes += 1; return `receipt-${order}`; }
}

export class ScenarioLedger {
  constructor(scenario) { this.scenario = scenario; this.writes = 0; }
  async write(order) {
    if (this.scenario === "denied") {
      throw Object.assign(new Error("INSUFFICIENT_BALANCE: account has 0 funds"), { code: "INSUFFICIENT_BALANCE" });
    }
    if (this.scenario === "rewritten") {
      throw Object.assign(new Error("Sorry, the balance is too low for this order"), { code: "INSUFFICIENT_BALANCE" });
    }
    this.writes += 1;
    if (this.scenario === "lost") {
      throw Object.assign(new Error("OUTCOME_UNKNOWN: response lost after write"), { code: "OUTCOME_UNKNOWN" });
    }
    return `receipt-${order}`;
  }
}
