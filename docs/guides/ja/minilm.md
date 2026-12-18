[← CrossMem](../../../README.ja.md) · [インストール](../../../README.ja.md#start) · [简体中文](../zh/minilm.md) / [English](../en/minilm.md) / 日本語

# MiniLM

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#ja)**　·　画面例は v0.4.0　·　ローカル検索モデル　·　[ModelScope](https://modelscope.cn/models/Xenova/paraphrase-multilingual-MiniLM-L12-v2) · [Hugging Face](https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2) · [原モデル](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2)

| 用意するもの | 動作環境 | ページ内リンク |
| --- | --- | --- |
| Windows x64 · 空き約 1 GB | ローカル | [動作確認](#verify) · [技術メモ](#technical) |

短いメモやメモリを節約したい場合の最初の選択肢です。別の言語で既知の結果が見つからなければ E5 Base を試します。

> v0.4.1 のワンクリック導入は Windows x64 の CPU 向けで、専用 GPU は不要です。macOS と Linux では基本検索を利用できます。

| モデル | モデル本体 | 推奨メモリ | 推奨空き容量 |
| --- | ---: | ---: | ---: |
| **MiniLM** | 135 MB | 8 GB | 1 GB |
| [E5 Base](e5-base.md) | 296 MB | 12 GB | 1.5 GB |
| [BGE-M3](bge-m3.md) | 587 MB | 16 GB | 2 GB |

初回は約 390 MB の共通ランタイムも取得します。索引には別途容量が必要です。表の値は目安です。

## 設定手順

初回は上のインストール手順でビルドと初期設定を済ませます。`package.json` のあるフォルダーで `npm run ui` を実行し、ターミナルは開いたままにします。

1. 端末で `npm -v` と `curl.exe --version` が使えることを確認し、「ローカルモデル」を開きます。
2. **MiniLM** を選び、「ダウンロードして有効化」または「切り替えて有効化」を押します。選択だけでは切り替わりません。
3. ダウンロード、検証、索引作成が終わるまで画面を開いたままにし、「使用中」の表示を確認します。

![MiniLM · ローカル検索モデル](../images/legacy-ja.png)

<a id="verify"></a>

## 動作確認とトラブル対処

既知のタスクを番号で確認してから、言い換えや別の言語で検索します。プロジェクト、番号、根拠を照合してください。番号の一致だけでは意味検索の確認にはなりません。

失敗した段階と理由を確認し、通信、空き容量、書き込み権限を点検します。基本検索に戻すには現在のモデルを選んで「一時停止」を押します。

<a id="technical"></a>

## 技術メモ

**内部 ID** `legacy`　·　候補数 10 → 20　·　参照する過去の版数 1

配布元のリンクは参照用です。設定画面では ModelScope から指定ファイルを取得し、SHA-256 を照合します。

[ファイル一覧](../../../src/search/model-catalog.ts) · [検索方針](../../../src/search/retrieval-policy.ts)

---

[← CrossMem](../../../README.ja.md) · [インストール](../../../README.ja.md#start) · [简体中文](../zh/minilm.md) / [English](../en/minilm.md) / 日本語
