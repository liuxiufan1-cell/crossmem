<div align="center">
  <img src="assets/logo.svg" width="76" height="76" alt="CrossMem Logo" />
  <h1>CrossMem</h1>
  <p><strong>Local-First Cross-Client Shared Memory &amp; Knowledge Base Plugin</strong></p>
  <p>Zero-daemon memory loop, Obsidian two-zone vault, SQLite FTS5 + CJK recall, dual-mode trilingual settings UI, optional Supabase sync &amp; direct cloud drive archive</p>
  <p>v0.3.4 | MIT License | Antigravity / Claude Code / Codex | Node.js &gt;= 22.5 | Windows / macOS / Linux</p>
  <p><strong>English</strong> | <a href="README.zh-CN.md">简体中文</a> | <a href="README.ja.md">日本語</a></p>
  <p>
    <a href="#preview">Preview</a> |
    <a href="#features">Features</a> |
    <a href="#setup">Quick Setup</a> |
    <a href="#tools">20 MCP Tools</a> |
    <a href="#faq">FAQ</a> |
    <a href="#security">Security</a>
  </p>
</div>

<p align="center">
  <img src="docs/images/hero-settings.svg" alt="CrossMem Visual Settings Center" width="100%" />
</p>

> Local-first, zero Python dependencies. Your notes, FTS5 search index, and distilled session memories stay on your own machine—switch between **Antigravity**, **Claude Code**, and **Codex** without losing context.

---

<h2 id="preview">Visual &amp; Architecture Preview</h2>

<table>
  <tr>
    <th width="50%">Three-Tier Progressive Storage</th>
    <th width="50%">Zero-Daemon Three-Client Loop</th>
  </tr>
  <tr>
    <td>
      <img src="docs/images/card-architecture.svg" alt="Three-Tier Storage" width="100%" />
      <p>Hot layer stays 100% local (Obsidian + SQLite FTS5); optional Supabase warm layer stores only refined cards &amp; study metrics; cold layer archives raw exports to Google Drive, WebDAV, or S3/R2.</p>
    </td>
    <td>
      <img src="docs/images/card-lifecycle.svg" alt="Lifecycle Loop" width="100%" />
      <p>Automatic <code>SessionStart</code>, <code>PreInvocation</code>, and <code>Stop</code> hooks distill and redact secrets after every turn, keeping all 3 clients in sync with zero background daemons.</p>
    </td>
  </tr>
  <tr>
    <th>Two-Zone Obsidian Vault</th>
    <th>Dual-Mode UI &amp; One-Command Setup</th>
  </tr>
  <tr>
    <td>
      <img src="docs/images/card-two-zone.svg" alt="Two-Zone Vault" width="100%" />
      <p>Separate <code>00_AI_Knowledge/</code> (collapsible AI cards &amp; inbox) from <code>01_My_Space/</code> (clean domain summaries &amp; handwritten notes with higher search weight).</p>
    </td>
    <td>
      <img src="docs/images/card-clients.svg" alt="Clients &amp; Setup" width="100%" />
      <p>Embedded MCP App sidebar UI in Antigravity plus <code>npm run ui</code> loopback web settings for Claude Code &amp; Codex—both sharing the exact same config and encrypted secrets.</p>
    </td>
  </tr>
</table>

---

<h2 id="features">Implemented Features</h2>

1. **Zero-Daemon Three-Client Lifecycle Loop**
   - `SessionStart`: Detects the active project (auto-creates a profile card for new projects) and injects recent distilled memories plus project handoffs.
   - `PreInvocation / UserPromptSubmit`: Deduplicates prompts, searches local knowledge cards and distilled history, and injects relevant context automatically.
   - `Stop`: Redacts secrets, extracts goals/conclusions/touched files after every turn, and persists to shared `session-memories.db`.
2. **Obsidian Two-Zone Knowledge Management &amp; Safe Edits**
   - Ranks results by `verified &gt; handbook &gt; unverified` and isolates `archived` notes.
   - Automatically backs up a pre-edit snapshot and refreshes FTS5 on every `write_note`, with CJK 2-char 3-layer recall and configurable synonyms.
3. **Dual-Mode Trilingual Settings Center (`中文` / `EN` / `日本語`)**
   - Embedded directly in Antigravity via official MCP Apps (`ui://crossmem/settings.html`, `visibility: ['app']` secret isolation), or opened via `npm run ui` on `127.0.0.1` with CSRF protection.
4. **Offline ChatGPT Export ZIP Search &amp; Direct Cloud Drive Archive**
   - Compresses ChatGPT export `.zip` files into plain-text Q&amp;A snapshots (`conv-turns.jsonl.gz`), and supports Google Drive API v3, WebDAV, S3/R2, or local archive directories with SHA-256 verification.

---

<h2 id="setup">Prerequisites &amp; Installation</h2>

### Prerequisites

| Category | Requirement | Details |
| --- | --- | --- |
| **Runtime (Required)** | **Node.js `>= 22.5.0`** | Uses built-in `node:sqlite`. Run `node -v` to verify; download LTS at [nodejs.org](https://nodejs.org/) |
| **Git (Required)** | **Git** | Run `git --version` to verify; download at [git-scm.com](https://git-scm.com/) |
| **AI Client (At least 1)** | **Antigravity / Claude Code / Codex** | CrossMem runs inside your AI client(s), not inside Obsidian |
| **Zero Extra Overhead** | No Python / Docker / Paid API Key | Local-first with zero background daemons; Obsidian, Supabase, and cloud drives are optional |

---

### Method 1: AI Agent Autonomous Install (Recommended)

Copy and send this prompt directly to **Antigravity**, **Claude Code**, or **Codex**—it will inspect your environment, build CrossMem, and wire your client plugins safely:

> Please read and follow https://github.com/liuxiufan1-cell/crossmem/blob/main/docs/INSTALL_AGENT.md to install and configure CrossMem on my machine (my Obsidian vault path is `<optional or leave default>`, clients: `Antigravity / Claude Code / Codex`).

---

### Method 2: PowerShell One-Click Install (Windows, PowerShell 5.1 Compatible)

Open **PowerShell** and run:

```powershell
irm https://raw.githubusercontent.com/liuxiufan1-cell/crossmem/main/install.ps1 | iex
```

<details>
<summary>Step-by-step PowerShell (no &amp;&amp;) / macOS &amp; Linux One-Click</summary>

**Windows PowerShell (step-by-step):**
```powershell
git clone --depth 1 https://github.com/liuxiufan1-cell/crossmem.git "$HOME\.crossmem\app"
cd "$HOME\.crossmem\app"
npm install
npm run build
node dist/src/cli/setup.js --vault "$HOME\.crossmem\vault" --clients antigravity,claude,codex
```

**macOS / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/liuxiufan1-cell/crossmem/main/install.sh | bash
```

</details>

### Diagnostics &amp; Visual Settings Center

```powershell
# Run environment & 3-client diagnostics
npm run doctor

# Open the trilingual visual settings center in your browser (or via "CrossMem Settings" in Antigravity)
npm run ui
```

<details>
<summary>Advanced: Manual Client Configuration (Click to Expand)</summary>

1. Copy [config.example.json](config.example.json) to `~/.crossmem/config.json` and update `vaultDir` / `stateDir` (use forward slashes `/` on Windows).
2. **Antigravity**: Place `plugin.json`, `mcp_config.json`, `hooks.json`, and `assets/logo.svg` under `~/.gemini/config/plugins/crossmem/`.
3. **Claude Code**: Copy [plugin/.mcp.example.json](plugin/.mcp.example.json) → `plugin/.mcp.json` and [plugin/hooks/hooks.example.json](plugin/hooks/hooks.example.json) → `plugin/hooks/hooks.json`, then register in `~/.claude/settings.json`.
4. **Codex**: Copy [plugin/.codex-plugin/mcp.example.json](plugin/.codex-plugin/mcp.example.json) → `plugin/.codex-plugin/mcp.json` and [plugin/hooks/codex-hooks.example.json](plugin/hooks/codex-hooks.example.json) → `plugin/hooks/codex-hooks.json`, then register in `~/.codex/config.toml`.

</details>

---

<h2 id="tools">20 Built-in MCP Tools</h2>

| Category | Tool Name | What It Does |
| --- | --- | --- |
| **Search &amp; History** | `search_knowledge` | Search local FTS5 index (synonyms &amp; trust ranking); optionally query Supabase |
| **Search &amp; History** | `search_history` | Offline search over compressed ChatGPT Q&amp;A snapshots with length caps |
| **Notes &amp; Review** | `list_notes` | List Markdown note paths in the vault |
| **Notes &amp; Review** | `read_note` | Read full note content and metadata |
| **Notes &amp; Review** | `write_note` | Create or update a note (backs up pre-edit snapshot and rebuilds index) |
| **Notes &amp; Review** | `verify_note` | Promote an `unverified` card to `verified` for higher recall priority |
| **Notes &amp; Review** | `ingest_note` | Save and categorize newly distilled knowledge into the vault |
| **Notes &amp; Review** | `generate_review_quiz` | Generate balanced review quizzes across study categories |
| **Session Memory** | `search_memories` | Search cross-client distilled session memories by project or keyword |
| **Session Memory** | `save_memory` | Manually save a distilled project memory shared across all 3 clients |
| **Handoff** | `handoff_save` | Save an explicit project handoff (goals, progress, next steps) |
| **Handoff** | `handoff_load` | Load the latest handoff for the current project |
| **Maintenance** | `rebuild_index` | Rebuild the local SQLite FTS5 index from vault notes and snapshots |
| **Maintenance** | `import_snapshot` | Import a ChatGPT export `.zip` into the compressed local Q&amp;A snapshot |
| **Cloud Sync** | `cloud_sync_note` | Sync a single knowledge card to Supabase on demand |
| **Cold Archive** | `archive_test` | Test connectivity to your cold archive directory or cloud drive |
| **Cold Archive** | `archive_list` | List archived files in cold storage |
| **Cold Archive** | `archive_file` | Archive a large file with SHA-256 manifest (blocks credential files) |
| **Cold Archive** | `archive_download` | Retrieve an archived file by name or checksum |
| **UI &amp; Status** | `open_crossmem_settings` / `system_status` | Open interactive settings UI / report local, archive, and cloud DB status |

---

<h2 id="faq">Troubleshooting (FAQ)</h2>

| Error | Cause | Fix |
| --- | --- | --- |
| `Cannot find module '.../dist/src/mcp/server.js'` | Forgot to build or wrong path | Run `npm run build` inside `crossmem` |
| `Cannot find module 'node:sqlite'` | Node.js older than 22.5.0 | Upgrade Node.js to `&gt;= 22.5.0` and restart your client |
| JSON SyntaxError on startup | Single backslashes `\` in Windows JSON paths | Replace `\` with `/` in JSON files |
| `node` command not found in GUI client | GUI PATH does not include Node | Use full path e.g. `C:/Program Files/nodejs/node.exe` |

---

<h2 id="security">Security, Development &amp; License</h2>

- **Secret Isolation**: `SecretStore` encrypts tokens locally (Windows DPAPI or env vars); app-only UI actions (`visibility: ['app']`) ensure secrets never enter AI model context.
- **Automatic Redaction**: `Stop` hooks and handoffs strip private keys and tokens before writing to disk.
- **Development**: `npm install && npm run typecheck && npm run build && npm test`
- **License**: [MIT](LICENSE) · See [CHANGELOG.md](CHANGELOG.md) for release history.
