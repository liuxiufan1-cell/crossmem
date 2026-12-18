[← CrossMem](../../../README.md) · [Installation](../../../README.md#start) · [简体中文](../zh/webdav.md) / English / [日本語](../ja/webdav.md)

# WebDAV

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#en)**　·　Screenshots from v0.4.0　·　Optional integrations　·　[RFC 4918](https://www.rfc-editor.org/rfc/rfc4918)

| What you need | Where it runs | Jump to |
| --- | --- | --- |
| WebDAV URL and folder access | Online, optional | [Verify](#verify) · [Technical reference](#technical) |

Archive selected files to a NAS or storage service with WebDAV. Obtain its WebDAV endpoint first.

> Archiving is on demand. Select one backend at a time. Switching does not migrate previous files. Confirm the file and destination before any upload.

## Step by step

Run `npm run ui` in the installation folder containing `package.json`. Keep the terminal open. For a first install, follow the installation link above to build and initialize CrossMem.

**Settings → Advanced → Cold Archive**

<details>
<summary>Show the navigation screenshot</summary>

![Advanced](../images/advanced-en.png)

</details>

1. Select **WebDAV**. Enter the HTTPS WebDAV root from the provider in Base URL. A browser sharing link will not work.
2. Set Remote Dir to a single folder such as `CrossMem`. Fill in Username and prepare the provider’s app password. The test can create the folder.

![WebDAV · Cold Archive](../images/webdav-en.png)

## Save and test

> Enter credentials only in local Settings. Keep them out of chat and screenshots. Windows uses the current user’s DPAPI. macOS and Linux use plaintext files with mode `0600`.

1. Verify the destination and click **Save Config** first. Enter the credential in its dedicated field and click **Encrypt & Save**. These are separate operations. Saving a credential reloads the form.
2. Check the destination again and click **Test Connection**. Reconnect the AI client after success. To disable, turn the provider off and save. Existing remote data stays in place.

<a id="verify"></a>

## Verify and troubleshoot

The test attempts `MKCOL` and accepts HTTP 405, which can occur for an existing folder. Check `PROPFIND` with `archive_list`. For HTTP 409, check the parent folder.

<a id="technical"></a>

## Technical reference

Listing files checks read access only. For an intentional write test, archive a small non-sensitive file with `archive_file`, confirm it with `archive_list`, then use `archive_download` to a new location and compare SHA-256.

[WebDAV · Reference](../../../src/storage/cloud-drive/webdav.ts)

---

[← CrossMem](../../../README.md) · [Installation](../../../README.md#start) · [简体中文](../zh/webdav.md) / English / [日本語](../ja/webdav.md)
