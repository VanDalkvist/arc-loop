import { refund } from "./refund.mjs";
import { ScenarioLedger } from "./ledger.mjs";

const args = process.argv.slice(2);
const order = args.includes("--order") ? args[args.indexOf("--order") + 1] : "A-17";
const scenario = args.includes("--scenario") ? args[args.indexOf("--scenario") + 1] : "ok";
const ledger = new ScenarioLedger(scenario);
const output = await refund(order, ledger);
console.log(JSON.stringify(output));
