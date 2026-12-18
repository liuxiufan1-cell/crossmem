[← CrossMem](../../../README.md) · [Installation](../../../README.md#start) · [简体中文](../zh/claude.md) / English / [日本語](../ja/claude.md)

# Claude Code

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#en)**　·　Screenshots from v0.4.0　·　AI clients　·　[Documentation](https://code.claude.com/docs/en/desktop) · [Download](https://claude.com/download) · [MCP](https://code.claude.com/docs/en/mcp)

| What you need | Where it runs | Jump to |
| --- | --- | --- |
| A working Code session | Local | [Verify](#verify) · [Technical reference](#technical) |

For Claude Code, including the Code tab in the desktop app. First confirm that you can start a Code session in a local project.

## Connect your client

Run `npm run ui` in the installation folder containing `package.json`. Keep the terminal open. For a first install, follow the installation link above to build and initialize CrossMem.

1. Choose step 03 in Quick setup or open the clients page from the sidebar.
2. Back up any manual configuration. Select only **Claude Code**, click **Apply to Selected Clients** and note any backup paths reported.
3. Restart Claude, open the project in Code and review plugin and hook permissions. Check the Code session separately from regular chat connectors.

![Claude Code · Settings](../images/claude-en.png)

<details>
<summary>Where is step 03?</summary>

![Settings](../images/quick-en.png)

</details>

<a id="verify"></a>

## Verify and troubleshoot

Send this in a new session. Look for a completed `task_list` call. An empty list is fine. This checks MCP connectivity. Automatic hooks require a separate session test.

> Call only CrossMem’s `task_list` with `limit=1`. Report success or failure without starting any task.

If the Code tab still asks you to install Claude Code, finish the official setup first. Then check local plugin registration and permissions.

<a id="technical"></a>

## Technical reference

These commands assume default paths. The first previews changes, the second writes them. For custom paths use Settings with the correct config loaded.

```sh
npm run setup -- --clients claude --dry-run
npm run setup -- --clients claude
npm run doctor
```

Doctor checks local files. To roll back, close the client and restore the matching pre-change configuration backup.

---

[← CrossMem](../../../README.md) · [Installation](../../../README.md#start) · [简体中文](../zh/claude.md) / English / [日本語](../ja/claude.md)
