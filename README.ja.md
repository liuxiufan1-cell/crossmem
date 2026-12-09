# CrossMem（マルチクライアント共有メモリ＆ナレッジベース）

[English](README.md) | [简体中文](README.zh-CN.md) | 日本語

**Antigravity**・**Claude Code**・**Codex** 向けの **Local-First（ローカル優先）・Python 不要** の共有メモリ＆ナレッジベース MCP プラグインです。  
ノート・検索インデックス・要約メモリはすべて自分の PC 内に保存され、**常駐プロセス不要**・**オフライン動作可能**・クライアントを切り替えても会話の文脈が途切れません。

---

## 解決できる課題

1. **クライアントを変えても記憶が途切れない**：Codex で進めた作業、Claude Code で調べたエラー、Antigravity でまとめた結論が毎ターン自動で要約保存され、別のクライアントで新規チャットを開いても自動で引き継がれます。
2. **大量のノートでもコンテキストを圧迫しない**：内蔵 SQLite FTS5 検索と文字数制限（トランケーション）により、必要な抜粋だけをモデルへ渡します。
3. **データを 100% 自分の手元に保持**：Markdown・インデックス・メモリはローカル完結でサーバー維持費ゼロ。Supabase 同期やクラウドドライブへのコールドアーカイブは**任意機能**として必要な時だけ利用できます。

---

## 実装済み機能と 20 種類の MCP ツール一覧

### 主な機能

1. **常駐プロセス不要の 3 クライアント自動メモリループ**
   - `SessionStart`：現在のプロジェクトを自動識別（新規プロジェクトは自動でプロフィールカードを作成）し、直近の要約メモリと引き継ぎ情報を注入します。
   - `PreInvocation / UserPromptSubmit`：重複プロンプトを除外し、ローカルのナレッジカードと要約履歴を自動検索して背景情報を注入します。
   - `Stop`：毎ターンの終了時に秘密鍵やトークンを自動マスキングし、「目的・結論・変更ファイル」を抽出して共有 `session-memories.db` に保存します。
2. **Obsidian 2 分割管理と編集前自動バックアップ**
   - 任意の Obsidian Vault に対応。`verified > handbook > unverified` の信頼度順でランキングし、`archived` ノートを検索対象から隔離します。
   - `write_note` 実行時は編集前スナップショットを自動保存し、インデックスを更新します。日本語・中国語の 2 文字短語 3 層検索および多言語同義語展開に対応。
3. **プロジェクト単位の引き継ぎ（Handoff）**
   - 有効期限（TTL）と重複消費防止機能を備えたプロジェクト別引き継ぎデータを保存できます。
4. **ChatGPT エクスポート ZIP のオフライン高速検索**
   - ChatGPT 公式エクスポート `.zip` から画像等の重いデータを除外し、テキストの Q&A だけを軽量な `conv-turns.jsonl.gz` に圧縮してオフライン検索できます。
5. **任意：Supabase 同期＆クラウドドライブ直結アーカイブ**
   - **Supabase（ウォーム層・任意）**：精製済みナレッジカードと学習・呼び出し統計のみを許可リスト方式 RPC で同期。
   - **コールドアーカイブ（任意）**：**Google Drive API v3**（レジューム対応分割アップロード）、**WebDAV**（Nextcloud / Alist / NAS）、**S3 / Cloudflare R2**（純 Node.js SigV4）、ローカルディレクトリに対応。SHA-256 検証と認証情報ファイルの自動ブロックを備えています。

---

### 20 種類の MCP ツール早見表

| 分類 | ツール名 | 役割 |
| --- | --- | --- |
| **検索・履歴** | `search_knowledge` | ローカル FTS5 検索（同義語・信頼度順対応、任意で Supabase 連携） |
| **検索・履歴** | `search_history` | 圧縮済み ChatGPT 会話履歴スナップショットのオフライン検索 |
| **ノート管理** | `list_notes` | Vault 内のノートパス一覧を取得 |
| **ノート管理** | `read_note` | 指定ノートの本文とメタデータを読み取り |
| **ノート管理** | `write_note` | ノート作成・更新（編集前スナップショット自動保存＋インデックス更新） |
| **ノート管理** | `verify_note` | `unverified` カードを `verified` に昇格し検索優先度を上げる |
| **ノート管理** | `ingest_note` | 会話から抽出した知識をカテゴリ別に保存 |
| **復習支援** | `generate_review_quiz` | 学習分野のバランスを取りながら復習クイズを生成 |
| **共有メモリ** | `search_memories` | プロジェクトやキーワードで 3 端末共有の要約メモリを検索 |
| **共有メモリ** | `save_memory` | 3 端末で共有するプロジェクト要約メモリを手動保存 |
| **引き継ぎ** | `handoff_save` | 現在のプロジェクトの引き継ぎメモ（目標・進捗・次の手順）を保存 |
| **引き継ぎ** | `handoff_load` | 現在のプロジェクトの最新引き継ぎメモを読み込み |
| **保守・取込** | `rebuild_index` | ノートと会話スナップショットからローカル SQLite FTS5 を再構築 |
| **保守・取込** | `import_snapshot` | ChatGPT エクスポート `.zip` をローカル軽量スナップショットへ統合 |
| **クラウド同期** | `cloud_sync_note` | 単一ノートをオンデマンドで Supabase へ同期 |
| **アーカイブ** | `archive_test` | コールドアーカイブ先（ローカル／クラウドドライブ）の接続テスト |
| **アーカイブ** | `archive_list` | アーカイブ済みファイルの一覧表示 |
| **アーカイブ** | `archive_file` | 大容量ファイルを SHA-256 付きでアーカイブ（機密ファイルは自動拒否） |
| **アーカイブ** | `archive_download` | アーカイブ済みファイルを名前またはチェックサムで取得 |
| **状態確認** | `system_status` | ローカル Vault・インデックス・スナップショット・クラウドの状態を一括確認 |

---

## 推奨 Obsidian 2 分割構成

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

## 初心者向けステップバイステップ導入ガイド（全 5 ステップ）

> 以下は Windows の `D:/CrossMem` を例にしています（macOS / Linux の場合は `/Users/ユーザー名/CrossMem` に読み替えてください）。  
> **重要：JSON ファイル内の Windows パスはバックスラッシュ `\` ではなく、必ずスラッシュ `/` で記述してください。**

### Step 0：動作環境の確認

ターミナル（Windows は PowerShell、Mac は ターミナル）で以下を実行します：

```bash
node -v
git --version
```

- `node -v` は **`v22.5.0` 以上**（例：`v24.15.0`）が必要です。不足する場合は [nodejs.org](https://nodejs.org/) から最新 LTS をインストールしてください。
- Git が未導入の場合は [git-scm.com](https://git-scm.com/) からインストールしてください。

### Step 1：ダウンロードとビルド

```bash
cd D:/CrossMem
git clone https://github.com/liuxiufan1-cell/crossmem.git
cd crossmem
npm install
npm run build
```

エラーが出ず `dist/` フォルダが生成されればビルド完了です。

### Step 2：保存先フォルダと `config.json` の作成

1. フォルダを 2 つ作成します（既存の Obsidian Vault がある場合は `vaultDir` にそのパスを指定してください）：
   - `D:/CrossMem/vault`
   - `D:/CrossMem/state`
2. `D:/CrossMem/state/config.json` を作成し、以下の最小ローカル構成を貼り付けて保存します：

```json
{
  "vaultDir": "D:/CrossMem/vault",
  "stateDir": "D:/CrossMem/state",
  "preset": "default",
  "layout": {
    "notes": "01_マイスペース/マイノート",
    "inbox": "00_AI知識ベース/inbox",
    "knowledge": "00_AI知識ベース/cards",
    "projects": "01_マイスペース/プロジェクト学習/プロジェクト記録",
    "study": "01_マイスペース/プロジェクト学習/復習記録",
    "handbooks": "01_マイスペース/要約ハンドブック"
  },
  "coldArchive": {
    "enabled": false,
    "provider": "none"
  },
  "cloud": {
    "enabled": false,
    "provider": "none"
  }
}
```

### Step 3：AI クライアントへの接続（使う環境のみ設定）

`D:/CrossMem/crossmem` と `D:/CrossMem/state/config.json` をご自身のパスに置き換えてください。

#### 3.1 Antigravity

`~/.gemini/config/plugins/crossmem/` に以下 3 ファイルを配置します：

1. リポジトリ内の `plugin.json` をコピー。
2. `mcp_config.json` を作成：
```json
{
  "mcpServers": {
    "crossmem": {
      "command": "node",
      "args": ["D:/CrossMem/crossmem/dist/src/mcp/server.js"],
      "env": {
        "CROSSMEM_CONFIG": "D:/CrossMem/state/config.json",
        "CROSSMEM_CLIENT": "antigravity"
      }
    }
  }
}
```
3. `hooks.json` を作成：
```json
{
  "crossmem": {
    "enabled": true,
    "SessionStart": [
      {
        "type": "command",
        "command": "node D:/CrossMem/crossmem/dist/src/hooks/runner.js --config D:/CrossMem/state/config.json --client antigravity --event session-start",
        "timeout": 5
      }
    ],
    "PreInvocation": [
      {
        "type": "command",
        "command": "node D:/CrossMem/crossmem/dist/src/hooks/runner.js --config D:/CrossMem/state/config.json --client antigravity --event pre-invocation",
        "timeout": 5
      }
    ],
    "Stop": [
      {
        "type": "command",
        "command": "node D:/CrossMem/crossmem/dist/src/hooks/runner.js --config D:/CrossMem/state/config.json --client antigravity --event stop",
        "timeout": 5
      }
    ]
  }
}
```

#### 3.2 Claude Code

1. [plugin/.mcp.example.json](plugin/.mcp.example.json) → `plugin/.mcp.json`、[plugin/hooks/hooks.example.json](plugin/hooks/hooks.example.json) → `plugin/hooks/hooks.json` にコピーし、`<PATH_TO_CROSSMEM>` と `<PATH_TO_CONFIG>` を置き換えます。
2. `~/.claude/settings.json` にローカルプラグインを登録します：
```json
{
  "enabledPlugins": {
    "crossmem@crossmem-local": true
  },
  "extraKnownMarketplaces": {
    "crossmem-local": {
      "source": {
        "source": "directory",
        "path": "D:/CrossMem/crossmem"
      }
    }
  }
}
```

#### 3.3 Codex

1. [plugin/.codex-plugin/mcp.example.json](plugin/.codex-plugin/mcp.example.json) → `plugin/.codex-plugin/mcp.json`、[plugin/hooks/codex-hooks.example.json](plugin/hooks/codex-hooks.example.json) → `plugin/hooks/codex-hooks.json` にコピーし、`<PATH_TO_CROSSMEM>` と `<PATH_TO_CONFIG>` を置き換えます。
2. `~/.codex/config.toml` に追記します：
```toml
[marketplaces.crossmem-local]
source_type = "local"
source = 'D:\CrossMem\crossmem'

[plugins."crossmem@crossmem-local"]
enabled = true
```

### Step 4：10 秒で動作確認

1. 設定した AI クライアントを**完全に再起動**します。
2. 新しいチャットで *「crossmem の `system_status` を実行して」* と送ります。
3. `"vaultDirExists": true` が返れば成功です！続いて *「`rebuild_index` を実行して」* と指示して利用を開始できます。

---

## よくあるエラーと対処法（FAQ）

| エラー内容 | 原因 | 対処法 |
| --- | --- | --- |
| `Cannot find module '.../dist/src/mcp/server.js'` | ビルド忘れ、またはパス間違い | `crossmem` フォルダで `npm run build` を実行し、`dist` のパスを確認 |
| `Cannot find module 'node:sqlite'` | Node.js が 22.5.0 未満 | Node.js を `v22.5.0` 以上にアップデートしてクライアントを再起動 |
| 起動時の JSON SyntaxError | Windows パスに `\` を使っている | JSON 内の `\` をすべて `/` に置換 |
| GUI クライアントで `node` が見つからない | GUI アプリの PATH に Node がない | `"command": "node"` を `"C:/Program Files/nodejs/node.exe"` に変更 |

---

## 任意のクラウド連携・セキュリティ・開発コマンド

- **クラウド連携**：[config.example.json](config.example.json) を参考に `coldArchive` や `cloud` を有効化できます。認証情報は `SecretStore`（Windows DPAPI または環境変数）で管理し、**`config.json` に平文トークンを書かないでください**。
- **自動マスキング**：`Stop` フックと引き継ぎ保存時に、秘密鍵や API キーを自動で除去します。

```bash
npm install
npm run typecheck
npm run build
npm test
```

## License

[MIT](LICENSE)
