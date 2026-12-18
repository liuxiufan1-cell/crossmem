[← CrossMem](../../../README.md) · [Installation](../../../README.md#start) · [简体中文](../zh/mcp.md) / English / [日本語](../ja/mcp.md)

# MCP-compatible clients and Hermes Agent

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#en)**　·　Screenshots from v0.4.0　·　AI clients　·　[Documentation](https://modelcontextprotocol.io/docs/learn/architecture) · [stdio](https://modelcontextprotocol.io/specification/latest/basic/transports) · [Hermes Agent](https://hermesagent.com/docs/user-guide/features/mcp)

| What you need | Where it runs | Jump to |
| --- | --- | --- |
| Local stdio support | Local | [Verify](#verify) · [Technical reference](#technical) |

Hermes Agent has a built-in setup option. For other clients, check that the client can start a local MCP server over stdio and skip to the manual setup below.

## Connect Hermes Agent

Run `npm run ui` in the installation folder containing `package.json`. Keep the terminal open. For a first install, follow the installation link above to build and initialize CrossMem.

First select the intended Hermes profile, configure its model provider and confirm that chat works.

1. Choose step 03 in Quick setup or open the clients page from the sidebar.
2. Back up any manual configuration. Select only **Hermes**, click **Apply to Selected Clients** and note any backup paths reported.
3. Restart Hermes and check the MCP tools in a new session using that same profile.

![Hermes · Settings](../images/hermes-en.png)

<details>
<summary>Where is step 03?</summary>

![Settings](../images/quick-en.png)

</details>

## Manual setup for other MCP clients

Reuse the existing CrossMem config. For generic clients without an existing config, copy the linked config template to a private location and set absolute `vaultDir` and `stateDir` paths.

[config.example.json](../../../config.example.json) · [mcpServers](../../../plugin/.mcp.example.json)

Merge this entry if the client uses `mcpServers`. Replace both absolute paths and keep existing servers. For other formats, map the command, arguments and environment variable using the client’s documentation.

```json
{
  "mcpServers": {
    "crossmem": {
      "command": "node",
      "args": [
        "/absolute/path/crossmem/dist/src/mcp/server.js"
      ],
      "env": {
        "CROSSMEM_CONFIG": "/absolute/path/state/config.json"
      }
    }
  }
}
```

> This example requires a local process. URL-only clients cannot use it directly. Automatic session hooks depend on the client.

<a id="verify"></a>

## Verify and troubleshoot

Send this in a new session. Look for a completed `task_list` call. An empty list is fine. This checks MCP connectivity. Automatic hooks require a separate session test.

> Call only CrossMem’s `task_list` with `limit=1`. Report success or failure without starting any task.

Hermes uses the active profile’s `config.yaml`. If only the terminal works, check the desktop profile and whether it can locate Node.

<a id="technical"></a>

## Technical reference

These commands assume default paths. The first previews changes, the second writes them. For custom paths use Settings with the correct config loaded.

```sh
npm run setup -- --clients hermes --dry-run
npm run setup -- --clients hermes
npm run doctor
```

Doctor checks local files. To roll back, close the client and restore the matching pre-change configuration backup.

---

[← CrossMem](../../../README.md) · [Installation](../../../README.md#start) · [简体中文](../zh/mcp.md) / English / [日本語](../ja/mcp.md)
