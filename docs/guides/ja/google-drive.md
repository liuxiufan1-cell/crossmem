[← CrossMem](../../../README.ja.md) · [インストール](../../../README.ja.md#start) · [简体中文](../zh/google-drive.md) / [English](../en/google-drive.md) / 日本語

# Google Drive

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#ja)**　·　画面例は v0.4.0　·　外部連携（任意）　·　[公式ドキュメント](https://developers.google.com/workspace/drive/api/guides/about-sdk) · [管理画面](https://console.cloud.google.com/) · [OAuth](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)

| 用意するもの | 動作環境 | ページ内リンク |
| --- | --- | --- |
| 認可済みの Drive API | オンライン、任意 | [動作確認](#verify) · [技術メモ](#technical) |

指定したファイルを Google Drive に保管します。普段の書類と分けるため専用フォルダーを用意します。

> 保管は必要時に行います。接続先は一度に 1 つです。切り替えても既存ファイルは移動しません。アップロード前にファイルと宛先を確認します。

## 設定手順

初回は上のインストール手順でビルドと初期設定を済ませます。`package.json` のあるフォルダーで `npm run ui` を実行し、ターミナルは開いたままにします。

**設定画面 → 詳細設定 → コールドアーカイブ**

<details>
<summary>設定画面での場所を確認</summary>

![詳細設定](../images/advanced-ja.png)

</details>

1. Google Cloud プロジェクトで Drive API を有効にします。認可済み OAuth アプリで対象ファイルに必要な権限を付与します。設定画面には取得済みの認可情報が必要です。
2. **Google Drive** を選び、フォルダー URL の `/folders/` 直後の Folder ID を指定します。省略する場合は固有の Folder Name を入力します。テストで同名のフォルダーを検索し、なければ作成します。

OAuth JSON には `accessToken`、または `clientId`、`clientSecret`、`refreshToken` の 3 項目を指定します。アプリ登録情報だけではユーザー認可が不足します。

![Google Drive · コールドアーカイブ](../images/google-drive-ja.png)

## 保存とテスト

> 認証情報はローカル設定画面だけに入力し、会話や画像には含めません。Windows では現在のユーザーの DPAPI、macOS と Linux では権限 `0600` の平文ファイルを使います。

1. 宛先を確認して「設定を保存」を押します。専用欄に認証情報を入力し「暗号化保存」を押します。両者は別の操作で、認証情報の保存時に設定が再読み込みされます。
2. 宛先を再確認し「接続テスト」を押します。成功後に AI クライアントを再接続します。停止するには接続先を無効にして保存します。転送済みのデータは残ります。

<a id="verify"></a>

## 動作確認とトラブル対処

Folder ID 指定時はテストがその ID を返すだけの場合があります。`archive_list` で一覧取得を確認します。表示されない場合はアカウント、認可範囲、ID を確認します。

<a id="technical"></a>

## 技術メモ

一覧取得だけでは書き込みを確認できません。書き込みも試す場合は、個人情報を含まない小さなファイルで `archive_file` を実行し、`archive_list` で確認します。`archive_download` で別の場所に取得して SHA-256 を照合します。

[Google Drive · 技術資料](../../../src/storage/cloud-drive/google-drive.ts)

---

[← CrossMem](../../../README.ja.md) · [インストール](../../../README.ja.md#start) · [简体中文](../zh/google-drive.md) / [English](../en/google-drive.md) / 日本語
