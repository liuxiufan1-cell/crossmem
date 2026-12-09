import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const entry = resolve('ui/settings-entry.ts');
const outHtml = resolve('dist/ui/settings.html');

const bundled = await build({
  entryPoints: [entry],
  bundle: true,
  write: false,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  charset: 'utf8',
  minify: true,
});

const jsCode = bundled.outputFiles[0]?.text ?? '';

const icon = {
  logo: '<svg viewBox="0 0 128 128" fill="none"><circle cx="64" cy="64" r="38" stroke="currentColor" stroke-width="8"/><path d="M64 26 L64 50 M31 83 L52 70 M97 83 L76 70" stroke="currentColor" stroke-width="6" stroke-linecap="round"/><circle cx="64" cy="26" r="9" fill="currentColor"/><circle cx="31" cy="83" r="9" fill="currentColor"/><circle cx="97" cy="83" r="9" fill="currentColor"/><circle cx="64" cy="64" r="13" fill="#fff"/></svg>',
  vault: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  index: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
  cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5"/><path d="M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/></svg>',
  archive: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/></svg>',
  clients: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
  pulse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>',
  save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/></svg>',
  plug: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0V8zM12 18v4"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
};

const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>CrossMem Settings Center</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: var(--color-background-primary, #0b0f14);
      --surface: var(--color-background-secondary, #121820);
      --surface-2: var(--color-background-tertiary, #0e1319);
      --fg: var(--color-text-primary, #e6edf3);
      --fg-2: var(--color-text-secondary, #8b98a7);
      --fg-3: var(--color-text-tertiary, #5d6b7a);
      --line: var(--color-border-primary, rgba(148, 163, 184, 0.14));
      --line-strong: var(--color-border-secondary, rgba(148, 163, 184, 0.26));
      --accent: #7c6cf6;
      --accent-2: #38bdf8;
      --accent-soft: rgba(124, 108, 246, 0.14);
      --ok: #34d399;
      --ok-soft: rgba(52, 211, 153, 0.12);
      --warn: #fbbf24;
      --warn-soft: rgba(251, 191, 36, 0.12);
      --err: #f87171;
      --err-soft: rgba(248, 113, 113, 0.12);
      --radius: 14px;
      --shadow: 0 1px 0 rgba(255,255,255,0.03) inset, 0 8px 28px rgba(0,0,0,0.28);
      --font: var(--font-sans, "Inter", "Segoe UI", system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif);
      --mono: ui-monospace, "Cascadia Code", "JetBrains Mono", Consolas, monospace;
    }
    @media (prefers-color-scheme: light) {
      :root {
        color-scheme: light;
        --bg: var(--color-background-primary, #f6f7fb);
        --surface: var(--color-background-secondary, #ffffff);
        --surface-2: var(--color-background-tertiary, #f1f3f8);
        --fg: var(--color-text-primary, #141a23);
        --fg-2: var(--color-text-secondary, #5a6675);
        --fg-3: var(--color-text-tertiary, #8a95a3);
        --line: var(--color-border-primary, rgba(15, 23, 42, 0.08));
        --line-strong: var(--color-border-secondary, rgba(15, 23, 42, 0.16));
        --shadow: 0 1px 2px rgba(15,23,42,0.04), 0 8px 24px rgba(15,23,42,0.06);
      }
    }
    * { box-sizing: border-box; }
    html, body { margin: 0; }
    body {
      background:
        radial-gradient(900px 420px at 10% -10%, rgba(124,108,246,0.12), transparent 60%),
        radial-gradient(700px 360px at 110% 0%, rgba(56,189,248,0.10), transparent 60%),
        var(--bg);
      color: var(--fg);
      font-family: var(--font);
      font-size: 13px;
      line-height: 1.55;
      -webkit-font-smoothing: antialiased;
      min-height: 100vh;
    }
    svg { width: 16px; height: 16px; flex: none; }
    .shell { max-width: 1080px; margin: 0 auto; padding: 22px 20px 80px; display: grid; gap: 18px; }

    /* Hero */
    .hero {
      position: relative; overflow: hidden;
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px;
      padding: 20px 22px; border-radius: 18px;
      border: 1px solid var(--line);
      background: linear-gradient(135deg, rgba(124,108,246,0.16), rgba(56,189,248,0.08) 55%, transparent), var(--surface);
      box-shadow: var(--shadow);
    }
    .brand { display: flex; align-items: center; gap: 14px; min-width: 0; }
    .logo {
      width: 44px; height: 44px; border-radius: 12px; display: grid; place-items: center; color: #fff;
      background: linear-gradient(135deg, var(--accent), var(--accent-2));
      box-shadow: 0 6px 20px rgba(124,108,246,0.35);
    }
    .logo svg { width: 22px; height: 22px; }
    .brand h1 { margin: 0; font-size: 18px; font-weight: 700; letter-spacing: -0.01em; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .brand .path { margin-top: 3px; font-family: var(--mono); font-size: 11.5px; color: var(--fg-3); word-break: break-all; }
    .mode-pill {
      font-size: 11px; font-weight: 600; padding: 3px 10px; border-radius: 999px;
      color: var(--accent); background: var(--accent-soft); border: 1px solid rgba(124,108,246,0.3);
    }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; }

    /* Buttons */
    button {
      display: inline-flex; align-items: center; gap: 7px;
      padding: 8px 14px; border-radius: 10px; border: 1px solid var(--line-strong);
      background: var(--surface-2); color: var(--fg); font: inherit; font-size: 12.5px; font-weight: 600;
      cursor: pointer; transition: transform .12s ease, background .15s ease, border-color .15s ease, box-shadow .15s ease;
    }
    button:hover { border-color: var(--accent); background: var(--accent-soft); }
    button:active { transform: translateY(1px); }
    button.primary {
      color: #fff; border-color: transparent;
      background: linear-gradient(135deg, var(--accent), #6366f1);
      box-shadow: 0 6px 18px rgba(124,108,246,0.35);
    }
    button.primary:hover { filter: brightness(1.08); background: linear-gradient(135deg, var(--accent), #6366f1); }
    button.ghost { background: transparent; }
    button:disabled { opacity: .5; cursor: progress; transform: none; }

    /* Stat cards */
    .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
    .stat {
      display: flex; align-items: center; gap: 12px; padding: 14px 16px; border-radius: var(--radius);
      border: 1px solid var(--line); background: var(--surface); box-shadow: var(--shadow);
    }
    .stat-icon {
      width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center;
      background: var(--accent-soft); color: var(--accent);
    }
    .stat-icon.c2 { background: rgba(56,189,248,0.12); color: var(--accent-2); }
    .stat-icon.c3 { background: var(--ok-soft); color: var(--ok); }
    .stat-icon.c4 { background: var(--warn-soft); color: var(--warn); }
    .stat-label { font-size: 11.5px; color: var(--fg-2); margin-bottom: 4px; }

    /* Badge */
    .badge {
      display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px;
      font-size: 11.5px; font-weight: 600; color: var(--fg-2);
      background: var(--surface-2); border: 1px solid var(--line);
      white-space: nowrap;
    }
    .badge::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: currentColor; opacity: .85; }
    .badge.ok { color: var(--ok); background: var(--ok-soft); border-color: rgba(52,211,153,0.28); }
    .badge.warn { color: var(--warn); background: var(--warn-soft); border-color: rgba(251,191,36,0.28); }
    .badge.err { color: var(--err); background: var(--err-soft); border-color: rgba(248,113,113,0.28); }

    /* Layout with nav */
    .layout { display: grid; grid-template-columns: 200px 1fr; gap: 18px; align-items: start; }
    .nav {
      position: sticky; top: 16px; display: grid; gap: 4px; padding: 10px;
      border-radius: var(--radius); border: 1px solid var(--line); background: var(--surface); box-shadow: var(--shadow);
    }
    .nav a {
      display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: 9px;
      color: var(--fg-2); text-decoration: none; font-weight: 600; font-size: 12.5px;
      transition: background .15s ease, color .15s ease;
    }
    .nav a:hover { background: var(--accent-soft); color: var(--fg); }
    .nav a .num {
      width: 20px; height: 20px; border-radius: 6px; display: grid; place-items: center; font-size: 11px;
      background: var(--surface-2); border: 1px solid var(--line); color: var(--fg-3);
    }
    .main { display: grid; gap: 16px; min-width: 0; }

    /* Cards */
    .card {
      border-radius: var(--radius); border: 1px solid var(--line); background: var(--surface);
      box-shadow: var(--shadow); overflow: hidden; scroll-margin-top: 16px;
    }
    .card-head {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
      padding: 14px 18px; border-bottom: 1px solid var(--line);
      background: linear-gradient(180deg, rgba(255,255,255,0.02), transparent);
    }
    .card-title { display: flex; align-items: center; gap: 10px; }
    .card-title .ico {
      width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center;
      background: var(--accent-soft); color: var(--accent);
    }
    .card-title h2 { margin: 0; font-size: 14px; font-weight: 700; }
    .card-title p { margin: 1px 0 0; font-size: 11.5px; color: var(--fg-3); }
    .card-body { padding: 16px 18px 18px; display: grid; gap: 14px; }
    .sub { font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--fg-3); margin-top: 2px; }
    .zone {
      display: grid; gap: 12px; padding: 14px; border-radius: 12px;
      background: var(--surface-2); border: 1px dashed var(--line-strong);
    }
    .zone-title { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 12.5px; }
    .zone-title .dot { width: 8px; height: 8px; border-radius: 50%; }

    /* Fields */
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 12px; }
    label { display: grid; gap: 6px; font-size: 12px; font-weight: 600; color: var(--fg-2); }
    label .hint { font-weight: 400; color: var(--fg-3); font-size: 11px; }
    input[type="text"], input[type="password"], input[type="number"], select {
      width: 100%; padding: 9px 11px; border-radius: 9px;
      border: 1px solid var(--line-strong); background: var(--surface-2); color: var(--fg);
      font: inherit; font-size: 12.5px; outline: none;
      transition: border-color .15s ease, box-shadow .15s ease, background .15s ease;
    }
    input[type="text"], input[type="password"], input[type="number"] { font-family: var(--mono); font-size: 12px; }
    input:focus, select:focus { border-color: var(--accent); box-shadow: 0 0 0 3px rgba(124,108,246,0.18); }
    select {
      appearance: none; -webkit-appearance: none; padding-right: 32px; cursor: pointer;
      background-image: linear-gradient(45deg, transparent 50%, var(--fg-2) 50%), linear-gradient(135deg, var(--fg-2) 50%, transparent 50%);
      background-position: calc(100% - 16px) 50%, calc(100% - 11px) 50%;
      background-size: 5px 5px; background-repeat: no-repeat;
    }
    select option {
      background-color: var(--surface);
      color: var(--fg);
    }
    .inline-status {
      display: none; padding: 9px 12px; border-radius: 9px; font-size: 12px; font-weight: 600;
      border: 1px solid var(--line); background: var(--surface-2); color: var(--fg-2); word-break: break-word;
    }
    .inline-status.show { display: block; }
    .inline-status.ok { color: var(--ok); background: var(--ok-soft); border-color: rgba(52,211,153,0.3); }
    .inline-status.err { color: var(--err); background: var(--err-soft); border-color: rgba(248,113,113,0.35); }
    .dirty-pill {
      display: none; font-size: 11px; font-weight: 600; padding: 3px 9px; border-radius: 999px;
      color: var(--warn); background: var(--warn-soft); border: 1px solid rgba(251,191,36,0.35);
    }
    .dirty-pill.show { display: inline-flex; align-items: center; }
    .lang-switch {
      display: inline-flex; padding: 3px; border-radius: 10px;
      background: var(--surface-2); border: 1px solid var(--line-strong); gap: 2px;
    }
    .lang-btn {
      padding: 4px 10px; border-radius: 7px; border: none; background: transparent;
      color: var(--fg-2); font-size: 11.5px; font-weight: 600; cursor: pointer;
    }
    .lang-btn:hover { background: var(--accent-soft); color: var(--fg); }
    .lang-btn.active {
      background: var(--accent); color: #fff; box-shadow: 0 2px 8px rgba(124,108,246,0.35);
    }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .secret-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .secret-row input { flex: 1 1 200px; }
    .note {
      display: flex; gap: 8px; align-items: flex-start; padding: 10px 12px; border-radius: 10px;
      font-size: 11.5px; color: var(--fg-2); background: var(--accent-soft); border: 1px solid rgba(124,108,246,0.22);
    }
    .note svg { color: var(--accent); margin-top: 1px; }

    /* Client chips */
    .chips { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; }
    .chip {
      position: relative; display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 12px;
      border: 1px solid var(--line-strong); background: var(--surface-2); cursor: pointer; color: var(--fg); font-weight: 600;
      transition: border-color .15s ease, background .15s ease;
    }
    .chip:hover { border-color: var(--accent); }
    .chip input { appearance: none; -webkit-appearance: none; width: 18px; height: 18px; margin: 0; border-radius: 6px; border: 1.5px solid var(--line-strong); display: grid; place-items: center; cursor: pointer; flex: none; }
    .chip input:checked { background: linear-gradient(135deg, var(--accent), #6366f1); border-color: transparent; }
    .chip input:checked::after { content: ""; width: 5px; height: 9px; border: solid #fff; border-width: 0 2px 2px 0; transform: rotate(45deg) translate(-1px, -1px); }
    .chip:has(input:checked) { border-color: rgba(124,108,246,0.55); background: var(--accent-soft); }
    .chip small { display: block; font-weight: 400; color: var(--fg-3); font-size: 11px; }

    /* Doctor */
    .doc-list { display: grid; gap: 6px; }
    .doc-row {
      display: grid; grid-template-columns: 72px 190px 1fr; align-items: center; gap: 10px;
      padding: 9px 12px; border-radius: 10px; background: var(--surface-2); border: 1px solid var(--line); font-size: 12px;
    }
    .doc-row .badge { justify-content: center; }
    .muted { color: var(--fg-3); font-size: 11.5px; font-family: var(--mono); word-break: break-all; }
    .empty { color: var(--fg-3); font-size: 12px; padding: 6px 2px; }

    /* Toast */
    .toast {
      position: fixed; right: 20px; bottom: 20px; z-index: 50; max-width: min(460px, calc(100vw - 40px));
      display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-radius: 12px;
      font-size: 12.5px; font-weight: 600; color: var(--fg);
      background: var(--surface); border: 1px solid var(--line-strong);
      box-shadow: 0 16px 40px rgba(0,0,0,0.35);
      opacity: 0; transform: translateY(12px); pointer-events: none;
      transition: opacity .2s ease, transform .2s ease;
      word-break: break-word;
    }
    .toast::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--accent); flex: none; }
    .toast.show { opacity: 1; transform: translateY(0); pointer-events: auto; }
    .toast.ok { border-color: rgba(52,211,153,0.4); }
    .toast.ok::before { background: var(--ok); }
    .toast.err { border-color: rgba(248,113,113,0.45); }
    .toast.err::before { background: var(--err); }

    .footer { text-align: center; color: var(--fg-3); font-size: 11.5px; }

    @media (max-width: 760px) {
      .layout { grid-template-columns: 1fr; }
      .nav { position: static; grid-template-columns: repeat(2, 1fr); }
      .doc-row { grid-template-columns: 72px 1fr; }
      .doc-row .muted { grid-column: 1 / -1; }
    }
  </style>
</head>
<body>
  <div class="shell">
    <header class="hero">
      <div class="brand">
        <div class="logo">${icon.logo}</div>
        <div>
          <h1><span data-i18n="heroTitle">CrossMem 设置中心</span> <span id="modeTag" class="mode-pill" data-i18n="modeInit">初始化中…</span> <span id="dirtyBadge" class="dirty-pill" data-i18n="dirtyBadge">有未保存修改</span></h1>
          <div id="configPathLabel" class="path"></div>
        </div>
      </div>
      <div class="actions">
        <div id="langSwitch" class="lang-switch" role="group" aria-label="Language">
          <button type="button" class="lang-btn" data-lang="zh">中文</button>
          <button type="button" class="lang-btn" data-lang="en">EN</button>
          <button type="button" class="lang-btn" data-lang="ja">日本語</button>
        </div>
        <button id="btnDoctor" type="button" class="ghost">${icon.pulse}<span data-i18n="btnDoctor">一键体检</span></button>
        <button id="btnRebuildIndex" type="button">${icon.refresh}<span data-i18n="btnRebuild">重建索引</span></button>
        <button id="btnSaveConfig" type="button" class="primary">${icon.save}<span data-i18n="btnSave">保存配置</span></button>
      </div>
    </header>

    <section class="stats">
      <div class="stat"><div class="stat-icon">${icon.vault}</div><div><div class="stat-label" data-i18n="statVault">Obsidian 知识库</div><span id="badgeVault" class="badge" data-i18n="checking">检测中</span></div></div>
      <div class="stat"><div class="stat-icon c2">${icon.index}</div><div><div class="stat-label" data-i18n="statIndex">本地全文索引</div><span id="badgeIndex" class="badge" data-i18n="checking">检测中</span></div></div>
      <div class="stat"><div class="stat-icon c3">${icon.cloud}</div><div><div class="stat-label" data-i18n="statCloud">云端数据库</div><span id="badgeCloud" class="badge" data-i18n="checking">检测中</span></div></div>
      <div class="stat"><div class="stat-icon c4">${icon.archive}</div><div><div class="stat-label" data-i18n="statArchive">冷归档网盘</div><span id="badgeArchive" class="badge" data-i18n="checking">检测中</span></div></div>
    </section>

    <div class="layout">
      <nav class="nav">
        <a href="#sec-vault"><span class="num">1</span><span data-i18n="navVault">知识库路径</span></a>
        <a href="#sec-cloud"><span class="num">2</span><span data-i18n="navCloud">云端数据库</span></a>
        <a href="#sec-archive"><span class="num">3</span><span data-i18n="navArchive">冷归档网盘</span></a>
        <a href="#sec-clients"><span class="num">4</span><span data-i18n="navClients">客户端与诊断</span></a>
        <a href="#sec-update"><span class="num">5</span><span data-i18n="navUpdate">版本与更新</span></a>
      </nav>

      <main class="main">
        <section id="sec-vault" class="card">
          <div class="card-head">
            <div class="card-title">
              <div class="ico">${icon.vault}</div>
              <div><h2 data-i18n="secVaultTitle">Obsidian 知识库与双分区</h2><p data-i18n="secVaultDesc">本地热层：笔记正文、索引与会话记忆都在这台电脑上</p></div>
            </div>
          </div>
          <div class="card-body">
            <div class="grid">
              <label><span data-i18n="lblVaultDir">Obsidian 仓库目录</span> <span class="hint">vaultDir</span>
                <input id="vaultDir" type="text" placeholder="D:/CrossMem/vault" />
              </label>
              <label><span data-i18n="lblStateDir">运行状态与索引目录</span> <span class="hint">stateDir</span>
                <input id="stateDir" type="text" placeholder="D:/CrossMem/state" />
              </label>
              <label><span data-i18n="lblPreset">同义词预设</span> <span class="hint">preset</span>
                <select id="preset">
                  <option value="default" data-i18n="optPresetDefault">通用 default</option>
                  <option value="developer" data-i18n="optPresetDev">编程开发 developer</option>
                  <option value="language-learner" data-i18n="optPresetLang">语言学习 language-learner</option>
                </select>
              </label>
            </div>
            <div class="grid">
              <div class="zone">
                <div class="zone-title"><span class="dot" style="background:var(--accent)"></span><span data-i18n="zoneAiTitle">AI 专用区（可在 Obsidian 中折叠）</span></div>
                <label><span data-i18n="lblKnowledge">原子知识卡</span> <span class="hint">knowledge</span><input id="layoutKnowledge" type="text" /></label>
                <label><span data-i18n="lblInbox">待整理收件箱</span> <span class="hint">inbox</span><input id="layoutInbox" type="text" /></label>
              </div>
              <div class="zone">
                <div class="zone-title"><span class="dot" style="background:var(--ok)"></span><span data-i18n="zoneHumanTitle">我的空间（人类阅读与书写）</span></div>
                <label><span data-i18n="lblHandbooks">领域总结手册</span> <span class="hint">handbooks</span><input id="layoutHandbooks" type="text" /></label>
                <label><span data-i18n="lblNotes">我的笔记</span> <span class="hint">notes</span><input id="layoutNotes" type="text" /></label>
                <div class="grid">
                  <label><span data-i18n="lblProjects">项目档案</span> <span class="hint">projects</span><input id="layoutProjects" type="text" /></label>
                  <label><span data-i18n="lblStudy">学习追踪</span> <span class="hint">study</span><input id="layoutStudy" type="text" /></label>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="sec-cloud" class="card">
          <div class="card-head">
            <div class="card-title">
              <div class="ico">${icon.cloud}</div>
              <div><h2 data-i18n="secCloudTitle">云端数据库</h2><p data-i18n="secCloudDesc">温层（可选）：只同步精炼知识卡与调用统计</p></div>
            </div>
            <button id="btnTestCloud" type="button">${icon.plug}<span data-i18n="btnTestConn">测试连接</span></button>
          </div>
          <div class="card-body">
            <div class="grid">
              <label><span data-i18n="lblProvider">提供方</span>
                <select id="cloudProvider">
                  <option value="none" data-i18n="optCloudNone">关闭 · 纯本地运行</option>
                  <option value="supabase" data-i18n="optCloudSupabase">Supabase</option>
                </select>
              </label>
            </div>
            <div id="cloudFields" class="grid" style="display:none;">
              <label>Project URL<input id="cloudUrl" type="text" placeholder="https://your-project.supabase.co" /></label>
              <label>Publishable Key<input id="cloudPublishableKey" type="text" /></label>
              <label><span data-i18n="lblSecretName">令牌名称</span> <span class="hint">secretName</span><input id="cloudSecretName" type="text" value="cloud_token" /></label>
              <label><span data-i18n="lblCloudToken">运行令牌</span> <span class="hint" data-i18n="hintSecretLocal">加密写入本机，永不回显</span>
                <div class="secret-row">
                  <input id="cloudSecretValue" type="password" data-i18n-placeholder="phCloudToken" placeholder="输入新令牌以更新" autocomplete="off" />
                  <button id="btnSaveCloudSecret" type="button">${icon.lock}<span data-i18n="btnEncryptSave">加密保存</span></button>
                </div>
                <span id="badgeCloudSecret" class="badge" data-i18n="unknown">未知</span>
              </label>
            </div>
            <div class="note">${icon.lock}<span data-i18n="cloudSecurityNote">令牌通过系统级加密（Windows DPAPI）只保存在本机，界面与 AI 模型都读不到明文。</span></div>
            <div id="cloudTestResult" class="inline-status"></div>
          </div>
        </section>

        <section id="sec-archive" class="card">
          <div class="card-head">
            <div class="card-title">
              <div class="ico">${icon.archive}</div>
              <div><h2 data-i18n="secArchiveTitle">冷归档网盘</h2><p data-i18n="secArchiveDesc">冷层（可选）：原始导出大包与全库冷备，SHA-256 校验</p></div>
            </div>
            <button id="btnTestArchive" type="button">${icon.plug}<span data-i18n="btnTestConn">测试连接</span></button>
          </div>
          <div class="card-body">
            <div class="grid">
              <label><span data-i18n="lblArchiveMethod">归档方式</span>
                <select id="archiveProvider">
                  <option value="none" data-i18n="optArchiveNone">关闭</option>
                  <option value="local" data-i18n="optArchiveLocal">本地目录 / 同步盘目录</option>
                  <option value="google-drive" data-i18n="optArchiveGdrive">Google Drive</option>
                  <option value="webdav" data-i18n="optArchiveWebdav">WebDAV（坚果云 / Nextcloud / NAS）</option>
                  <option value="s3" data-i18n="optArchiveS3">S3 / Cloudflare R2</option>
                </select>
              </label>
            </div>
            <div id="archiveLocalFields" class="grid" style="display:none;">
              <label><span data-i18n="lblLocalArchiveDir">本地归档目录</span> <span class="hint">localDir</span><input id="archiveLocalDir" type="text" /></label>
            </div>
            <div id="archiveGdriveFields" class="grid" style="display:none;">
              <label>Folder ID <span class="hint" data-i18n="lblOptional">可选</span><input id="gdriveFolderId" type="text" /></label>
              <label>Folder Name<input id="gdriveFolderName" type="text" /></label>
              <label><span data-i18n="lblGdriveJson">OAuth 凭据 JSON</span> <span class="hint" data-i18n="hintGdriveJson">client_id / refresh_token 等，加密存本机</span>
                <div class="secret-row">
                  <input id="gdriveSecretValue" type="password" data-i18n-placeholder="phGdriveJson" placeholder="粘贴 Google Drive OAuth JSON" autocomplete="off" />
                  <button id="btnSaveGdriveSecret" type="button">${icon.lock}<span data-i18n="btnEncryptSave">加密保存</span></button>
                </div>
                <span id="badgeGdriveSecret" class="badge" data-i18n="unknown">未知</span>
              </label>
            </div>
            <div id="archiveWebdavFields" class="grid" style="display:none;">
              <label>Base URL<input id="webdavBaseUrl" type="text" placeholder="https://dav.jianguoyun.com/dav/" /></label>
              <label>Remote Dir<input id="webdavRemoteDir" type="text" /></label>
              <label>Username<input id="webdavUsername" type="text" /></label>
              <label><span data-i18n="lblWebdavSecret">应用密码 / Secret</span> <span class="hint" data-i18n="hintLocalEncrypted">加密存本机</span>
                <div class="secret-row">
                  <input id="webdavSecretValue" type="password" data-i18n-placeholder="phWebdavSecret" placeholder="输入 WebDAV 密码" autocomplete="off" />
                  <button id="btnSaveWebdavSecret" type="button">${icon.lock}<span data-i18n="btnEncryptSave">加密保存</span></button>
                </div>
                <span id="badgeWebdavSecret" class="badge" data-i18n="unknown">未知</span>
              </label>
            </div>
            <div id="archiveS3Fields" class="grid" style="display:none;">
              <label>Endpoint<input id="s3Endpoint" type="text" placeholder="https://xxx.r2.cloudflarestorage.com" /></label>
              <label>Region<input id="s3Region" type="text" /></label>
              <label>Bucket<input id="s3Bucket" type="text" /></label>
              <label>Prefix<input id="s3Prefix" type="text" /></label>
              <label><span data-i18n="lblS3Secret">密钥对</span> <span class="hint" data-i18n="hintS3Secret">格式 accessKeyId:secretAccessKey</span>
                <div class="secret-row">
                  <input id="s3SecretValue" type="password" placeholder="accessKeyId:secretAccessKey" autocomplete="off" />
                  <button id="btnSaveS3Secret" type="button">${icon.lock}<span data-i18n="btnEncryptSave">加密保存</span></button>
                </div>
                <span id="badgeS3Secret" class="badge" data-i18n="unknown">未知</span>
              </label>
            </div>
            <div id="archiveTestResult" class="inline-status"></div>
          </div>
        </section>

        <section id="sec-clients" class="card">
          <div class="card-head">
            <div class="card-title">
              <div class="ico">${icon.clients}</div>
              <div><h2 data-i18n="secClientsTitle">客户端接入与环境诊断</h2><p data-i18n="secClientsDesc">一键写入插件配置，修改前自动保留 .bak 备份</p></div>
            </div>
            <button id="btnApplyClients" type="button" class="primary">${icon.plug}<span data-i18n="btnApplyClients">应用到所选客户端</span></button>
          </div>
          <div class="card-body">
            <div class="chips">
              <label class="chip"><input id="chkAntigravity" type="checkbox" checked /><span>Antigravity<small data-i18n="cliAgyDesc">侧边栏内嵌设置</small></span></label>
              <label class="chip"><input id="chkClaude" type="checkbox" checked /><span>Claude Code<small data-i18n="cliClaudeDesc">本地插件 + 钩子</small></span></label>
              <label class="chip"><input id="chkCodex" type="checkbox" checked /><span>Codex<small data-i18n="cliCodexDesc">本地插件 + 钩子</small></span></label>
            </div>
            <div class="sub" data-i18n="diagHeading">诊断结果</div>
            <div id="doctorList" class="doc-list"><div class="empty" data-i18n="diagEmpty">点击右上角「一键体检」查看详细结果</div></div>
          </div>
        </section>

        <section id="sec-update" class="card">
          <div class="card-head">
            <div class="card-title">
              <div class="ico">${icon.refresh}</div>
              <div><h2 data-i18n="secUpdateTitle">版本与自动更新</h2><p data-i18n="secUpdateDesc">通过 GitHub Releases 检测新版本，安全 fast-forward 更新与回滚保护</p></div>
            </div>
            <div class="row">
              <button id="btnCheckUpdate" type="button">${icon.refresh}<span data-i18n="btnCheckUpdate">检查更新</span></button>
              <button id="btnApplyUpdate" type="button" class="primary">${icon.save}<span data-i18n="btnApplyUpdate">立即更新</span></button>
            </div>
          </div>
          <div class="card-body">
            <div class="row">
              <span id="badgeVersion" class="badge">v0.3.1</span>
              <span id="badgeUpdateState" class="badge" data-i18n="checking">检测中</span>
              <a id="updateReleaseLink" href="#" target="_blank" rel="noopener noreferrer" style="display:none; font-size:12px; color:var(--accent-2); text-decoration:none; font-weight:600;" data-i18n="linkReleaseNotes">查看更新说明</a>
            </div>
            <div class="chips">
              <label class="chip"><input id="updateEnabled" type="checkbox" checked /><span><span data-i18n="lblUpdateEnabled">启用自动检查更新</span><small data-i18n="hintUpdateEnabled">会话启动时零阻塞检查新版本</small></span></label>
              <label class="chip"><input id="updateAutoApply" type="checkbox" /><span><span data-i18n="lblUpdateAutoApply">发现新版本时后台自动更新</span><small data-i18n="hintUpdateAutoApply">仅在干净 Git 工作区自动 fast-forward</small></span></label>
            </div>
            <div class="grid">
              <label><span data-i18n="lblUpdateInterval">检查间隔（小时）</span> <span class="hint">checkIntervalHours</span>
                <input id="updateIntervalHours" type="number" min="1" max="720" value="24" />
              </label>
              <label><span data-i18n="lblUpdateRepo">更新源仓库</span> <span class="hint">repo</span>
                <input id="updateRepo" type="text" value="liuxiufan1-cell/crossmem" />
              </label>
            </div>
            <div id="updateResult" class="inline-status"></div>
          </div>
        </section>

        <div class="footer" data-i18n="footer">CrossMem · Local-First 多端共享记忆 · 配置改动三端同时生效</div>
      </main>
    </div>
  </div>

  <div id="toast" class="toast"></div>
  <script>${jsCode}</script>
</body>
</html>
`;

mkdirSync(dirname(outHtml), { recursive: true });
writeFileSync(outHtml, html, 'utf8');
console.log(`Built single-file UI: ${outHtml} (${Buffer.byteLength(html, 'utf8')} bytes)`);
