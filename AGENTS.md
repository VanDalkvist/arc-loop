# Working on Arc Loop

- Start from [the vision](VISION.md), the [author skill](src/skills/arc-loop/SKILL.md) and the [actual record schema](src/modules/records/records.schema.json). The installed CLI owns its own command reference. Keep reusable research in [docs/research/](docs/research/); don't maintain a second manual.
- Product modules and their tests live in `src/modules/`; `src/composition/arc-loop.ts` wires them. Keep executable sensors with their owning modules and raw evidence with the project that generated it.
- Arc Loop can develop itself under the same rules as another project. Its working materials are in `.arc-loop/`. Respect the owner's scope, including a pause on self-application. Package/discovery tests must never use those records as fixtures; use temporary directories.
- Keep one current contract. Don't add compatibility paths, a second command parser, a private skill installer or a separate scheduler.
