[← CrossMem](../../../README.md) · [Installation](../../../README.md#start) · [简体中文](../zh/antigravity.md) / English / [日本語](../ja/antigravity.md)

# Antigravity

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#en)**　·　Screenshots from v0.4.0　·　AI clients　·　[Documentation](https://antigravity.google/docs/mcp) · [Download](https://antigravity.google/download)

| What you need | Where it runs | Jump to |
| --- | --- | --- |
| Antigravity installed | Local | [Verify](#verify) · [Technical reference](#technical) |

Recall task cards in an Antigravity project. Install and start Antigravity once before connecting it.

## Connect your client

Run `npm run ui` in the installation folder containing `package.json`. Keep the terminal open. For a first install, follow the installation link above to build and initialize CrossMem.

1. Choose step 03 in Quick setup or open the clients page from the sidebar.
2. Back up any manual configuration. Select only **Antigravity**, click **Apply to Selected Clients** and note any backup paths reported.
3. Restart Antigravity, reopen the project and check that the CrossMem plugin is enabled. Use the browser UI if the sidebar entry is unavailable.

![Antigravity · Settings](../images/antigravity-en.png)

<details>
<summary>Where is step 03?</summary>

![Settings](../images/quick-en.png)

</details>

<a id="verify"></a>

## Verify and troubleshoot

Send this in a new session. Look for a completed `task_list` call. An empty list is fine. This checks MCP connectivity. Automatic hooks require a separate session test.

> Call only CrossMem’s `task_list` with `limit=1`. Report success or failure without starting any task.

If tools are missing, check the plugin status and `~/.gemini/config/plugins/crossmem/` for the active user.

<a id="technical"></a>

## Technical reference

These commands assume default paths. The first previews changes, the second writes them. For custom paths use Settings with the correct config loaded.

```sh
npm run setup -- --clients antigravity --dry-run
npm run setup -- --clients antigravity
npm run doctor
```

Doctor checks local files. To roll back, close the client and restore the matching pre-change configuration backup.

---

[← CrossMem](../../../README.md) · [Installation](../../../README.md#start) · [简体中文](../zh/antigravity.md) / English / [日本語](../ja/antigravity.md)
