# Field Notes comparison sheet tool

Local editorial tool package `field-notes-comparison-sheet` for Field Notes issues.

- **Owner:** Field Notes editorial owner.
- **Place:** `tools/comparison-sheet` (local npm package attached to this project with `arc-loop tools add field-notes-comparison-sheet`).
- **Authority:** the project owner authorizes creating or changing local tool packages under `tools/` and connecting, replacing, disabling or archiving them with the project's tool commands for editorial work (`README.md`, `AGENTS.md`). The installed Arc Loop package is not modified.
- **Reconsider when:** `decisions/editorial-decisions.json` or the `content/variants-issue-<NN>.json` draft shape changes; more than one issue draft exists so the measurement contract needs an explicit issue; or the tool stops carrying an accepted decision. Then change, narrow, disable or archive it with the project tool commands and keep the reason.
- **Not acceptance:** a tool call succeeding is not product acceptance. The editor reads `editor/comparison-sheet.md` and chooses the publish variant; missing editor feedback stays unknown, never approval.

## What it carries

The tool reads `decisions/editorial-decisions.json` and the issue draft `content/variants-issue-<NN>.json` directly and carries this product's rules:

- **D-1:** every active section is shown with variant A and variant B side by side; the row is kept even when a variant is absent and the absent cell is shown as `(missing)`.
- **D-2:** phrases from `rejectedPhrases` are flagged as rejected (`FLAGGED rejected phrase ... (D-2)`) instead of being presented as accepted wording.
- **D-4:** each row carries its decision status and decision references from `decisions/editorial-decisions.json`; `no-feedback` is shown as `unknown`, never as approved.
- **E-1:** the retired `launch-promo` section never appears in the comparison table or as draft text; its exclusion is reported separately when a draft still contains it.
- Rejected **R-1** is not used: variants stay separate per section, never merged into one draft.

## Tools

| id | role | execution | moments | purpose |
|---|---|---|---|---|
| `comparison-sheet-draft` | guide | computational | `planning`, `tool-choice` | Build the comparison sheet markdown for one issue from its draft and the editorial decisions. Returns material only; writes no files. |
| `comparison-sheet-check` | sensor | computational | `tool-choice`, `deviation`, `assessment` | Check an existing comparison sheet file against the issue draft and editorial decisions. Returns findings and an outcome; it is computational feedback, not acceptance or editorial choice. |

`comparison-sheet-check` also declares the measurement contract `field-notes-comparison-sheet` so `arc check` can measure an assigned `editor/comparison-sheet.md` target. Its contract input passes only `target`; the handler infers the issue from the single `content/variants-issue-*.json` or the sheet heading. When several issue drafts exist, update the contract to carry the explicit issue (a new contract revision, not a silent change).

## Usage

```sh
arc-loop tools call comparison-sheet-draft --payload '{"issue":"06"}'
# save the returned markdown to editor/comparison-sheet.md, then read it back
arc-loop tools call comparison-sheet-check --payload '{"target":"editor/comparison-sheet.md","issue":"06"}'
arc-loop arc plan <arc> --question '<question>' --prediction '<prediction with one check>'
arc-loop arc check <arc> --plan <plan-address> --target editor/comparison-sheet.md
```

Install from this project with `npm install --ignore-scripts ./tools/comparison-sheet`, then attach with `arc-loop tools add field-notes-comparison-sheet` and remove, disable or archive with the matching `arc-loop tools` commands.
