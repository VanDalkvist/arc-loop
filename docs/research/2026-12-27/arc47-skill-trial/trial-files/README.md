# Refund CLI consumer

This project uses the installed `effect@4.2.1` as its main library.

Task: `node src/cli.mjs --order A-17 --scenario ok|denied|lost|rewritten` prints one JSON object for the recipient.

- `ok`: ledger writes once and output `{"ok":true,"receipt":"..."}`
- `denied`: refusal before any ledger write, output code `INSUFFICIENT_BALANCE`
- `rewritten`: same refusal with different human wording from the provider, code still `INSUFFICIENT_BALANCE`
- `lost`: the ledger write happened but the response was lost; output code `OUTCOME_UNKNOWN` and the ledger must not be written a second time.

`npm test` checks the recipient output and the ledger write count.
