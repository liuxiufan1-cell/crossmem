[← CrossMem](../../../README.ja.md) · [インストール](../../../README.ja.md#start) · [简体中文](../zh/codex.md) / [English](../en/codex.md) / 日本語

# Codex

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#ja)**　·　画面例は v0.4.0　·　AI クライアント　·　[公式ドキュメント](https://developers.openai.com/codex/mcp/) · [OpenAI](https://openai.com/codex/)

| 用意するもの | 動作環境 | ページ内リンク |
| --- | --- | --- |
| Codex のワークスペース | ローカル | [動作確認](#verify) · [技術メモ](#technical) |

Codex からプロジェクトの進捗を参照できます。接続する Codex を一度起動しておきます。

## クライアントの接続

初回は上のインストール手順でビルドと初期設定を済ませます。`package.json` のあるフォルダーで `npm run ui` を実行し、ターミナルは開いたままにします。

1. クイック設定の 03、またはサイドバーからクライアント画面を開きます。
2. 手動設定があれば先にバックアップします。**Codex** だけを選び、「選択したクライアントに適用」を押します。表示されたバックアップ先を控えます。
3. Codex を完全に終了して再起動します。対象のワークスペースで新規セッションを開き、プラグインとフックの確認画面を読みます。

![Codex · 設定画面](../images/codex-ja.png)

<details>
<summary>手順 03 の場所を確認する</summary>

![設定画面](../images/quick-ja.png)

</details>

<a id="verify"></a>

## 動作確認とトラブル対処

新規セッションで次のように依頼し、`task_list` の呼び出し成功を確認します。空の一覧でも接続成功です。自動フックの動作は別途確認してください。

> CrossMem の `task_list` だけを `limit=1` で呼び出し、成功したかだけを教えてください。タスクは実行しないでください。

Codex を複数使う場合は、設定フォルダー、マーケットプレイス、有効なプラグインが同じ環境のものか確認します。

<a id="technical"></a>

## 技術メモ

次の例は既定パス用です。1 行目は変更の確認、2 行目は書き込みです。独自のパスを使う場合は、該当設定を読み込んだ設定画面から操作してください。

```sh
npm run setup -- --clients codex --dry-run
npm run setup -- --clients codex
npm run doctor
```

診断ではローカルファイルを確認します。元に戻すにはクライアントを終了し、変更前の該当設定をバックアップから復元します。

---

[← CrossMem](../../../README.ja.md) · [インストール](../../../README.ja.md#start) · [简体中文](../zh/codex.md) / [English](../en/codex.md) / 日本語
