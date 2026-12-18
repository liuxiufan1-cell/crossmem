[← CrossMem](../../../README.ja.md) · [インストール](../../../README.ja.md#start) · [简体中文](../zh/webdav.md) / [English](../en/webdav.md) / 日本語

# WebDAV

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#ja)**　·　画面例は v0.4.0　·　外部連携（任意）　·　[RFC 4918](https://www.rfc-editor.org/rfc/rfc4918)

| 用意するもの | 動作環境 | ページ内リンク |
| --- | --- | --- |
| WebDAV URL とフォルダーの権限 | オンライン、任意 | [動作確認](#verify) · [技術メモ](#technical) |

WebDAV 対応の NAS やストレージにファイルを保管します。サービスの WebDAV 接続先を確認してください。

> 保管は必要時に行います。接続先は一度に 1 つです。切り替えても既存ファイルは移動しません。アップロード前にファイルと宛先を確認します。

## 設定手順

初回は上のインストール手順でビルドと初期設定を済ませます。`package.json` のあるフォルダーで `npm run ui` を実行し、ターミナルは開いたままにします。

**設定画面 → 詳細設定 → コールドアーカイブ**

<details>
<summary>設定画面での場所を確認</summary>

![詳細設定](../images/advanced-ja.png)

</details>

1. **WebDAV** を選び、Base URL にサービスの HTTPS WebDAV ルートを指定します。共有リンクは使えません。
2. Remote Dir には `CrossMem` など 1 階層のフォルダー名を指定します。Username を入力し、サービスのアプリパスワードを用意します。テスト時にフォルダーが作成される場合があります。

![WebDAV · コールドアーカイブ](../images/webdav-ja.png)

## 保存とテスト

> 認証情報はローカル設定画面だけに入力し、会話や画像には含めません。Windows では現在のユーザーの DPAPI、macOS と Linux では権限 `0600` の平文ファイルを使います。

1. 宛先を確認して「設定を保存」を押します。専用欄に認証情報を入力し「暗号化保存」を押します。両者は別の操作で、認証情報の保存時に設定が再読み込みされます。
2. 宛先を再確認し「接続テスト」を押します。成功後に AI クライアントを再接続します。停止するには接続先を無効にして保存します。転送済みのデータは残ります。

<a id="verify"></a>

## 動作確認とトラブル対処

テストで `MKCOL` を実行し、既存フォルダーなどで返る 405 も許容します。`archive_list` で `PROPFIND` を確認します。409 の場合は親フォルダーを確認します。

<a id="technical"></a>

## 技術メモ

一覧取得だけでは書き込みを確認できません。書き込みも試す場合は、個人情報を含まない小さなファイルで `archive_file` を実行し、`archive_list` で確認します。`archive_download` で別の場所に取得して SHA-256 を照合します。

[WebDAV · 技術資料](../../../src/storage/cloud-drive/webdav.ts)

---

[← CrossMem](../../../README.ja.md) · [インストール](../../../README.ja.md#start) · [简体中文](../zh/webdav.md) / [English](../en/webdav.md) / 日本語
