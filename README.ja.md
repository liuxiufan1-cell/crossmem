# CrossMem

[English](README.md) | [简体中文](README.zh-CN.md) | 日本語

**Antigravity**・**Claude Code**・**Codex** 向けの Local-First（ローカル優先）、Python 不要のクロスエンド共有メモリ＆ナレッジベース MCP プラグインです。

---

## 主な特徴

1. **3 階層プログレッシブストレージ（Local-First）**
   - **ホット層（ローカル・標準）**：Obsidian 互換 Markdown ノート + Node.js 組み込み `node:sqlite` FTS5 全文検索 + クライアント間共有の要約セッションメモリ（`session-memories.db`）+ 圧縮プレーンテキスト履歴スナップショット（`conv-turns.jsonl.gz`）。
   - **ウォーム層（任意・Supabase）**：精製されたナレッジカードや学習・呼び出し統計のみをオンデマンドで同期し、生の会話ログでクラウド DB を圧迫しません。
   - **コールド層（任意・クラウドドライブ直結 / ローカルアーカイブ）**：**Google Drive API v3**（レジューム対応分割アップロード）、**WebDAV**（Nextcloud / Alist / NAS）、**S3 / Cloudflare R2**（純 Node.js SigV4 署名）に直接接続可能。SHA-256 検証を行い、認証情報ファイルの誤アーカイブを自動拒否します。
2. **常駐プロセス不要の自動ライフサイクルフック**
   - `SessionStart`：現在のプロジェクトを自動識別（新規プロジェクトは自動でプロフィールカードを作成）し、直近の要約メモリと引き継ぎ情報をコンテキストへ注入します。
   - `PreInvocation / UserPromptSubmit`：重複プロンプトを除外した上でローカルのナレッジカードと要約履歴を自動検索し、関連情報を注入します。
   - `Stop`：毎ターンの会話終了時に機密情報をマスキングし、目的・結論・変更ファイルを抽出して `session-memories.db` へ保存します。
3. **20 種類の MCP ツール**
   - **検索・履歴**：`search_knowledge`、`search_history`
   - **ノート管理・復習**：`list_notes`、`read_note`、`write_note`（編集前スナップショット自動保存）、`verify_note`、`ingest_note`、`generate_review_quiz`
   - **共有メモリ・引き継ぎ**：`search_memories`、`save_memory`、`handoff_save`、`handoff_load`
   - **保守・同期・コールドアーカイブ**：`rebuild_index`、`import_snapshot`、`cloud_sync_note`、`archive_test`、`archive_list`、`archive_file`、`archive_download`、`system_status`
4. **コンテキスト保護と高精度検索**
   - 日本語・中国語などの CJK 2 文字短語 3 層検索、同義語展開、`verified > handbook > unverified` の信頼度順ランキング、`archived` 隔離に対応。
   - すべての検索結果に文字数制限（トランケーション）を設け、モデルのコンテキスト溢れを防ぎます。

---

## 推奨 Obsidian 2 分割構成

人間が読み書きする場所と AI が管理する場所を明確に分ける構成を推奨します：

```text
YourVault/
├── 00_AI知識ベース/    # AI 専用エリア（Obsidian のサイドバーでは折りたたむ）
│   ├── cards/          # アトミックなナレッジカード
│   ├── inbox/          # 未整理の受信トレイ
│   ├── index/          # ナビゲーション・自動生成インデックス
│   └── templates/      # 自動生成用テンプレート
└── 01_マイスペース/    # 人間が読む・書くエリア
    ├── ホーム.md
    ├── 要約ハンドブック/ # 分野別の整理済み要約
    ├── マイノート/       # 日常の手書きメモ（検索時の優先重み高）
    └── プロジェクト学習/ # プロジェクト記録・復習計画
```

---

## クイックスタート

### 1. 動作要件とビルド

- **Node.js `>= 22.5.0`**（組み込み `node:sqlite` を使用）

```bash
npm install
npm run typecheck
npm run build
```

### 2. 設定ファイルの初期化

1. ルートの [config.example.json](config.example.json) を設定先（例：`~/.crossmem/config.json`）へコピーし、`vaultDir` と `stateDir` をローカルパスに変更します。
2. Codex / Claude Code のローカルプラグインとして使う場合は、各テンプレートをコピーして `<PATH_TO_CROSSMEM>` と `<PATH_TO_CONFIG>` を置き換えてください：
   - [plugin/.mcp.example.json](plugin/.mcp.example.json) → `plugin/.mcp.json`
   - [plugin/.codex-plugin/mcp.example.json](plugin/.codex-plugin/mcp.example.json) → `plugin/.codex-plugin/mcp.json`
   - [plugin/hooks/codex-hooks.example.json](plugin/hooks/codex-hooks.example.json) → `plugin/hooks/codex-hooks.json`
   - [plugin/hooks/hooks.example.json](plugin/hooks/hooks.example.json) → `plugin/hooks/hooks.json`

> ローカル環境固有の設定ファイルは `.gitignore` で除外されており、Git リポジトリには含まれません。

### 3. 任意：クラウドアーカイブ / クラウド同期の設定

`config.json` で `coldArchive`（`google-drive` / `webdav` / `s3` / `local`）または `cloud`（`supabase`）を有効化できます。認証情報は `SecretStore`（Windows DPAPI または環境変数フォールバック）で暗号化管理し、**`config.json` に平文トークンを書かないでください**。

---

## セキュリティとプライバシー設計

- **認証情報の分離**：`SecretStore` は平文キーをリポジトリやノートに保存しません。アーカイバも認証情報ファイルの保存を自動でブロックします。
- **自動マスキング**：`Stop` フックおよび引き継ぎ保存時に、秘密鍵・API キー・トークンを自動除去します。
- **最小権限のクラウド同期**：Supabase 連携は許可リスト方式の RPC のみを使用し、任意 SQL の実行や生データの大量送信を行いません。

---

## 開発とテスト

```bash
npm install
npm run typecheck
npm run build
npm test
```

## License

[MIT](LICENSE)
