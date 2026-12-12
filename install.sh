#!/usr/bin/env bash
set -euo pipefail

INSTALL_DIR="${CROSSMEM_INSTALL_DIR:-$HOME/.crossmem/app}"
VAULT_DIR="${CROSSMEM_VAULT_DIR:-$HOME/.crossmem/vault}"
STATE_DIR="${CROSSMEM_STATE_DIR:-$HOME/.crossmem/state}"
CLIENTS="${CROSSMEM_CLIENTS:-antigravity,claude,codex}"
REPO_URL="${CROSSMEM_REPO_URL:-https://github.com/liuxiufan1-cell/crossmem.git}"

fail() {
  echo "[CrossMem] ERROR: $1" >&2
  exit 1
}

echo "[CrossMem] Checking prerequisites (Git & Node.js 22.16+ (22.x) or >=24.0.0)..."
command -v git >/dev/null 2>&1 || fail "Git is not installed. Install from https://git-scm.com/"
command -v node >/dev/null 2>&1 || fail "Node.js 22.16+ (22.x) or >=24.0.0 is required. Install from https://nodejs.org/"

NODE_VER="$(node -v | sed 's/^[vV]//')"
MAJOR="$(echo "$NODE_VER" | cut -d. -f1)"
MINOR="$(echo "$NODE_VER" | cut -d. -f2)"
if [ "$MAJOR" -lt 22 ] || [ "$MAJOR" -eq 23 ] || { [ "$MAJOR" -eq 22 ] && [ "$MINOR" -lt 16 ]; }; then
  fail "Node.js 22.16+ (22.x) or >=24.0.0 is required (found v$NODE_VER). Upgrade at https://nodejs.org/"
fi
echo "[CrossMem] Found Git & Node.js v$NODE_VER"

mkdir -p "$(dirname "$INSTALL_DIR")"
if [ -d "$INSTALL_DIR/.git" ]; then
  echo "[CrossMem] Updating existing repository at $INSTALL_DIR ..."
  git -C "$INSTALL_DIR" pull --ff-only
else
  echo "[CrossMem] Cloning CrossMem into $INSTALL_DIR ..."
  git clone --depth 1 "$REPO_URL" "$INSTALL_DIR"
fi

cd "$INSTALL_DIR"
echo "[CrossMem] Installing npm dependencies..."
npm install
echo "[CrossMem] Building CrossMem & single-file UI..."
npm run build
echo "[CrossMem] Configuring vault, index, and clients ($CLIENTS)..."
node dist/src/cli/setup.js --vault "$VAULT_DIR" --state "$STATE_DIR" --clients "$CLIENTS"
echo "[CrossMem] Running diagnostics (doctor)..."
node dist/src/cli/setup.js --doctor --state "$STATE_DIR" || true

echo ""
echo "[CrossMem] Installation complete!"
echo "  1. Restart Antigravity / Claude Code / Codex completely."
echo "  2. Launch the visual settings center anytime: cd \"$INSTALL_DIR\" && npm run ui"
