# Candidate lessons for a decision moment

Optional project guide. An owner attaches it with `arc-loop tools add @arc-loop/experience-guide`; it is not in the default tool set and does not run a model, write files or change history.

`arc-loop tools call experience-guide --payload '{"moment":"assessment","situation":"Only a send acknowledgement is available"}' --json` (MCP: `tools_call_experience-guide`) returns the complete compact candidate list from the project's own memory: heading, `appliesWhen`, `moments`, a `momentMatch` marker, literal word overlap with `situation`, the core's `omissions` counts, and questions for judging applicability. It reads the core-owned lesson index through the read-only `readLessons` port; an explicit moment includes lessons marked for that moment plus older lessons without moments, while lessons marked only for other moments are counted in `omissions.moment`.

The guide is a candidate selector, not a semantic verdict. It does not decide transfer, cannot certify ISC-5, and does not apply or edit a lesson. Open a chosen candidate with `arc-loop memory show <lesson>` for the original statement, source and reconsideration condition; in a plan cite the ID in `lessonRefs`. Rejecting a lesson is valid when its `appliesWhen` or `reconsiderWhen` condition does not hold — name that condition rather than repeating an earlier choice because the symptom looks similar.

Disabling the tool (`arc-loop tools disable @arc-loop/experience-guide`) removes its action from discovery and calls. Plans that cite lessons and the lessons themselves stay readable through `arc show`, `memory list` and `memory show`; re-enabling does not duplicate the connection or lessons. Other projects keep their own memory and receive no lessons automatically.
