# Developing Arc Loop

This is the source map for developing Arc Loop. For using the installed product in a consuming project, open the [agent skill](src/skills/arc-loop/SKILL.md).

- **What we are building:** [project ISA](VISION.md), especially [language](VISION.md#language), [constraints](VISION.md#constraints) and [criteria](VISION.md#criteria). On context recovery, use [Miessler’s ISAFormat v2.30.0](https://github.com/danielmiessler/LifeOS/blob/b0f3e2457e94c15e747c1f5bc0167ee46e916c66/LifeOS/install/LIFEOS/DOCUMENTATION/ISA/ISAFormat.md), not a local template. A particular arc has its own intent, criteria and decision.
- **Before choosing an approach:** read active [project memory](.arc-loop/memory/) with `arc-loop memory list`; cite applicable lesson IDs in the turn. [Research](docs/research/) holds sources and alternatives, not operative rules or a duplicate memory.
- **Work and evidence:** [project-owned arcs](.arc-loop/arcs/) and project memory belong in `.arc-loop/`. Use the installed interface; respect pauses on real work. Product tests use disposable projects.
- **Where to develop:** [domain and record contracts](src/modules/), [composition](src/composition/), [distributed skill](src/skills/arc-loop/SKILL.md). For new project-specific guides, sensors and gates start with the [composition boundary](VISION.md#constraints) and [reference comparison](docs/research/project-tool-composition.md). Version 0.8 has no pluggable-tool registry.
