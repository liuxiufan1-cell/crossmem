[← CrossMem](../../../README.md) · [Installation](../../../README.md#start) · [简体中文](../zh/obsidian.md) / English / [日本語](../ja/obsidian.md)

# Obsidian

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#en)**　·　Screenshots from v0.4.0　·　Optional integrations　·　[Documentation](https://help.obsidian.md/vault) · [Download](https://obsidian.md/download)

| What you need | Where it runs | Jump to |
| --- | --- | --- |
| Local notes folder | Local, optional | [Verify](#verify) · [Technical reference](#technical) |

Point Obsidian and CrossMem at the same local Markdown folder. Obsidian can stay closed and needs no extra plugin.

## Step by step

Run `npm run ui` in the installation folder containing `package.json`. Keep the terminal open. For a first install, follow the installation link above to build and initialize CrossMem.

**Settings → Advanced → Vault & Layout**

<details>
<summary>Show the navigation screenshot</summary>

![Advanced](../images/advanced-en.png)

</details>

1. Open an existing vault or create an empty one in Obsidian. Locate its root folder, which contains your notes and folders.
2. Back up the config and notes. Set `vaultDir` to the vault root and keep `stateDir` unchanged. Editing a path does not move files, tasks or indexes.
3. Check the relative folders for both zones and click **Save Config**. Reconnect the client, verify the path and ask the assistant to run `rebuild_index`.

![Vault & Layout](../images/vault-en.png)

<a id="verify"></a>

## Verify and troubleshoot

Find a known note with `list_notes`, check its relative path and open it with `read_note`. If the list is empty, check the root and filter. To roll back, restore the previous path and rebuild the index.

<a id="technical"></a>

## Technical reference

The default installer creates `00_AI_Knowledge` for knowledge cards and `01_My_Space` for reading and writing. Existing layouts may differ. Keep runtime state separate from published or synced notes.

---

[← CrossMem](../../../README.md) · [Installation](../../../README.md#start) · [简体中文](../zh/obsidian.md) / English / [日本語](../ja/obsidian.md)
