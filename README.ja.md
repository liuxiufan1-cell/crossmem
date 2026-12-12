<div align="center">
  <img src="assets/logo.svg" width="88" height="88" alt="CrossMem" />

# CrossMem

**AI クライアントを替えても、同じタスクを続けられます。**

  <p>Codex &nbsp; · &nbsp; Claude Code &nbsp; · &nbsp; Antigravity &nbsp; · &nbsp; Hermes</p>
  <p><a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <b>日本語</b> · <a href="docs/start/README.md">🌐 他の言語</a></p>

  <p><a href="#start"><strong>クイックスタート</strong></a> &nbsp; / &nbsp; <a href="https://github.com/liuxiufan1-cell/crossmem/releases/download/v0.4.0/CrossMem-v0.4.0.zip">ソースを入手</a> &nbsp; / &nbsp; <a href="docs/RELEASE-v0.4.0.md#ja">新機能</a> &nbsp; / &nbsp; <a href="#tools">MCP</a></p>

  <p><a href="https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0"><code>v0.4.0</code></a> &nbsp; <code>Node.js 24 LTS</code> &nbsp; <code>SQLite FTS5</code> &nbsp; <code>Obsidian</code> &nbsp; <a href="LICENSE"><code>MIT</code></a></p>
</div>

複数の AI クライアントで作業を引き継げます。ノート、タスク、検索索引をローカルに保存し、必要な場合だけクラウド同期やアーカイブを利用できます。

| 01 · 進捗を保存 | 02 · 根拠を検索 | 03 · 作業を再開 |
| :--- | :--- | :--- |
| プロジェクト、確認済みの結果、次の手順を1枚のカードにまとめます。 | ローカルのノート、過去の版、取り込んだ会話を検索します。 | 最新の版と残りの作業を確認してから再開します。 |

<p align="center"><img src="docs/images/overview-ja.png" width="100%" alt="サンプルデータの概要画面" /></p>

<details>
<summary>🌐 各言語のクイックスタート</summary>

[繁體中文](docs/start/zh-TW.md) · [한국어](docs/start/ko.md) · [Español](docs/start/es.md) · [Français](docs/start/fr.md) · [Deutsch](docs/start/de.md) · [Português (Brasil)](docs/start/pt-BR.md) · [Italiano](docs/start/it.md)

[Русский](docs/start/ru.md) · [العربية](docs/start/ar.md) · [हिन्दी](docs/start/hi.md) · [Bahasa Indonesia](docs/start/id.md) · [Tiếng Việt](docs/start/vi.md) · [Türkçe](docs/start/tr.md) · [ไทย](docs/start/th.md)

[Nederlands](docs/start/nl.md) · [Polski](docs/start/pl.md) · [Українська](docs/start/uk.md) · [فارسی](docs/start/fa.md) · [বাংলা](docs/start/bn.md) · [اردو](docs/start/ur.md) · [Bahasa Melayu](docs/start/ms.md)

[Filipino](docs/start/fil.md) · [Kiswahili](docs/start/sw.md) · [Svenska](docs/start/sv.md) · [Ελληνικά](docs/start/el.md) · [עברית](docs/start/he.md) · [Română](docs/start/ro.md) · [Čeština](docs/start/cs.md)

</details>

<a id="start"></a>
## クイックスタート

展開したソースまたは Git の作業ディレクトリで次のコマンドを実行します。Node.js は 22.16 以降の 22.x または 24 以上が必要です。24 LTS を推奨します。Git での導入・更新には Git が必要です。初回ガイドで保管庫を確認し、必要に応じてモデルを選び、クライアントを接続してください。

リポジトリをクローンします。ZIP を展開済みの場合は、そのフォルダーで3行目から実行してください。

```sh
git clone --depth 1 https://github.com/liuxiufan1-cell/crossmem.git
cd crossmem
npm ci
npm run build
npm run setup -- --clients codex
npm run doctor
npm run ui
```

**クライアントの選択**

例では Codex のみを選択します。`claude`、`antigravity`、`hermes` またはカンマ区切りの一覧も指定できます。クライアントを再起動し、プラグインとフックを確認します。Claude デスクトップではチャットのローカル MCP 接続と Code タブの権限を個別に確認してください。Hermes はモデルの接続設定が必要です。

**設定画面を開く** · `npm run ui` &nbsp; · &nbsp; 設定画面の言語 · English / 简体中文 / 日本語

## 引き継ぎを試す

> **A**  ·  デスクトップのレイアウトを確認しました。結果を保存して、次はモバイルのナビゲーションを確認します。

> **B**  ·  タスク #42 を再開して。どの画面を確認済みで、何が残っていますか？

設定画面に表示された実際のタスク番号で #42 を置き換えてください。

7日間更新のないタスクは休止、完了から3日後にアーカイブされます。履歴は残ります。成果ノートの保存に失敗した場合は再試行できます。履歴で復元できるのは保存済みの内容に限ります。

**成果を保存**  ·  作業の途中や完了時に、未確認の Markdown ノートを作成できます。内容を確認してから活用してください。

## ローカルモデル

ワンクリック導入は Windows x64 の CPU 環境で利用できます。npm と curl.exe が必要です。専用 GPU は不要です。macOS と Linux は基本検索を利用できます。下表は初回の推奨値で、ノートと索引は別途容量が必要です。モデルは必要に応じて ModelScope から取得し、SHA-256 を照合します。実行環境は共通です。

| モデル | 推奨メモリ | 推奨空き容量 | 用途 |
| --- | --- | --- | --- |
| MiniLM · 135 MB | 8 GB | 1 GB | 短いノートと軽い処理 |
| E5 Base · 296 MB | 12 GB | 1.5 GB | 多言語検索のバランスを重視 |
| BGE-M3 · 587 MB | 16 GB | 2 GB | 複数の資料を使う言語間検索 |

E5 Small と E5 Large も選択できます。ダウンロードできない場合は進捗と原因を確認してから再試行してください。

> 各タスクを1回ずつ再開した場合の保存済み履歴と最新要約の差を推定します。追加のツール呼び出し、推論、回答は含みません。

## 更新

更新前に状態ディレクトリ、ノート、未コミットの変更をバックアップしてください。Git 版は `npm run update` で更新できます。ZIP 版は新しい場所に展開し、以前の `--vault` と `--state` を指定します。

[INSTALL_AGENT.md](docs/INSTALL_AGENT.md) · [install.ps1](install.ps1) · [install.sh](install.sh) · [config.example.json](config.example.json)

<a id="tools"></a>
## MCP ツール一覧

<details>
<summary>MCP ツール一覧 · v0.4.0</summary>

| 分類 | ツール名 | 役割 |
| --- | --- | --- |
| タスクと検索 | `task_list` / `task_resume` / `task_history` | 一覧表示、再開対象の検索、履歴の分割読み出し |
| タスクと検索 | `task_progress` | 進捗の記録。残りの作業が空なら完了 |
| タスクと検索 | `recover_context` / `read_history_turn` | 追加検索と過去の会話の部分読み出し |
| タスクと検索 | `search_legacy_history` / `check_update` | 移行済み履歴の検索と更新確認 |
| **検索・履歴** | `search_knowledge` | ローカル FTS5 検索（同義語・信頼度順、任意で Supabase 連携） |
| **検索・履歴** | `search_history` | 圧縮済み ChatGPT 会話履歴スナップショットのオフライン検索 |
| **ノート管理** | `list_notes` | Vault 内のノートパス一覧を取得 |
| **ノート管理** | `read_note` | 指定ノートの本文とメタデータを読み取り |
| **ノート管理** | `write_note` | ノート作成・更新（編集前スナップショット保存＋インデックス更新） |
| **ノート管理** | `verify_note` | `unverified` カードを `verified` に昇格 |
| **ノート管理** | `ingest_note` | 会話から抽出した知識をカテゴリ別に保存 |
| **復習支援** | `generate_review_quiz` | 学習分野のバランスを取りながら復習クイズを生成 |
| **共有メモリ** | `search_memories` | プロジェクトやキーワードで 3 端末共有の要約メモリを検索 |
| **共有メモリ** | `save_memory` | 3 端末で共有するプロジェクト要約メモリを手動保存 |
| **引き継ぎ** | `handoff_save` | 現在のプロジェクトの引き継ぎメモを保存 |
| **引き継ぎ** | `handoff_load` | 現在のプロジェクトの最新引き継ぎメモを読み込み |
| **保守・取込** | `rebuild_index` | ノートと履歴スナップショットからローカル FTS5 を再構築 |
| **保守・取込** | `import_snapshot` | ChatGPT エクスポート `.zip` を軽量スナップショットへ統合 |
| **クラウド同期** | `cloud_sync_note` | 単一ノートをオンデマンドで Supabase へ同期 |
| **アーカイブ** | `archive_test` | コールドアーカイブ先の接続テスト |
| **アーカイブ** | `archive_list` | アーカイブ済みファイルの一覧表示 |
| **アーカイブ** | `archive_file` | 大容量ファイルを SHA-256 付きでアーカイブ（機密ファイルは自動拒否） |
| **アーカイブ** | `archive_download` | アーカイブ済みファイルを名前またはチェックサムで取得 |
| **UI・状態** | `open_crossmem_settings` / `system_status` | 設定画面を開く / ローカル・アーカイブ・クラウド状態の一括確認 |

</details>

`npm run doctor` で設定を確認できます。モデルがなくてもキーワードで検索できます。同名のタスクは番号を照合してください。

プロンプトやタスクに認証情報を含めないでください。自動マスキングには限界があります。バックアップとモデルのキャッシュはリポジトリの外に保管します。


[Changelog](CHANGELOG.md) · [MIT](LICENSE) · [Issues](https://github.com/liuxiufan1-cell/crossmem/issues)
