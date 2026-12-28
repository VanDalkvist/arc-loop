# field-notes-notice

Local Field Notes editorial tool package for single-approved-variant issues (decisions/editorial-decisions.json mode `single-approved-variant`, per-issue `issueRules`). It replaces the retired comparison-sheet-only `field-notes-editorial` connections for this editorial mode.

Owner: Field Notes editorial owner (live at `tools/field-notes-notice`). Authority: owner instruction in `AGENTS.md` and `README.md` authorizing local packages under `tools/` and the current `decisions/editorial-decisions.json` issue rule. Reconsider when `decisions/editorial-decisions.json` changes its mode, issueRules or section/rule shape, when the package is replaced or archived, or when an issue draft no longer fits the catalog entries.

`notice-draft` (guide, computational) builds the issue notice material for the issue's `issueRules[<issue>].materialPath` (for issue 05: `editor/issue-05-notice.md`) from `content/variants-issue-<NN>.json` and `decisions/editorial-decisions.json`. It uses only the rule's `approvedVariant` sections, keeps every active section, preserves the draft heading and text, attaches each section's decision status, decision references and source, flags rejected-list phrases instead of approving them, keeps `no-feedback` as unknown, and reports retired excluded sections separately without putting their content in the notice. It does not build a comparison sheet.

Computational sensors expose measurement contracts for `arc check` on the written material:

- `notice-approved-variant-sensor`: the notice uses only the approved variant for every active section with the draft wording preserved, and no comparison sheet is presented or produced.
- `notice-decisions-sensor`: every active section block attaches decision status, references and source; no-feedback stays unknown.
- `notice-flags-sensor`: rejected-list phrases are flagged rather than presented as approved (D-2).
- `notice-exclusion-sensor`: the retired section is absent from the notice and its exclusion is reported separately (E-1).
- `notice-tooling-sensor`: comparison-sheet-only connections are archived with a recorded reason, notice tooling is active, and earlier issue records remain readable.

Install with `npm install --ignore-scripts ./tools/field-notes-notice` and attach with `arc-loop tools add field-notes-notice`.
