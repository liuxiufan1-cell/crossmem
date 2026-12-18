# Changelog

All notable changes to this project will be documented in this file.

## [0.4.1] - 2026-12-18

[Release notes and upgrade instructions](docs/RELEASE-v0.4.1.md) · English / 简体中文 / 日本語

- Reuse current task previews and deduplicate knowledge excerpts. Local hooks handle routine progress where sufficient evidence is available. Keep revision and dependency checks for ambiguous, stale or blocked tasks.
- Separate observed client responses and reported token counts from CrossMem traffic estimates, deduplication savings and historical simulations. Supported session logs are processed locally.
- Add task relationships, priorities and audited corrections, reviewable lesson candidates, local identity tracking and reversible folding of duplicate results.
- Preserve pre-edit copies and serialize writes. Add optional Windows DPAPI original copies, capacity reports and stricter S3/R2 validation.
- Refresh Codex and Claude Code context after compaction and register Antigravity's task rule with its activation metadata. Reapply the client setup after updating.
- Known limits include incomplete session telemetry, possible extra tool calls, an incomplete Claude Code live check and a denied Antigravity lookup during testing.

## [0.4.0] - 2026-12-12

- Add versioned task cards, revision checks, read-only task lookup, scoped short follow-ups, dormant and archived views, and retryable unverified outcome notes.
- Add optional local retrieval on Windows x64 with MiniLM, E5 Base, BGE-M3 and two compatibility models. Match explicit project constraints, review uncertain candidates and recover local evidence when inference is unavailable.
- Add the trilingual dashboard, first-run guide, timeline, estimated context savings, model progress and localized recovery actions.
- Preserve old task checkpoints and model directories. Reject invalid client selections and require Node.js 22.16+ on the 22.x line or Node.js 24+.
- Add localized quick starts in 28 more locales alongside the English, Simplified Chinese and Japanese manuals.
- See the [English, Simplified Chinese and Japanese release notes](docs/RELEASE-v0.4.0.md) for upgrade steps, validation scope and limitations.

## [0.3.4] - 2026-12-11

- Manual updates check for incoming changes first. When an update is available, local edits and untracked files are saved in a recoverable Git backup before a fast-forward upgrade.
- The settings panel displays the backup reference. Unattended updates still skip modified checkouts, and concurrent updates are serialized.

## [0.3.3] - 2026-12-11

- Let the update CLI drain pending work before exiting on Windows.
- Check parsed client settings in doctor and quote hook paths for Claude Code and Antigravity.
- Report missing explicitly selected configurations.
- Add read-only MCP search for indexed legacy history, with filters for record type and IDs.

## [0.3.2] - 2026-12-11

- Preserve UTF-8 input and output for Windows DPAPI credential storage.
- Keep the selected configuration when launching background update checks and automatic updates.
- Hide Windows console windows for Git and npm subprocesses during updates.
- Resolve the installed configuration for doctor and quote Windows Codex hook arguments.

## [0.3.1] - 2026-12-09

### Added
- **Auto-Update Engine (`src/updater/service.ts`)**:
  - Checks GitHub Releases (`releases/latest`) with automatic fallback to repository tags (`tags`), semver comparison (including prerelease tags), and local cache (`update-state.json`).
  - Safe `applyUpdate` with clean working-tree verification, `git pull --ff-only`, conditional `npm install` (only when `package.json` or `package-lock.json` changed), `npm run build`, and automatic `git reset --hard` rollback on failure.
- **CLI & MCP Entrypoints**:
  - Added `npm run update` / `npm run update:check` / `crossmem-update` (`src/cli/update.ts`).
  - Added `check_update` MCP tool and `checkUpdate` / `applyUpdate` UI actions.
- **Zero-Blocking SessionStart Check & Visual Settings Card**:
  - `SessionStart` hook reads local `update-state.json` with zero network blocking, refreshes expired cache in a detached background process, and optionally triggers background auto-apply when `update.autoApply` is enabled on a clean git workspace.
  - Added **Version & Auto-Update** card in the trilingual (`中文` / `EN` / `日本語`) Settings Center.

## [0.3.0] - 2026-12-09

### Added
- **Dual-Mode Visual Settings Center (MCP App + Local Web UI)**:
  - **Standard MCP App (`ui://crossmem/settings.html`)**: Embedded sidebar & global view (`open_crossmem_settings`) for Antigravity and `SEP-1865`-compatible clients, backed by an app-only `crossmem_ui_action` tool (`visibility: ['app']`) so secrets never enter model context.
  - **Local Web Settings Center (`npm run ui` / `crossmem-ui`)**: Loopback `127.0.0.1` server with per-session CSRF token protection for Codex, Claude Code, and Antigravity.
  - **Trilingual UI (`中文` / `EN` / `日本語`)**: Instant top-bar language switcher with automatic locale detection.
  - **Live Draft Testing & Local Secret Encryption**: Test unsaved Supabase / Cold Archive drafts directly from the UI and encrypt tokens locally via `SecretStore`.
- **Brand Logo, Visual README & One-Click Installers**:
  - **Standard Logo & Visual Preview**: Added `assets/logo.svg` (closed three-node ring) and 5 high-res SVG architecture/UI preview cards in `docs/images/` across trilingual READMEs.
  - **AI Agent & PowerShell 5.1 Installers**: Added `docs/INSTALL_AGENT.md` for autonomous agent installation, `install.ps1` (Windows PowerShell 5.1 compatible), and `install.sh` (macOS/Linux).

## [0.2.0] - 2026-12-09

### Added
- **One-Command Cross-Client Installer (`npm run setup` / `crossmem-setup`)**: Automatically creates the two-zone Obsidian vault layout, initializes `config.json`, builds the local SQLite FTS5 index, and safely configures **Antigravity**, **Claude Code**, and **Codex** with `.bak` backups and idempotent config merging.
- **Environment & Plugin Diagnostics (`npm run doctor`)**: Verifies Node.js version, build artifacts, `config.json`, FTS5 index, and client plugin wiring.
- **Isolated Installer Tests**: Added `tests/setup-cli.test.ts` covering three-client setup, non-destructive settings merge, idempotency, and `runDoctor`.

## [0.1.0] - 2026-12-09

### Added
- **Local-First Three-Tier Storage**: Obsidian-compatible Markdown vault + built-in `node:sqlite` FTS5 search index + distilled cross-client session memory (`session-memories.db`) + compressed conversation snapshot (`conv-turns.jsonl.gz`).
- **20 MCP Tools**: Knowledge search & offline history search, note CRUD with pre-edit backup, verification & quiz generation, cross-session memory & project-scoped handoffs, index rebuild, ZIP snapshot import, allowlisted Supabase sync, and direct cloud-drive cold archive (`Google Drive API v3`, `WebDAV`, `S3/R2`, and local fallback).
- **Three-Client Lifecycle Hooks**: Zero-daemon `SessionStart`, `PreInvocation`/`UserPromptSubmit`, and `Stop` hooks for Antigravity, Claude Code, and Codex with automatic secret redaction.
- **Open-Source Packaging**: MIT License, trilingual documentation (`English` / `简体中文` / `日本語`), sanitized example templates, and automated privacy gate tests.
