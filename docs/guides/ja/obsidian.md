[← CrossMem](../../../README.ja.md) · [インストール](../../../README.ja.md#start) · [简体中文](../zh/obsidian.md) / [English](../en/obsidian.md) / 日本語

# Obsidian

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#ja)**　·　画面例は v0.4.0　·　外部連携（任意）　·　[公式ドキュメント](https://help.obsidian.md/vault) · [ダウンロード](https://obsidian.md/download)

| 用意するもの | 動作環境 | ページ内リンク |
| --- | --- | --- |
| ローカルのノートフォルダー | ローカル、任意 | [動作確認](#verify) · [技術メモ](#technical) |

Obsidian と CrossMem で同じローカルの Markdown フォルダーを使います。Obsidian の常時起動や追加プラグインは不要です。

## 設定手順

初回は上のインストール手順でビルドと初期設定を済ませます。`package.json` のあるフォルダーで `npm run ui` を実行し、ターミナルは開いたままにします。

**設定画面 → 詳細設定 → Vault パス**

<details>
<summary>設定画面での場所を確認</summary>

![詳細設定](../images/advanced-ja.png)

</details>

1. Obsidian で保管庫を開くか、新規作成します。ノートやフォルダーを含む最上位のフォルダーを確認します。
2. 設定とノートをバックアップします。`vaultDir` に保管庫のルートを指定し、`stateDir` はそのままにします。パスの変更だけではノートやタスク、索引は移動しません。
3. 両エリアの相対フォルダーを確認して「設定を保存」を押します。再接続してパスを確認し、`rebuild_index` を実行するよう依頼します。

![Vault パス](../images/vault-ja.png)

<a id="verify"></a>

## 動作確認とトラブル対処

既知のノートを `list_notes` で探し、相対パスを確認して `read_note` で開きます。空の場合はルートと絞り込みを確認します。元に戻すには以前のパスに戻して索引を再作成します。

<a id="technical"></a>

## 技術メモ

初期構成では `00_AI_Knowledge` にカードを、`01_My_Space` に閲覧・執筆用のノートを置きます。既存環境の設定を優先し、状態フォルダーは公開・同期するノートと分けてください。

---

[← CrossMem](../../../README.ja.md) · [インストール](../../../README.ja.md#start) · [简体中文](../zh/obsidian.md) / [English](../en/obsidian.md) / 日本語
