# Check a real Codex host

[host-test.mjs](host-test.mjs) drives an installed Codex app-server over
stdio. Codex launches [Exit Evidence](mcp-server.mjs) as its own MCP child.
The test makes **seven direct calls across four tools** in one ephemeral
thread. It checks transport, returned values and receipt IDs. No model turn
runs, so the test cannot establish how a model chooses or interprets tools.

## Reproduce the check

Use Node 24 with the [locked dependencies](package-lock.json) installed and
a trusted native Codex CLI that supports the experimental app-server methods
below. Run this optional check separately from the normal test suite.

In PowerShell, from the repository root, set the executable path for this
session and run the script.

```powershell
$env:CODEX_BIN = (Get-Command codex.exe -CommandType Application | Select-Object -First 1).Source
node host-test.mjs
```

For another shell, set `CODEX_BIN` to the absolute path of the native
executable. A shell alias, desktop shortcut or npm shell wrapper may not
work. Only Windows with the versions below has been checked.

## Observed Windows run

All seven calls passed with Codex CLI **0.180.0-alpha.5.1**, Node
**v24.24.0** and MCP server **exit-evidence 1.0.0**. Check the reported
`hostVersion`, `nodeVersion`, `serverVersion` and ordered `called` list on each run.

| # | Tool | Expected result |
| --- | --- | --- |
| 1 | `exit_find_rule` | “The sale fee is missing. Can I assume zero?” matches `fees`. |
| 2 | `exit_verify_rule` | The receipt matches call 1 and the [index](evidence/index.json). The text matches the [fee card](corpus/fees.md). |
| 3 | `exit_audit_batch` | The [CSV](samples/lots.csv) yields three counted lots, five excluded and −150 cents. Rows 3 and 4 return `0` and `null`. |
| 4 | `exit_compare_policy` | With `{}`, a 1,500 ms delay yields +750 cents under v1 and `null` under v2. Both decisions match the [snapshot](policy/snapshot.json). |
| 5 | `exit_find_rule` | A Traditional Chinese question about the same delay under v2 returns `withinWindow: false`. |
| 6 | `exit_compare_policy` | The [custom JSON batch](samples/policy-batch.json) changes rows 1 and 3. Subtotals are 750 cents under v1 and 0 under v2. |
| 7 | `exit_audit_batch` | An explicit v2 audit of that JSON batch also returns 0 cents. |

Calls 5–7 must carry the v2 receipt ID from call 4. The timing result
checks only when the fallback request was sent. In the custom batch,
the request at 1,000 ms qualifies under v2 and its fill breaks even.
See [MCP usage](MCP.md) for inputs, timing limits and pagination.

The script checks each text payload against its structured content and prints
a short summary only after unsubscribing, host exit and cleanup. Additional
tools in the server inventory do not affect these assertions.

## Scope and cleanup

1. Start `codex app-server --stdio` with a new empty `CODEX_HOME`, a
   temporary workspace, an allowlisted environment and a single local MCP
   registration passed as a process option. No credentials, user profile or
   persistent desktop settings are supplied. Apps, plugins, hooks, API-key
   model discovery and analytics are disabled for this run.
2. Send `initialize`, opt into the experimental API and confirm the reported
   home. Send `initialized`, then `thread/start` with `ephemeral: true` and
   a read-only sandbox.
3. Call `mcpServerStatus/list` for the named server, then use
   `mcpServer/tool/call` for each synthetic fixture. The host receives no
   `turn/start` request. A request for approval or authentication from the
   host fails the check.
4. Send `thread/unsubscribe`, close stdin and wait for the host to exit.
   A 45-second watchdog bounds the session. The script removes only its
   newly created temporary directory. Console output excludes local paths,
   raw host logs and thread identifiers.

This test requires permission for Codex to spawn the Node MCP child.
A restricted Windows runner returned access denied (OS error 5) before
that child started. The successful run permitted the child process.
If the runner lacks this permission or the CLI lacks these
experimental methods, report the host check as unverified. The independent
[stdio test](mcp-test.mjs) still exercises the server directly with Node.
