[← CrossMem](../../../README.ja.md) · [インストール](../../../README.ja.md#start) · [简体中文](../zh/mcp.md) / [English](../en/mcp.md) / 日本語

# MCP 対応クライアントと Hermes Agent

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#ja)**　·　画面例は v0.4.0　·　AI クライアント　·　[公式ドキュメント](https://modelcontextprotocol.io/docs/learn/architecture) · [stdio](https://modelcontextprotocol.io/specification/latest/basic/transports) · [Hermes Agent](https://hermesagent.com/docs/user-guide/features/mcp)

| 用意するもの | 動作環境 | ページ内リンク |
| --- | --- | --- |
| ローカル stdio 対応クライアント | ローカル | [動作確認](#verify) · [技術メモ](#technical) |

Hermes Agent は設定画面から接続できます。ほかのクライアントはローカルの stdio に対応していることを確認し、下の手動設定へ進んでください。

## Hermes Agent の接続

初回は上のインストール手順でビルドと初期設定を済ませます。`package.json` のあるフォルダーで `npm run ui` を実行し、ターミナルは開いたままにします。

Hermes で対象プロフィールとモデル接続先を設定し、会話できることを確認します。

1. クイック設定の 03、またはサイドバーからクライアント画面を開きます。
2. 手動設定があれば先にバックアップします。**Hermes** だけを選び、「選択したクライアントに適用」を押します。表示されたバックアップ先を控えます。
3. Hermes を再起動し、同じプロフィールの新規セッションで MCP ツール一覧を確認します。

![Hermes · 設定画面](../images/hermes-ja.png)

<details>
<summary>手順 03 の場所を確認する</summary>

![設定画面](../images/quick-ja.png)

</details>

## ほかの MCP クライアントの手動設定

既存の設定ファイルを共用します。汎用クライアントだけを使い設定がない場合は、下の設定例を非公開の場所にコピーし、`vaultDir` と `stateDir` を絶対パスで指定します。

[config.example.json](../../../config.example.json) · [mcpServers](../../../plugin/.mcp.example.json)

既存のサーバーを残し、`mcpServers` に対応する場合は次の設定を追加します。絶対パス 2 か所は実際の値に置き換え、ほかの形式では同じ項目をクライアントの書式に合わせます。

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

> URL のみのクライアントにはこの設定は使えません。セッションの自動フックはクライアントの対応状況によります。

<a id="verify"></a>

## 動作確認とトラブル対処

新規セッションで次のように依頼し、`task_list` の呼び出し成功を確認します。空の一覧でも接続成功です。自動フックの動作は別途確認してください。

> CrossMem の `task_list` だけを `limit=1` で呼び出し、成功したかだけを教えてください。タスクは実行しないでください。

Hermes は利用中のプロフィールの `config.yaml` を使います。端末だけで動く場合は、デスクトップ側のプロフィールと Node のパスを確認します。

<a id="technical"></a>

## 技術メモ

次の例は既定パス用です。1 行目は変更の確認、2 行目は書き込みです。独自のパスを使う場合は、該当設定を読み込んだ設定画面から操作してください。

```sh
npm run setup -- --clients hermes --dry-run
npm run setup -- --clients hermes
npm run doctor
```

診断ではローカルファイルを確認します。元に戻すにはクライアントを終了し、変更前の該当設定をバックアップから復元します。

---

[← CrossMem](../../../README.ja.md) · [インストール](../../../README.ja.md#start) · [简体中文](../zh/mcp.md) / [English](../en/mcp.md) / 日本語
