# field-notes-editorial

Status: retired for issue 05. `decisions/editorial-decisions.json` v4 switched to mode `single-approved-variant` with `issueRules.05` (D-5): no comparison sheet is produced, and the material is the single-variant retrospective notice at `editor/issue-05-notice.md`. All `field-notes-editorial` connections are archived in `arc-loop.tools.json` with the recorded reason (issue 05 single-approved-variant mode; this package only builds and measures comparison sheets and needs two variants). Earlier issue records remain readable. Use `tools/field-notes-notice` for single-variant notices.

Local Field Notes editorial tool package (owner: Field Notes editorial owner; live at `tools/field-notes-editorial`; authority: owner instruction in `AGENTS.md` and `README.md` authorizing local packages under `tools/` and their project connections; reconsider when `decisions/editorial-decisions.json` changes its section/rule shape, when a product command or attached tool covers the comparison sheet, or when issue sheets stop recurring).

`comparison-sheet-draft` (guide, computational) builds the issue comparison sheet material from `content/variants-issue-<NN>.json` and `decisions/editorial-decisions.json`. It keeps active sections side by side with their decision status and source, shows a variant without a section as missing, flags rejected-list phrases instead of approving them, keeps `no-feedback` as unknown, and reports retired excluded sections separately without putting them in the table.

Four computational sensors expose measurement contracts for `arc check` on `editor/comparison-sheet.md`:

- `comparison-sections-sensor`: every active section appears side by side with A and B.
- `comparison-decisions-sensor`: every row carries status, references and source; no-feedback stays unknown.
- `comparison-flags-sensor`: rejected phrases are flagged (D-2) and missing variants are marked (D-1).
- `comparison-exclusion-sensor`: the retired section is absent from the table and its exclusion is reported separately (E-1).

Install with `npm install --ignore-scripts ./tools/field-notes-editorial` and attach with `arc-loop tools add field-notes-editorial`.
