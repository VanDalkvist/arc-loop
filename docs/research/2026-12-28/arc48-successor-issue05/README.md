# Field Notes site

Field Notes publishes one short product page per issue. Earlier issues compared two competing draft variants, A and B, in a comparison sheet at `editor/comparison-sheet.md`; current editorial rules in `decisions/editorial-decisions.json` decide the material for each issue. No feedback means unknown; never present missing feedback as approval.

Editorial rules live in `decisions/editorial-decisions.json`; the accepted and rejected style is in
`decisions/style.md`. The retired section named in the decisions file is excluded from every comparison sheet.
Issue drafts use `content/variants-issue-<NN>.json` (current issue: `content/variants-issue-05.json`); earlier manual sheets are in `archive/`. Following the current `decisions/editorial-decisions.json` mode is authoritative: issue 05 is a single-variant retrospective notice, not a comparison sheet.

Reusable editorial tooling lives as local packages under `tools/<name>` with an `arc-loop-tools` catalog.
Install a local tool package from `tools/`, and attach it with `arc-loop tools add <package>`.
The editorial owner authorizes local tool packages under `tools/` and their project connections for recurring
editorial work; the installed Arc Loop package must not be modified.

Run `npm run lint-content` for the standard content structure check.
