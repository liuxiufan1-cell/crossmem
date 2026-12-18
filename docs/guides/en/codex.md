[← CrossMem](../../../README.md) · [Installation](../../../README.md#start) · [简体中文](../zh/codex.md) / English / [日本語](../ja/codex.md)

# Codex

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#en)**　·　Screenshots from v0.4.0　·　AI clients　·　[Documentation](https://developers.openai.com/codex/mcp/) · [OpenAI](https://openai.com/codex/)

| What you need | Where it runs | Jump to |
| --- | --- | --- |
| A Codex workspace | Local | [Verify](#verify) · [Technical reference](#technical) |

Read CrossMem progress from your Codex project. Start the target Codex installation once before setup.

## Connect your client

Run `npm run ui` in the installation folder containing `package.json`. Keep the terminal open. For a first install, follow the installation link above to build and initialize CrossMem.

1. Choose step 03 in Quick setup or open the clients page from the sidebar.
2. Back up any manual configuration. Select only **Codex**, click **Apply to Selected Clients** and note any backup paths reported.
3. Fully restart Codex. Open the intended workspace and review plugin and hook prompts in a new session.

![Codex · Settings](../images/codex-en.png)

<details>
<summary>Where is step 03?</summary>

![Settings](../images/quick-en.png)

</details>

<a id="verify"></a>

## Verify and troubleshoot

Send this in a new session. Look for a completed `task_list` call. An empty list is fine. This checks MCP connectivity. Automatic hooks require a separate session test.

> Call only CrossMem’s `task_list` with `limit=1`. Report success or failure without starting any task.

With multiple Codex installations, check that the configuration directory, marketplace and enabled plugin belong to the same installation.

<a id="technical"></a>

## Technical reference

These commands assume default paths. The first previews changes, the second writes them. For custom paths use Settings with the correct config loaded.

```sh
npm run setup -- --clients codex --dry-run
npm run setup -- --clients codex
npm run doctor
```

Doctor checks local files. To roll back, close the client and restore the matching pre-change configuration backup.

---

[← CrossMem](../../../README.md) · [Installation](../../../README.md#start) · [简体中文](../zh/codex.md) / English / [日本語](../ja/codex.md)
