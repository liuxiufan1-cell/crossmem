[← CrossMem](../../../README.md) · [Installation](../../../README.md#start) · [简体中文](../zh/google-drive.md) / English / [日本語](../ja/google-drive.md)

# Google Drive

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#en)**　·　Screenshots from v0.4.0　·　Optional integrations　·　[Documentation](https://developers.google.com/workspace/drive/api/guides/about-sdk) · [Console](https://console.cloud.google.com/) · [OAuth](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)

| What you need | Where it runs | Jump to |
| --- | --- | --- |
| Authorized Drive API | Online, optional | [Verify](#verify) · [Technical reference](#technical) |

Archive selected files to a dedicated Google Drive folder to keep them separate from everyday documents.

> Archiving is on demand. Select one backend at a time. Switching does not migrate previous files. Confirm the file and destination before any upload.

## Step by step

Run `npm run ui` in the installation folder containing `package.json`. Keep the terminal open. For a first install, follow the installation link above to build and initialize CrossMem.

**Settings → Advanced → Cold Archive**

<details>
<summary>Show the navigation screenshot</summary>

![Advanced](../images/advanced-en.png)

</details>

1. Enable the Drive API in your Google Cloud project. Use an authorized OAuth app to grant the target account access to the intended files. Settings expects an existing OAuth grant.
2. Select **Google Drive**. Prefer the Folder ID after `/folders/` in the folder URL. If omitted, choose a unique Folder Name. The test looks for that name and may create a folder.

The OAuth JSON accepts `accessToken` or all three fields `clientId`, `clientSecret` and `refreshToken`. An app registration file alone lacks user authorization.

![Google Drive · Cold Archive](../images/google-drive-en.png)

## Save and test

> Enter credentials only in local Settings. Keep them out of chat and screenshots. Windows uses the current user’s DPAPI. macOS and Linux use plaintext files with mode `0600`.

1. Verify the destination and click **Save Config** first. Enter the credential in its dedicated field and click **Encrypt & Save**. These are separate operations. Saving a credential reloads the form.
2. Check the destination again and click **Test Connection**. Reconnect the AI client after success. To disable, turn the provider off and save. Existing remote data stays in place.

<a id="verify"></a>

## Verify and troubleshoot

With a Folder ID, the test can return the ID directly. Use `archive_list` to verify access. If files are missing, check the account, OAuth scope and folder ID.

<a id="technical"></a>

## Technical reference

Listing files checks read access only. For an intentional write test, archive a small non-sensitive file with `archive_file`, confirm it with `archive_list`, then use `archive_download` to a new location and compare SHA-256.

[Google Drive · Reference](../../../src/storage/cloud-drive/google-drive.ts)

---

[← CrossMem](../../../README.md) · [Installation](../../../README.md#start) · [简体中文](../zh/google-drive.md) / English / [日本語](../ja/google-drive.md)
