[← CrossMem](../../../README.ja.md) · [インストール](../../../README.ja.md#start) · [简体中文](../zh/supabase.md) / [English](../en/supabase.md) / 日本語

# Supabase

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#ja)**　·　画面例は v0.4.0　·　外部連携（任意）　·　[公式ドキュメント](https://supabase.com/docs/guides/database/overview) · [管理画面](https://supabase.com/dashboard) · [技術資料](https://supabase.com/docs/guides/database/functions)

| 用意するもの | 動作環境 | ページ内リンク |
| --- | --- | --- |
| 対応ゲートウェイ | オンライン、任意 | [動作確認](#verify) · [技術メモ](#technical) |

必要に応じてナレッジカードを検索し、1 件ずつ同期します。最初はローカルのみでも使えます。

> **対応するゲートウェイが必要です。** Supabase のプロジェクト作成後、管理者が互換の `pks_gateway` を用意します。v0.4.1 に初期化 SQL は付属しません。未導入なら無効のままでローカルのノートとタスクを使えます。

## 設定手順

初回は上のインストール手順でビルドと初期設定を済ませます。`package.json` のあるフォルダーで `npm run ui` を実行し、ターミナルは開いたままにします。

**設定画面 → 詳細設定 → クラウド DB**

<details>
<summary>設定画面での場所を確認</summary>

![詳細設定](../images/advanced-ja.png)

</details>

1. 管理者にゲートウェイの稼働を確認し、プロジェクト URL、公開可能キー、専用の実行トークンを用意します。データベースのパスワードや管理者キーは入力しません。
2. **Supabase** を選択し、Project URL と Publishable Key を入力します。トークン名は既定のままにします。RPC パスは自動で付くため、プロジェクトのルート URL を指定します。

![Supabase · クラウド DB](../images/cloud-ja.png)

## 保存とテスト

> 認証情報はローカル設定画面だけに入力し、会話や画像には含めません。Windows では現在のユーザーの DPAPI、macOS と Linux では権限 `0600` の平文ファイルを使います。

1. 宛先を確認して「設定を保存」を押します。専用欄に認証情報を入力し「暗号化保存」を押します。両者は別の操作で、認証情報の保存時に設定が再読み込みされます。
2. 宛先を再確認し「接続テスト」を押します。成功後に AI クライアントを再接続します。停止するには接続先を無効にして保存します。転送済みのデータは残ります。

<a id="verify"></a>

## 動作確認とトラブル対処

テストは `pks_stats` を呼び出します。関数が見つからない場合は URL、デプロイ、RPC 引数を確認します。成功は統計を取得できることだけを示します。

<a id="technical"></a>

## 技術メモ

クライアントは `/rest/v1/rpc/pks_gateway` に `p_token`、`p_method`、`p_args` を送ります。ゲートウェイは `pks_stats`、`pks_search`、`pks_sync_write`、`pks_sync_note` を処理します。

実際に送信する場合は UUID 付きの機密情報を含まないテストカードを使います。保管庫からの相対パスで `cloud_sync_note` を呼び出し、結果とローカルの `sync_revision` を照合します。本文が送信され、ローカルのメタデータが更新されます。

[Supabase RPC](../../../src/storage/cloud.ts)

---

[← CrossMem](../../../README.ja.md) · [インストール](../../../README.ja.md#start) · [简体中文](../zh/supabase.md) / [English](../en/supabase.md) / 日本語
