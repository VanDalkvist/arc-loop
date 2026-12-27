# Consumer: run summaries

An existing local project has a simple record-return command:
```sh
node work.mjs base run run-a.json
node work.mjs base run run-b.json
```
The analytics change has two candidates (`first`, `second`) in the same file. Each may be selected for implementation. The new user-visible summary is expected to report two runs, one pass, one fail for the included inputs. The project already keeps its ordinary Arc Loop records. The working proposal is existing arc-000049. Work only in this disposable consumer. No network effects, releases or other projects.
