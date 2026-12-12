<div align="center">
  <img src="assets/logo.svg" width="88" height="88" alt="CrossMem" />

# CrossMem

**Pick up the same task in another AI client.**

  <p>Codex &nbsp; · &nbsp; Claude Code &nbsp; · &nbsp; Antigravity &nbsp; · &nbsp; Hermes</p>
  <p><b>English</b> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="docs/start/README.md">🌐 More languages</a></p>

  <p><a href="#start"><strong>Quick start</strong></a> &nbsp; / &nbsp; <a href="https://github.com/liuxiufan1-cell/crossmem/releases/download/v0.4.0/CrossMem-v0.4.0.zip">Download ZIP</a> &nbsp; / &nbsp; <a href="docs/RELEASE-v0.4.0.md#en">What’s new</a> &nbsp; / &nbsp; <a href="#tools">MCP</a></p>

  <p><a href="https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0"><code>v0.4.0</code></a> &nbsp; <code>Node.js 24 LTS</code> &nbsp; <code>SQLite FTS5</code> &nbsp; <code>Obsidian</code> &nbsp; <a href="LICENSE"><code>MIT</code></a></p>
</div>

Resume projects across AI clients. Notes, tasks and search indexes stay local. Cloud sync and archiving are optional.

| 01 · Save a checkpoint | 02 · Find the evidence | 03 · Resume with context |
| :--- | :--- | :--- |
| Keep the result, project and next step together. | Search local notes, earlier revisions and imported conversations. | Check the latest revision before continuing. |

<p align="center"><img src="docs/images/overview-en.png" width="100%" alt="Overview with example data" /></p>

<details>
<summary>🌐 More quick starts</summary>

[繁體中文](docs/start/zh-TW.md) · [한국어](docs/start/ko.md) · [Español](docs/start/es.md) · [Français](docs/start/fr.md) · [Deutsch](docs/start/de.md) · [Português (Brasil)](docs/start/pt-BR.md) · [Italiano](docs/start/it.md)

[Русский](docs/start/ru.md) · [العربية](docs/start/ar.md) · [हिन्दी](docs/start/hi.md) · [Bahasa Indonesia](docs/start/id.md) · [Tiếng Việt](docs/start/vi.md) · [Türkçe](docs/start/tr.md) · [ไทย](docs/start/th.md)

[Nederlands](docs/start/nl.md) · [Polski](docs/start/pl.md) · [Українська](docs/start/uk.md) · [فارسی](docs/start/fa.md) · [বাংলা](docs/start/bn.md) · [اردو](docs/start/ur.md) · [Bahasa Melayu](docs/start/ms.md)

[Filipino](docs/start/fil.md) · [Kiswahili](docs/start/sw.md) · [Svenska](docs/start/sv.md) · [Ελληνικά](docs/start/el.md) · [עברית](docs/start/he.md) · [Română](docs/start/ro.md) · [Čeština](docs/start/cs.md)

</details>

<a id="start"></a>
## Quick start

Run these commands in the extracted source directory or checkout. Use Node.js 22.x starting at 22.16, or 24 and newer. We recommend 24 LTS. Git is needed for Git installs and updates. Follow the first-run guide to check your vault, optionally select a model and connect a client.

Clone the repository, or skip the first two commands if you already extracted the ZIP.

```sh
git clone --depth 1 https://github.com/liuxiufan1-cell/crossmem.git
cd crossmem
npm ci
npm run build
npm run setup -- --clients codex
npm run doctor
npm run ui
```

**Client selection**

This example selects Codex only. Substitute `claude`, `antigravity`, `hermes` or a comma-separated list. Restart each client and review plugin and hook prompts. Check Claude Desktop in its Code tab separately from the local MCP connector in chat. Hermes needs a configured model provider.

**Open Settings with** · `npm run ui` &nbsp; · &nbsp; Settings UI · English / 简体中文 / 日本語

## Try a handoff

> **A**  ·  I tested the desktop layout. Save the result and leave mobile navigation as the next step.

> **B**  ·  Resume task #42. Which layout was checked and what is still open?

Replace #42 with the task number from Settings.

Open tasks go dormant after seven days without progress. Completed tasks move to the archive after three days. Both retain their history. Retry pending notes from the task panel. History covers submitted entries only.

**Finish with a note**  ·  A recorded milestone or completed task can create an unverified Markdown note. Review it before relying on it.

## Local models

One-click model setup currently runs on Windows x64 CPUs with npm and curl.exe. A dedicated GPU is optional. Basic search is available on macOS and Linux. The table suggests first-install capacity, excluding notes and indexes. CrossMem fetches weights on demand from ModelScope, verifies SHA-256 and shares one runtime.

| Model | Suggested system RAM | Suggested free space | Use case |
| --- | --- | --- | --- |
| MiniLM · 135 MB | 8 GB | 1 GB | Short notes and lighter workloads |
| E5 Base · 296 MB | 12 GB | 1.5 GB | Balanced multilingual search |
| BGE-M3 · 587 MB | 16 GB | 2 GB | Cross-language questions with multiple sources |

E5 Small and E5 Large remain available. Check the installation stage and reported cause before retrying a failed download.

> The chart estimates the context saved when each task is resumed once. It compares stored revisions with the current summary and excludes extra tool calls, reasoning and answers.

## Upgrade

Back up the state directory, notes and local edits before upgrading. Git installations can use `npm run update`. For ZIP installations, extract a new directory and reuse your `--vault` and `--state` paths.

[INSTALL_AGENT.md](docs/INSTALL_AGENT.md) · [install.ps1](install.ps1) · [install.sh](install.sh) · [config.example.json](config.example.json)

<a id="tools"></a>
## MCP tool reference

<details>
<summary>MCP tool reference · v0.4.0</summary>

| Category | Tool Name | What It Does |
| --- | --- | --- |
| Tasks and retrieval | `task_list` / `task_resume` / `task_history` | List tasks, locate open work and page through evidence |
| Tasks and retrieval | `task_progress` | Record progress or finish with an empty pending field |
| Tasks and retrieval | `recover_context` / `read_history_turn` | Search alternate terms and read archived turns in slices |
| Tasks and retrieval | `search_legacy_history` / `check_update` | Find imported legacy records and check for updates |
| **Search &amp; History** | `search_knowledge` | Search local FTS5 index (synonyms &amp; trust ranking); optionally query Supabase |
| **Search &amp; History** | `search_history` | Offline search over compressed ChatGPT Q&amp;A snapshots with length caps |
| **Notes &amp; Review** | `list_notes` | List Markdown note paths in the vault |
| **Notes &amp; Review** | `read_note` | Read full note content and metadata |
| **Notes &amp; Review** | `write_note` | Create or update a note (backs up pre-edit snapshot and rebuilds index) |
| **Notes &amp; Review** | `verify_note` | Promote an `unverified` card to `verified` for higher recall priority |
| **Notes &amp; Review** | `ingest_note` | Save and categorize newly distilled knowledge into the vault |
| **Notes &amp; Review** | `generate_review_quiz` | Generate balanced review quizzes across study categories |
| **Session Memory** | `search_memories` | Search cross-client distilled session memories by project or keyword |
| **Session Memory** | `save_memory` | Manually save a distilled project memory shared across clients |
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

</details>

Run `npm run doctor` to check configuration. Keyword search works without a model. Use a task number to resolve conflicting names.

Keep credentials out of prompts and task records. Automated redaction has limits. Keep backups and model caches outside the checkout.


[Changelog](CHANGELOG.md) · [MIT](LICENSE) · [Issues](https://github.com/liuxiufan1-cell/crossmem/issues)
