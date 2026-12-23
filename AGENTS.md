# Working on Arc Loop

Read [VISION.md](VISION.md) and the relevant [Loop Record](docs/loops/README.md). The [first plan](docs/loops/loop-000001/plan.json) is not evidence that the experiment ran. Preserve original predictions, failed trials, source revisions and uncertainty. Keep private evidence out of this public repository.

Run artifacts are mandatory, not prose. Use the v1 CLI and closed JSON Schemas in schemas/v1. The caller registers plan.json and freezes assignment.json before execution. The producer supplies observations.json only; never author or edit result.json. Verify persisted bytes before reporting status. Missing evidence is not a pass. Use the same IDs and input for a write retry; allocate a fresh run ID for a new evaluation. No Markdown result, invented filenames or alternate verdict vocabulary.

Start with the user's outcome. Separate observations, assessment, authority to act and acceptance. A useful diagnosis requires neither a repair nor a pass verdict. Never silently weaken the target project's checks. Preserve evidence identity on retries; a new evaluation is a new observation.

Use the project's native tools. No required model, host, Superpowers or Compound Engineering installation. Where authorized, a bounded implementation plan or knowledge capture can use [ce-plan](https://github.com/EveryInc/compound-engineering-plugin/tree/6b0f65da2ca0b3ac99fc6667757710e6cc80c7ac/skills/ce-plan) or [ce-compound](https://github.com/EveryInc/compound-engineering-plugin/tree/6b0f65da2ca0b3ac99fc6667757710e6cc80c7ac/skills/ce-compound). Give the executor scope, constraints and expected evidence; retain the result in its original location. Do not duplicate the Loop Record, assume delegation rights or adopt another tool's lifecycle as the domain model.

Use Effect for executable domain logic when an actual decision warrants code. Keep I/O at the boundary. Do not port the archived runtime, catalog, fixed journey count or skill inventory by default. Keep guides usable without a particular coding agent. Check the affected behavior and report what was not exercised.
