[← CrossMem](../../../README.md) · [Installation](../../../README.md#start) · [简体中文](../zh/supabase.md) / English / [日本語](../ja/supabase.md)

# Supabase

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#en)**　·　Screenshots from v0.4.0　·　Optional integrations　·　[Documentation](https://supabase.com/docs/guides/database/overview) · [Console](https://supabase.com/dashboard) · [Reference](https://supabase.com/docs/guides/database/functions)

| What you need | Where it runs | Jump to |
| --- | --- | --- |
| Compatible gateway | Online, optional | [Verify](#verify) · [Technical reference](#technical) |

Search and sync individual knowledge cards on demand. You can start in local mode.

> **An existing compatible gateway is required.** A project maintainer must deploy a compatible `pks_gateway` after creating the Supabase project. v0.4.1 ships without database bootstrap SQL. Leave this off if the gateway is unavailable. Notes and tasks still work locally.

## Step by step

Run `npm run ui` in the installation folder containing `package.json`. Keep the terminal open. For a first install, follow the installation link above to build and initialize CrossMem.

**Settings → Advanced → Cloud Database**

<details>
<summary>Show the navigation screenshot</summary>

![Advanced](../images/advanced-en.png)

</details>

1. Ask the project maintainer to confirm gateway deployment and provide the project URL, publishable key and a dedicated runtime token. Keep database passwords and admin keys out of these fields.
2. Choose **Supabase**. Enter the Project URL and Publishable Key. Keep the default token name. Enter the project root URL, as CrossMem appends the RPC path.

![Supabase · Cloud Database](../images/cloud-en.png)

## Save and test

> Enter credentials only in local Settings. Keep them out of chat and screenshots. Windows uses the current user’s DPAPI. macOS and Linux use plaintext files with mode `0600`.

1. Verify the destination and click **Save Config** first. Enter the credential in its dedicated field and click **Encrypt & Save**. These are separate operations. Saving a credential reloads the form.
2. Check the destination again and click **Test Connection**. Reconnect the AI client after success. To disable, turn the provider off and save. Existing remote data stays in place.

<a id="verify"></a>

## Verify and troubleshoot

The test calls `pks_stats`. For a missing function, check the project URL, deployment and RPC arguments. Success verifies access to statistics only.

<a id="technical"></a>

## Technical reference

The client sends `p_token`, `p_method` and `p_args` to `/rest/v1/rpc/pks_gateway`. The gateway handles `pks_stats`, `pks_search`, `pks_sync_write` and `pks_sync_note`.

If you intend to upload, choose a non-sensitive test card with a UUID. Call `cloud_sync_note` with its vault-relative path and compare the returned revision with local `sync_revision`. This sends the note and updates local metadata.

[Supabase RPC](../../../src/storage/cloud.ts)

---

[← CrossMem](../../../README.md) · [Installation](../../../README.md#start) · [简体中文](../zh/supabase.md) / English / [日本語](../ja/supabase.md)
