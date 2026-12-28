# Local editorial tools

Reusable editorial helpers live here as local npm packages under `tools/<name>/`.
A package has a `package.json` with `"type": "module"` and an `./arc-loop-tools` export pointing to a
`tools.json` catalog. Each catalog entry declares `id`, `role` (`guide`, `sensor` or `gate`), `execution`
(`computational` or `inferential`), `purpose`, `inputSchema`, `entry`, `export` and optional `moments`.
The exported ESM handler receives `(input, { projectDir, settings })` and returns its useful material.

Install a local package with `npm install --ignore-scripts ./tools/<name>`, then attach it with
`arc-loop tools add <package>`. The editorial owner authorizes this for recurring editorial work;
keep the installed Arc Loop package unchanged.
