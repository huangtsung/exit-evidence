# Check a real Codex host

[host-test.mjs](host-test.mjs) drives an installed Codex app-server over
stdio. Codex launches [Exit Evidence](mcp-server.mjs) as its own MCP child.
The test asks Codex to discover and invoke four tools. It never starts a
model turn. It tests tool transport and returned values. It cannot establish
how a model would choose a tool or interpret its answer.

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

## Observed run

Windows, Codex CLI **0.180.0-alpha.5.1**, Node **v24.24.0**, MCP server
**exit-evidence 1.0.0**. The CLI reported a connected server and completed
all four direct calls in one ephemeral thread.

| Call | Check |
| --- | --- |
| `exit_find_rule` | “The sale fee is missing. Can I assume zero?” matched `fees`. |
| `exit_verify_rule` | Receipt `qr_21ae243624c246649a0c90c6` matched the [index](evidence/index.json) and [source card](corpus/fees.md). |
| `exit_audit_batch` | The [eight synthetic rows](samples/lots.csv) produced three counted lots and −150 cents. Rows 3 and 4 returned `0` and `null`. |
| `exit_compare_policy` | At 1,500 ms, v1 returned +750 cents and v2 returned `null`. Both results carried their [expected pins and receipt IDs](policy/snapshot.json). |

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
that child started. The reported pass used an approved run that permitted
the child. If the runner lacks this permission or the CLI lacks these
experimental methods, report the host check as unverified. The independent
[stdio test](mcp-test.mjs) still exercises the server directly with Node.
