# CrossMem

English | [简体中文](README.zh-CN.md) | [日本語](README.ja.md)

**Local-First, zero-Python-dependency shared memory and knowledge base MCP plugin**, built natively for **Antigravity**, **Claude Code**, and **Codex**.

---

## Core Features

1. **Three-Tier Progressive Storage (Local-First)**
   - **Hot Layer (Local, Default)**: Obsidian-compatible Markdown notes + built-in `node:sqlite` FTS5 full-text index + cross-client distilled session memory (`session-memories.db`) + compressed plain-text conversation snapshot (`conv-turns.jsonl.gz`).
   - **Warm Layer (Optional Cloud DB — Supabase)**: Syncs refined knowledge cards and study/usage statistics on demand without dumping raw chat logs into your cloud database.
   - **Cold Layer (Optional Archive — Direct Cloud Drive or Local Dir)**: Native HTTP/API integration with **Google Drive API v3** (resumable chunked upload), **WebDAV** (Nextcloud / Alist / NAS), **S3 / Cloudflare R2** (pure Node.js SigV4), plus a local directory fallback. Verifies SHA-256 checksums and blocks credential files automatically.
2. **Zero-Daemon Lifecycle Hooks Across Clients**
   - `SessionStart`: Detects the active project (auto-creates a profile card for new projects) and injects recent distilled memories plus cross-client handoffs.
   - `PreInvocation / UserPromptSubmit`: Deduplicates prompts, searches local knowledge cards and distilled history, and injects relevant context automatically.
   - `Stop`: Redacts secrets, extracts goals/conclusions/touched files after every turn, and writes to `session-memories.db` for seamless cross-client continuity.
3. **20 Built-in MCP Tools**
   - **Search & History**: `search_knowledge`, `search_history`
   - **Notes & Review**: `list_notes`, `read_note`, `write_note` (with pre-edit snapshot backup), `verify_note`, `ingest_note`, `generate_review_quiz`
   - **Cross-Session Memory & Handoff**: `search_memories`, `save_memory`, `handoff_save`, `handoff_load`
   - **Maintenance, Sync & Cold Archive**: `rebuild_index`, `import_snapshot`, `cloud_sync_note`, `archive_test`, `archive_list`, `archive_file`, `archive_download`, `system_status`
4. **Context Protection & High-Precision Recall**
   - Supports CJK 2-character short-term 3-layer recall, configurable multilingual synonym expansion, `verified > handbook > unverified` trust ranking, and `archived` isolation.
   - Enforces character truncation budgets on all search and history results to prevent context window overflow.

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

## Quick Start

### 1. Requirements & Build

- **Node.js `>= 22.5.0`** (uses built-in `node:sqlite`)

```bash
npm install
npm run typecheck
npm run build
```

### 2. Initialize Configuration

1. Copy [config.example.json](config.example.json) to your config path (e.g. `~/.crossmem/config.json`) and update `vaultDir` and `stateDir` to your local paths.
2. For Codex / Claude Code local plugin integration, copy the templates and replace `<PATH_TO_CROSSMEM>` and `<PATH_TO_CONFIG>`:
   - [plugin/.mcp.example.json](plugin/.mcp.example.json) → `plugin/.mcp.json`
   - [plugin/.codex-plugin/mcp.example.json](plugin/.codex-plugin/mcp.example.json) → `plugin/.codex-plugin/mcp.json`
   - [plugin/hooks/codex-hooks.example.json](plugin/hooks/codex-hooks.example.json) → `plugin/hooks/codex-hooks.json`
   - [plugin/hooks/hooks.example.json](plugin/hooks/hooks.example.json) → `plugin/hooks/hooks.json`

> Local runtime configs are ignored via `.gitignore` and will never be committed.

### 3. Optional: Direct Cloud Archive & Cloud Sync

Enable `coldArchive` (`google-drive` / `webdav` / `s3` / `local`) or `cloud` (`supabase`) in `config.json`. Secrets are stored via `SecretStore` (Windows DPAPI or environment variable fallback) — **never place plaintext tokens in `config.json`**.

---

## Security & Privacy

- **Secret Isolation**: `SecretStore` never writes plaintext credentials into the repo or vault; the archiver blocks credential-like files.
- **Automatic Redaction**: `Stop` hooks and handoffs strip private keys, API keys, and tokens before persisting.
- **Least-Privilege Cloud Sync**: Optional Supabase integration uses allowlisted RPCs only, never exposing arbitrary SQL or raw multimodal archives.

---

## Development & Tests

```bash
npm install
npm run typecheck
npm run build
npm test
```

## License

[MIT](LICENSE)
