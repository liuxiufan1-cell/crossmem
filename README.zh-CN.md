<div align="center">
  <img src="assets/logo.svg" width="76" height="76" alt="CrossMem Logo" />
  <h1>CrossMem</h1>
  <p><strong>本地优先的三端共享记忆与个人知识库插件</strong></p>
  <p>零常驻后台闭环、Obsidian 双分区管理、SQLite FTS5 + 中文短词召回、三语双栖可视化设置中心、可选 Supabase 同步与直连网盘冷归档</p>
  <p>v0.3.3 | MIT License | Antigravity / Claude Code / Codex | Node.js &gt;= 22.5 | Windows / macOS / Linux</p>
  <p><a href="README.md">English</a> | <strong>简体中文</strong> | <a href="README.ja.md">日本語</a></p>
  <p>
    <a href="#界面预览">界面预览</a> |
    <a href="#核心功能">核心功能</a> |
    <a href="#一键安装">一键安装</a> |
    <a href="#工具速查">20 个工具</a> |
    <a href="#排错指南">排错 FAQ</a> |
    <a href="#安全与协议">安全与协议</a>
  </p>
</div>

<p align="center">
  <img src="docs/images/hero-settings.svg" alt="CrossMem 三语可视化设置中心" width="100%" />
</p>

> 本地优先、零 Python 依赖。所有 Markdown 笔记、全文索引与精简会话记忆都留在你自己的电脑上——在 **Antigravity**、**Claude Code** 和 **Codex** 之间随时切换，绝不失忆。

---

<h2 id="界面预览">界面与架构预览</h2>

<table>
  <tr>
    <th width="50%">三阶渐进式存储架构</th>
    <th width="50%">零后台三端自动记忆闭环</th>
  </tr>
  <tr>
    <td>
      <img src="docs/images/card-architecture.svg" alt="三阶渐进式存储架构" width="100%" />
      <p>热层 100% 留在本机（Obsidian + SQLite FTS5）；可选 Supabase 温层只存精炼知识卡与调用统计；冷层支持将原始导出大包归档至 Google Drive、WebDAV 或 S3/R2。</p>
    </td>
    <td>
      <img src="docs/images/card-lifecycle.svg" alt="零后台三端自动记忆闭环" width="100%" />
      <p>通过 <code>SessionStart</code>、<code>PreInvocation</code> 与 <code>Stop</code> 钩子在每轮对话自动脱敏提取结论并注入背景，三端实时互通，无常驻后台进程。</p>
    </td>
  </tr>
  <tr>
    <th>Obsidian 双分区清爽结构</th>
    <th>双栖设置中心与一键安装</th>
  </tr>
  <tr>
    <td>
      <img src="docs/images/card-two-zone.svg" alt="Obsidian 双分区结构" width="100%" />
      <p>将 <code>00_AI知识库/</code>（折叠交给 AI 全权读写）与 <code>01_我的空间/</code>（精简领域手册与个人手写笔记，检索权重更高）彻底分离。</p>
    </td>
    <td>
      <img src="docs/images/card-clients.svg" alt="三端接入与一键安装" width="100%" />
      <p>Antigravity 侧边栏原生内嵌 MCP App 设置中心，Claude Code / Codex 随时用 <code>npm run ui</code> 打开同一套三语设置页，共享同一份加密配置。</p>
    </td>
  </tr>
</table>

---

<h2 id="核心功能">已实现的完整功能</h2>

1. **三端无感自动记忆闭环（无常驻后台进程）**
   - `SessionStart`：自动识别当前项目（新项目自动建档），注入近期精简记忆与跨端接力棒。
   - `PreInvocation / UserPromptSubmit`：自动去重并检索本地知识卡与历史精简记忆，无需每次手动提醒。
   - `Stop`：每轮对话结束后自动过滤私钥/Token，提炼目的、结论与涉及文件存入共享 `session-memories.db`。
2. **Obsidian 双分区知识库管理与防误改**
   - 支持 `已核验 &gt; 总结手册 &gt; 未核验` 可信度排序并隔离 `archived` 过时笔记；每次 `write_note` 前自动留存快照备份并刷新索引。
3. **双栖三语可视化设置中心（`中文` / `EN` / `日本語`）**
   - 在 Antigravity 内通过官方 MCP App（`ui://crossmem/settings.html`）侧边栏打开，或通过 `npm run ui` 在本机浏览器打开（`127.0.0.1` + CSRF Token），支持未保存草稿直接测试 Supabase / 网盘连接与 DPAPI 加密存令牌。
4. **ChatGPT 历史导出 ZIP 离线秒搜 &amp; 直连网盘冷归档**
   - 脱水压缩 ChatGPT 导出 `.zip` 为纯文本问答快照（`conv-turns.jsonl.gz`），并支持直连 Google Drive API v3、WebDAV、S3/R2 或本地同步盘目录。

---

<h2 id="一键安装">前置要求与安装方式</h2>

### 前置要求

| 类别 | 要求 | 说明 |
| --- | --- | --- |
| **运行环境（必装）** | **Node.js `>= 22.5.0`** | 依赖内置 `node:sqlite`；打开终端运行 `node -v` 检查，不足请去 [nodejs.org](https://nodejs.org/) 下载最新 LTS |
| **代码工具（必装）** | **Git** | 运行 `git --version` 检查，未安装请去 [git-scm.com](https://git-scm.com/) 下载 |
| **AI 客户端（至少 1 个）** | **Antigravity / Claude Code / Codex** | 本插件用于这 3 个客户端（无需在 Obsidian 里装插件） |
| **零额外负担** | 无需 Python / Docker / 付费 Key | 纯本地开箱即用，无常驻后台进程；Obsidian、Supabase、网盘均为可选 |

---

### 方式一：AI Agent 自主安装（最推荐，小白零命令行）

直接把下面这段话复制发给你的 **Antigravity**、**Claude Code** 或 **Codex**，它会自己检查环境、拉取代码、编译并安全接入插件：

> 请阅读并严格按照 https://github.com/liuxiufan1-cell/crossmem/blob/main/docs/INSTALL_AGENT.md 的步骤，帮我在本机安装并配置 CrossMem（我的 Obsidian 文件夹路径是 `请填写或留空使用默认路径`，需要接入的客户端是 `Antigravity / Claude Code / Codex`）。

---

### 方式二：PowerShell 一键安装（Windows，兼容 PowerShell 5.1）

打开 **PowerShell**，直接粘贴运行这一行命令（会自动检查环境、下载编译、建库、接入三端并运行体检）：

```powershell
irm https://raw.githubusercontent.com/liuxiufan1-cell/crossmem/main/install.ps1 | iex
```

<details>
<summary>如果想分步运行或自定义目录（兼容旧版 PowerShell 5.1，不使用 &&） / macOS &amp; Linux</summary>

**Windows PowerShell 分步运行：**
```powershell
git clone --depth 1 https://github.com/liuxiufan1-cell/crossmem.git "$HOME\.crossmem\app"
cd "$HOME\.crossmem\app"
npm install
npm run build
node dist/src/cli/setup.js --vault "$HOME\.crossmem\vault" --clients antigravity,claude,codex
```

**macOS / Linux 一键安装：**
```bash
curl -fsSL https://raw.githubusercontent.com/liuxiufan1-cell/crossmem/main/install.sh | bash
```

</details>

### 常用维护与可视化设置

```powershell
# 一键体检：检查 Node 版本、编译产物、索引与三端插件状态
npm run doctor

# 打开三语可视化设置中心（浏览器通用版；Antigravity 也可直接从侧边栏打开 CrossMem Settings）
npm run ui
```

<details>
<summary>进阶：如果你想手动配置三端 JSON / TOML（点此展开）</summary>

1. 复制 [config.example.json](config.example.json) 到 `~/.crossmem/config.json`，将 `vaultDir` 与 `stateDir` 改为本机路径（Windows 在 JSON 里统一用正斜杠 `/`）。
2. **Antigravity**：在 `~/.gemini/config/plugins/crossmem/` 下放入 `plugin.json`、`mcp_config.json`、`hooks.json` 与 `assets/logo.svg`。
3. **Claude Code**：复制 [plugin/.mcp.example.json](plugin/.mcp.example.json) → `plugin/.mcp.json`、[plugin/hooks/hooks.example.json](plugin/hooks/hooks.example.json) → `plugin/hooks/hooks.json`，并在 `~/.claude/settings.json` 注册本地插件目录。
4. **Codex**：复制 [plugin/.codex-plugin/mcp.example.json](plugin/.codex-plugin/mcp.example.json) → `plugin/.codex-plugin/mcp.json`、[plugin/hooks/codex-hooks.example.json](plugin/hooks/codex-hooks.example.json) → `plugin/hooks/codex-hooks.json`，并在 `~/.codex/config.toml` 注册本地 marketplace 与插件。

</details>

---

<h2 id="工具速查">20 个内置 MCP 工具速查表</h2>

| 分类 | 工具名 | 大白话作用 |
| --- | --- | --- |
| **检索与历史** | `search_knowledge` | 搜本地知识库（同义词 + 可信度排序），可选联动 Supabase 云端 |
| **检索与历史** | `search_history` | 离线检索导入过的 ChatGPT 历史对话原话，自动截断防撑爆 |
| **笔记读写** | `list_notes` | 列出知识库中的笔记路径 |
| **笔记读写** | `read_note` | 读取指定笔记正文与属性 |
| **笔记读写** | `write_note` | 创建或更新笔记（自动留存修改前快照备份并刷新索引） |
| **笔记读写** | `verify_note` | 把“未核验”笔记晋升为“已核验”，提高后续召回权重 |
| **笔记读写** | `ingest_note` | 将对话中提炼的新知识按分类整理入库 |
| **复习测验** | `generate_review_quiz` | 按学习领域均衡抽题，生成复习小测验 |
| **跨端记忆** | `search_memories` | 按项目或关键词检索三端共享的精简会话记忆 |
| **跨端记忆** | `save_memory` | 手动写入一条项目级精简记忆供三端共享 |
| **跨端交接** | `handoff_save` | 为当前项目保存一份显式接力棒（目标、进度、下一步） |
| **跨端交接** | `handoff_load` | 读取当前项目的最新接力棒 |
| **维护与导入** | `rebuild_index` | 从 Markdown 笔记与历史快照重建本地 SQLite 全文索引 |
| **维护与导入** | `import_snapshot` | 导入 ChatGPT 导出的 `.zip` 文件并合并到本地问答快照 |
| **云端同步** | `cloud_sync_note` | 将单张笔记按需同步到 Supabase 云端 |
| **冷归档** | `archive_test` | 测试冷归档目录或网盘连接是否正常 |
| **冷归档** | `archive_list` | 查看已归档的冷文件清单 |
| **冷归档** | `archive_file` | 将大文件归档到冷存储并生成 SHA-256 校验清单（自动拦截密钥） |
| **冷归档** | `archive_download` | 从冷存储按文件名或校验值取回原始归档文件 |
| **界面与体检** | `open_crossmem_settings` / `system_status` | 打开可视化设置中心 / 一键查看本地、归档与云端状态 |

---

<h2 id="排错指南">小白常见报错排错（FAQ）</h2>

| 报错现象 | 原因 | 一句话解决办法 |
| --- | --- | --- |
| `Cannot find module '.../dist/src/mcp/server.js'` | 忘了运行编译命令，或路径写错了 | 进到 `crossmem` 目录运行 `npm run build`，并核对路径 |
| `Cannot find module 'node:sqlite'` | Node.js 版本低于 22.5.0 | 升级 Node.js 到 `v22.5.0` 以上并重启客户端 |
| 配置文件加载失败 / JSON SyntaxError | Windows 路径用了单反斜杠 `\` | 把所有 JSON 文件里的 `\` 全部替换成 `/` |
| Windows 下客户端找不到 `node` 命令 | 图形化客户端 PATH 没带上 Node | 把 `"command": "node"` 改成 `"C:/Program Files/nodejs/node.exe"` |

---

<h2 id="安全与协议">安全、开发与协议</h2>

- **凭据隔离**：`SecretStore` 使用系统级加密（Windows DPAPI）只保存在本机；UI 专用工具声明 `visibility: ['app']`，AI 模型读不到明文密钥。
- **自动脱敏**：`Stop` 钩子与接力棒在落盘前自动过滤私钥与 Token。
- **开发与测试**：`npm install && npm run typecheck && npm run build && npm test`
- **开源协议**：[MIT](LICENSE) · 更新记录见 [CHANGELOG.md](CHANGELOG.md)
