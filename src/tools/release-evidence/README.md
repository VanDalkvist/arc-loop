# Release evidence

Three independently selectable tools, active by default in projects without their own `arc-loop.tools.json` and declaring relevant decision moments, for a public HTTPS GitHub repository that releases a **root npm package from Git** with tags named `v<version>`. No daemon, publish command, model, credentials or Arc Loop runtime dependency. Git is the sensor’s executable dependency; this package declares its SemVer dependency. An owner can disable or archive individual connections; a merely not connected trusted bundled tool is discoverable in `prepare --moment` with a `tools connect` action for the executing agent.

| Tool | When to use it | Result |
| --- | --- | --- |
| `semver-change-guide` | Before choosing a version, describe the completed change set and its impact on users. | A possible bump, explicit no-release, or the remaining question. The caller interprets the change. |
| `git-release-observation` | When someone needs fresh remote facts for one intended release. | Time-bounded observation, source, tag, actually fetched branch commit, tagged package version and ancestry; reports `observed`, `missing`, `mismatch` or `unavailable`. |
| `git-release-claim` | Immediately before stating that a particular Git source release was published. | On an **independent fresh read**, `eligible` or `hold` only for that statement, with the receipt. |

Settings come from the owner: `remote` (public `https://github.com/<owner>/<repo>.git`; if omitted, use the project's local `origin` **only to find the URL**; a GitHub SSH-style origin is also read anonymously over HTTPS), `branch` (default `main`), optional `packageName`, and optional guide convention `initialDevelopment: "minor-for-features-and-breaking"`. The last convention is project policy, not SemVer §4.

```sh
# When your distribution supplies this provider, no manual attachment is needed.
# The operator discovers active actions by purpose; the owner configures availability separately.
arc-loop tools call --help
arc-loop tools call semver-change-guide --payload '{"previousVersion":"0.8.2","stage":"complete","impact":"new-capability"}' --json
arc-loop tools call git-release-observation --payload '{"version":"0.9.0","expectedCommit":"9c86e66bc2ea0e24176d5a9d9fe2326d0f17eb75"}' --json
arc-loop tools call git-release-claim --payload '{"version":"0.9.0","expectedCommit":"9c86e66bc2ea0e24176d5a9d9fe2326d0f17eb75"}' --json
```

A project can disable one action with `arc-loop tools disable @arc-loop/release-evidence --tool git-release-observation` or remove the provider with `arc-loop tools remove @arc-loop/release-evidence`. To select an explicit remote or a 0.x convention instead, remove then add with `--settings` in the same project. These choices do not affect its neighbors. The gate independently reads Git when called; disable it as well to remove both remote checks.

Record the expected full commit independently before checking: do not copy it out of the tag being verified. The receipt identifies the initial advertisement, actually fetched branch and tag, and final tag-only read with UTC intervals (snapshot). The ancestry proof is against that fetched branch commit; a later main fast-forward does not invalidate the observation and no lock of the remote is claimed. An absent, rebound or deleted tag, wrong tagged manifest, tag outside the fetched branch or inaccessible proof do not permit the claim. An eligible statement is bounded by the recorded observation and final tag read; do not describe the branch as still pointing at that commit. A supported Git-source claim says nothing about npm registry publication, a GitHub Release record, real installation, deployment, application behavior or completion of a product arc. Neither discovery nor connection runs any check.

[SemVer specification](https://semver.org/spec/v2.0.0.html) · [npm Git dependencies](https://docs.npmjs.com/cli/v11/commands/npm-install/) · [remote refs](https://git-scm.com/docs/git-ls-remote) · [Git ancestry](https://git-scm.com/docs/git-merge-base).

Git implements [atomic fetch](https://git-scm.com/docs/git-fetch) for local ref updates only; [reference advertisement](https://git-scm.com/docs/gitprotocol-v2#_ls_refs) is a read, not a server transaction. The manifests are located in the fetched trees and their blobs requested together, using native [partial clone](https://git-scm.com/docs/partial-clone) and full object IDs. An incomplete read remains unavailable.
