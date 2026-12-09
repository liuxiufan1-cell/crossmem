# CrossMem

English | [简体中文](README.zh-CN.md) | [日本語](README.ja.md)

A **Local-First, zero-Python-dependency** shared memory and personal knowledge base MCP plugin, built natively for **Antigravity**, **Claude Code**, and **Codex**.  
Your notes, search index, and session memories stay on your own machine—**no background daemon required**, **works offline**, and keeps context seamless when switching between AI clients.

---

## Why CrossMem?

1. **No Memory Loss Across Clients**: Project progress in Codex, debugging fixes in Claude Code, and design conclusions in Antigravity are automatically distilled after every turn. Open a new chat in any other client and it picks up right where you left off.
2. **Never Blows Up Your Context Window**: Built-in SQLite FTS5 indexing and character truncation budgets ensure the AI only fetches concise, relevant excerpts instead of dumping massive raw chat logs.
3. **100% Local Ownership**: Markdown notes, indexes, and distilled memories stay local at zero server cost. Cloud sync (Supabase) and cloud drive cold archives are strictly **optional** and on-demand.

---

## Implemented Features & 20 MCP Tools

### Core Capabilities

1. **Zero-Daemon Three-Client Lifecycle Loop**
   - `SessionStart`: Detects the active project (auto-creates a profile card for new projects) and injects recent distilled memories plus project handoffs.
   - `PreInvocation / UserPromptSubmit`: Deduplicates prompts, searches local knowledge cards and distilled history, and injects relevant background automatically—no manual reminder needed.
   - `Stop`: Redacts secrets, extracts goals/conclusions/touched files after every turn, and saves them into the shared `session-memories.db`.
2. **Obsidian Two-Zone Knowledge Management & Safe Edits**
   - Works with any Obsidian vault; ranks results by `verified > handbook > unverified` and isolates `archived` notes.
   - Automatically backs up a pre-edit snapshot and refreshes the index on every `write_note`. Supports CJK 2-character short-term 3-layer recall and configurable multilingual synonyms.
3. **Project-Scoped Handoffs**
   - Stores explicit project handoffs with TTL expiration and deduplicated consumption for multi-day or cross-client workflows.
4. **Offline ChatGPT Export ZIP Search**
   - Parses official ChatGPT export `.zip` archives, strips heavy media/attachments, and compresses pure-text Q&A into a tiny `conv-turns.jsonl.gz` for instant offline history search.
5. **Optional Cloud Sync & Direct Cloud Drive Cold Archive**
   - **Supabase (Optional Warm Layer)**: Syncs refined knowledge cards and study/ask counters via allowlisted RPCs without piling up raw chat logs.
   - **Cold Archive (Optional Cold Layer)**: Native HTTP/API integration with **Google Drive API v3** (resumable chunked upload), **WebDAV** (Nextcloud / Alist / NAS), **S3 / Cloudflare R2** (pure Node.js SigV4), or a local directory fallback. Verifies SHA-256 and blocks credential files automatically.

---

### 20 Built-in MCP Tools Reference

| Category | Tool Name | What It Does |
| --- | --- | --- |
| **Search & History** | `search_knowledge` | Search local FTS5 index (with synonyms & trust ranking); optionally include Supabase cloud |
| **Search & History** | `search_history` | Offline search over compressed ChatGPT conversation snapshots with length caps |
| **Notes & Review** | `list_notes` | List Markdown note paths in the vault |
| **Notes & Review** | `read_note` | Read full note content and metadata |
| **Notes & Review** | `write_note` | Create or update a note (backs up pre-edit snapshot and updates index) |
| **Notes & Review** | `verify_note` | Promote an `unverified` card to `verified` for higher recall priority |
| **Notes & Review** | `ingest_note` | Save and categorize newly distilled knowledge into the vault |
| **Notes & Review** | `generate_review_quiz` | Generate balanced review quizzes across study categories |
| **Session Memory** | `search_memories` | Search cross-client distilled session memories by project or keyword |
| **Session Memory** | `save_memory` | Manually save a distilled project memory shared across all 3 clients |
| **Handoff** | `handoff_save` | Save an explicit project handoff (goals, progress, next steps) |
| **Handoff** | `handoff_load` | Load the latest handoff for the current project |
| **Maintenance** | `rebuild_index` | Rebuild the local SQLite FTS5 index from vault notes and snapshots |
| **Maintenance** | `import_snapshot` | Import a ChatGPT export `.zip` into the compressed local Q&A snapshot |
| **Cloud Sync** | `cloud_sync_note` | Sync a single knowledge card to Supabase on demand |
| **Cold Archive** | `archive_test` | Test connectivity to your cold archive directory or cloud drive |
| **Cold Archive** | `archive_list` | List archived files in cold storage |
| **Cold Archive** | `archive_file` | Archive a large file with SHA-256 manifest (blocks credential files) |
| **Cold Archive** | `archive_download` | Retrieve an archived file by name or checksum |
| **Diagnostics** | `system_status` | Report local vault, index, snapshot, cold archive, and cloud DB status |

---

## Recommended Two-Zone Obsidian Vault Layout

Keep human reading clean while giving AI agents full access to structured cards:

```text
YourVault/
├── 00_AI_Knowledge/    # AI-managed zone (collapse in Obsidian sidebar)
│   ├── cards/          # Atomic knowledge cards
│   ├── inbox/          # Incoming items to organize
│   ├── index/          # Navigation & generated indexes
│   └── templates/      # Note & project templates
└── 01_My_Space/        # Human reading & writing zone
    ├── Home.md
    ├── summaries/      # Concise domain handbooks
    ├── notes/          # Your own notes (higher search weight)
    └── tracking/       # Project profiles & study plans
```

---

## Step-by-Step Beginner Setup Guide (5 Steps)

> Examples below use `D:/CrossMem` on Windows (on macOS / Linux, replace with `/Users/yourname/CrossMem`).  
> **Important: Always use forward slashes `/` (not `\`) for Windows paths inside JSON files!**

### Step 0: Check Prerequisites

Open a terminal (PowerShell on Windows, Terminal on macOS) and run:

```bash
node -v
git --version
```

- `node -v` must be **`v22.5.0` or higher** (e.g. `v24.15.0`). Download the latest LTS from [nodejs.org](https://nodejs.org/) if needed.
- Install Git from [git-scm.com](https://git-scm.com/) if not installed.

### Step 1: Clone & Build

```bash
cd D:/CrossMem
git clone https://github.com/liuxiufan1-cell/crossmem.git
cd crossmem
npm install
npm run build
```

When it finishes without errors and creates a `dist/` folder, you are ready to configure it.

### Step 2: Create Folders & `config.json`

1. Create two folders (if you already have an Obsidian vault, point `vaultDir` to it):
   - `D:/CrossMem/vault`
   - `D:/CrossMem/state`
2. Create `D:/CrossMem/state/config.json` with this minimal local-first config:

```json
{
  "vaultDir": "D:/CrossMem/vault",
  "stateDir": "D:/CrossMem/state",
  "preset": "default",
  "layout": {
    "notes": "01_My_Space/notes",
    "inbox": "00_AI_Knowledge/inbox",
    "knowledge": "00_AI_Knowledge/cards",
    "projects": "01_My_Space/tracking/projects",
    "study": "01_My_Space/tracking/study",
    "handbooks": "01_My_Space/summaries"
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

### Step 3: Connect Your AI Client(s)

Replace `D:/CrossMem/crossmem` and `D:/CrossMem/state/config.json` with your actual paths.

#### 3.1 Antigravity

In `~/.gemini/config/plugins/crossmem/`:

1. Copy `plugin.json` from the repo.
2. Create `mcp_config.json`:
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
3. Create `hooks.json`:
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

1. Copy [plugin/.mcp.example.json](plugin/.mcp.example.json) → `plugin/.mcp.json` and [plugin/hooks/hooks.example.json](plugin/hooks/hooks.example.json) → `plugin/hooks/hooks.json`, replacing `<PATH_TO_CROSSMEM>` and `<PATH_TO_CONFIG>`.
2. Register the local plugin directory in `~/.claude/settings.json`:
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

1. Copy [plugin/.codex-plugin/mcp.example.json](plugin/.codex-plugin/mcp.example.json) → `plugin/.codex-plugin/mcp.json` and [plugin/hooks/codex-hooks.example.json](plugin/hooks/codex-hooks.example.json) → `plugin/hooks/codex-hooks.json`, replacing `<PATH_TO_CROSSMEM>` and `<PATH_TO_CONFIG>`.
2. Add to `~/.codex/config.toml`:
```toml
[marketplaces.crossmem-local]
source_type = "local"
source = 'D:\CrossMem\crossmem'

[plugins."crossmem@crossmem-local"]
enabled = true
```

### Step 4: Verify in 10 Seconds

1. **Restart** your AI client completely.
2. Start a new chat and ask: *"Run `system_status` from crossmem."*
3. Once you see `"vaultDirExists": true`, ask it to run `rebuild_index` and you are good to go!

---

## Common Troubleshooting (FAQ)

| Error | Cause | Fix |
| --- | --- | --- |
| `Cannot find module '.../dist/src/mcp/server.js'` | Forgot to build or wrong path | Run `npm run build` inside `crossmem` and double-check the `dist` path |
| `Cannot find module 'node:sqlite'` | Node.js older than 22.5.0 | Upgrade Node.js to `>= 22.5.0` and restart your client |
| JSON SyntaxError on startup | Single backslashes `\` in Windows JSON paths | Replace all `\` with forward slashes `/` in JSON files |
| `node` command not found in GUI client | GUI client PATH does not include Node | Change `"command": "node"` to `"C:/Program Files/nodejs/node.exe"` |

---

## Optional Cloud Setup, Security & Development

- **Cloud Archive / Sync**: See [config.example.json](config.example.json) to enable `coldArchive` (`google-drive` / `webdav` / `s3` / `local`) or `cloud` (`supabase`). Store secrets via `SecretStore` (Windows DPAPI or env vars)—never put plaintext tokens in `config.json`.
- **Privacy**: `Stop` hooks and handoffs strip private keys and tokens before writing to disk.

```bash
npm install
npm run typecheck
npm run build
npm test
```

## License

[MIT](LICENSE)
