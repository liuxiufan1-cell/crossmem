# CrossMem — AI Agent Autonomous Installation Guide

This document is designed to be read directly by an AI coding agent (**Antigravity**, **Claude Code**, or **Codex**) when a user asks it to install CrossMem automatically.

---

## Rules for the Agent

1. **Never overwrite user data**: Do not delete or overwrite existing Obsidian notes, `config.json`, or existing client plugins. Always let `setup.js` merge configs and create `.bak` backups.
2. **Respect shell syntax**:
   - On **Windows PowerShell 5.1**: Do **NOT** use `&&` or `||`. Use `;` and check `$LASTEXITCODE`.
   - On **macOS / Linux bash**: Standard `&&` is fine.
3. **Confirm paths when unclear**:
   - Default install directory: `~/.crossmem/app`
   - Default Obsidian vault: `~/.crossmem/vault` (ask the user if they already have an existing Obsidian vault they want to connect instead)
   - Default state directory: `~/.crossmem/state`

---

## Step-by-Step Procedure

### Step 1: Check Prerequisites
Run:
- `node -v` → Must be **`22.x >= 22.16.0 or >= 24.0.0`**. If missing or older, stop and ask the user to install Node.js LTS from `https://nodejs.org/`.
- `git --version` → Must exist. If missing, stop and ask the user to install Git from `https://git-scm.com/`.

### Step 2: Choose the source

For the release ZIP, extract the source into a new folder and skip all Git steps. For upgrades, preserve the existing vault and state paths and back them up first. On Windows, model setup is optional and requires x64, npm and curl.exe. Basic search works without it.

### Public Git installs only
- Target repo: `https://github.com/liuxiufan1-cell/crossmem.git`
- If `<installDir>/.git` does not exist:
  `git clone --depth 1 https://github.com/liuxiufan1-cell/crossmem.git "<installDir>"`
- If it already exists:
  `git -C "<installDir>" pull --ff-only`

### Step 3: Install & Build
Inside `<installDir>`:
1. `npm ci`
2. `npm run build`

Verify that `dist/src/mcp/server.js`, `dist/src/hooks/runner.js`, `dist/src/cli/setup.js`, and `dist/ui/settings.html` were created.

### Step 4: Run One-Command Setup
Run inside `<installDir>`:
```text
node dist/src/cli/setup.js --vault "<vaultDir>" --state "<stateDir>" --clients antigravity,claude,codex
```
Specify only requested clients. Valid identifiers are `antigravity`, `claude`, `codex` and `hermes`. For Claude Desktop verify the Code tab independently of chat connectors. Never infer successful login from a manifest check.

### Step 5: Verify with Doctor
Run inside `<installDir>`:
```text
node dist/src/cli/setup.js --doctor --state "<stateDir>"
```

### Step 6: Report to the User
Report clearly in the user's language:
1. Where CrossMem was installed (`<installDir>`), where the Obsidian vault & `config.json` live, and which clients were configured.
2. Summary of `doctor` checks (`PASS` / `WARN` / `FAIL`).
3. Remind the user to **restart** their AI client(s), and tell them they can open the trilingual visual settings center anytime via:
   - **Antigravity**: Sidebar / `+` menu → **CrossMem Settings**
   - **Browser (all clients)**: `cd "<installDir>"` → `npm run ui`
