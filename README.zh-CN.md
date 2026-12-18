<div align="center">
  <img src="assets/logo.svg" width="76" height="76" alt="CrossMem Logo" />
  <h1>CrossMem</h1>
  <p><strong>本地优先的跨 AI 共享记忆与个人知识库系统</strong></p>
  <p>让不同的 AI 共享同一个大脑，让每一次对话都能积累价值。</p>
  <p>自动记忆与任务接续 · 知识提炼与归档 · 多语言本地检索 · 智能上下文与 Token 优化 · Obsidian 集成 · 可视化管理 · 可选云同步</p>
  <p>
    <a href="docs/guides/zh/antigravity.md"><img alt="Antigravity" src="https://img.shields.io/badge/Antigravity-2563eb?style=flat" height="26" /></a>
    <a href="docs/guides/zh/claude.md"><img alt="Claude Code" src="https://img.shields.io/badge/Claude_Code-b84d2d?style=flat" height="26" /></a>
    <a href="docs/guides/zh/codex.md"><img alt="Codex" src="https://img.shields.io/badge/Codex-087c6c?style=flat" height="26" /></a>
    <a href="docs/guides/zh/mcp.md"><img alt="MCP-Compatible Agents" src="https://img.shields.io/badge/MCP--Compatible_Agents-7246c2?style=flat" height="26" /></a>
  </p>
  <p>
    <strong>本地检索模型</strong>&nbsp;
    <a href="docs/guides/zh/minilm.md"><img alt="轻量 MiniLM" src="https://img.shields.io/badge/%E8%BD%BB%E9%87%8F-MiniLM-0f766e?style=flat&amp;labelColor=303947" height="23" /></a>
    <a href="docs/guides/zh/e5-base.md"><img alt="均衡 E5 Base" src="https://img.shields.io/badge/%E5%9D%87%E8%A1%A1-E5_Base-2563eb?style=flat&amp;labelColor=303947" height="23" /></a>
    <a href="docs/guides/zh/bge-m3.md"><img alt="高性能 BGE-M3" src="https://img.shields.io/badge/%E9%AB%98%E6%80%A7%E8%83%BD-BGE--M3-7042bd?style=flat&amp;labelColor=303947" height="23" /></a>
  </p>
  <p>
    <strong>可选集成</strong>&nbsp;
    <a href="docs/guides/zh/obsidian.md"><img alt="Obsidian" src="https://img.shields.io/badge/Obsidian-303947?style=flat&amp;logo=obsidian&amp;logoColor=ad8aff" height="23" /></a>
    <a href="docs/guides/zh/supabase.md"><img alt="Supabase" src="https://img.shields.io/badge/Supabase-303947?style=flat&amp;logo=supabase&amp;logoColor=3ecf8e" height="23" /></a>
    <a href="docs/guides/zh/google-drive.md"><img alt="Google Drive" src="https://img.shields.io/badge/Google_Drive-303947?style=flat&amp;logo=googledrive&amp;logoColor=6eabff" height="23" /></a>
    <a href="docs/guides/zh/webdav.md"><img alt="WebDAV" src="https://img.shields.io/badge/WebDAV-303947?style=flat" height="23" /></a>
    <a href="docs/guides/zh/s3.md"><img alt="S3" src="https://img.shields.io/badge/S3-303947?style=flat" height="23" /></a>
    <a href="docs/guides/zh/r2.md"><img alt="Cloudflare R2" src="https://img.shields.io/badge/Cloudflare_R2-303947?style=flat&amp;logo=cloudflare&amp;logoColor=ff923e" height="23" /></a>
  </p>
  <p><em>AI 可以更换，记忆无需重来。</em></p>
  <p>
    <a href="https://github.com/liuxiufan1-cell/crossmem/releases/latest"><img src="https://img.shields.io/github/v/release/liuxiufan1-cell/crossmem?label=Release&amp;color=2563eb" alt="Release v0.4.1" /></a>
    <a href="https://github.com/liuxiufan1-cell/crossmem/tree/v0.4.1/tests"><img src="https://img.shields.io/badge/Tests-216_passed-4c1" alt="v0.4.1 · 216 tests passed locally" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-16a34a" alt="License MIT" /></a>
    <a href="#tools"><img src="https://img.shields.io/badge/MCP-34_tools-172033" alt="MCP · 34 tools" /></a>
    <a href="#start"><img src="https://img.shields.io/badge/Node.js-22.16%2B_(22.x)_%7C_24%2B-348e3a" alt="Node.js 22.16+ (22.x) or 24+" /></a>
    <a href="#start"><img src="https://img.shields.io/badge/Platform-Windows_%7C_macOS_%7C_Linux-475569" alt="Windows, macOS, Linux" /></a>
  </p>
  <p><strong>简体中文</strong> | <a href="docs/start/zh-TW.md">繁體中文</a> | <a href="README.md">English</a> | <a href="docs/start/fr.md">Français</a> | <a href="README.ja.md">日本語</a> | <a href="docs/start/ko.md">한국어</a> | <a href="docs/start/de.md">Deutsch</a> | <a href="docs/start/es.md">Español</a> | <a href="docs/start/ru.md">Русский</a> | <a href="docs/start/vi.md">Tiếng&nbsp;Việt</a> | <a href="docs/start/pt-BR.md">Português&nbsp;(BR)</a> | <a href="docs/start/tr.md">Türkçe</a> | <a href="docs/start/th.md">ไทย</a> | <a href="docs/start/README.md">更多语言</a></p>
  <p>
    <a href="#界面预览">界面预览</a> |
    <a href="#核心功能">核心功能</a> |
    <a href="#一键安装">一键安装</a> |
    <a href="#工具速查">34 个工具</a> |
    <a href="#排错指南">排错 FAQ</a> |
    <a href="#安全与协议">安全与协议</a>
  </p>
</div>

<details>
<summary><strong>配置教程与官方资源</strong></summary>

第一次使用？先接入一个客户端，用一次只读查询验证。模型、Obsidian 和云服务都可以稍后再配。

| 类别 | CrossMem · 配置教程 | 外部资源 |
| --- | --- | --- |
| AI 客户端 | [Antigravity](docs/guides/zh/antigravity.md) | [官方文档](https://antigravity.google/docs/mcp) · [下载](https://antigravity.google/download) |
| AI 客户端 | [Claude Code](docs/guides/zh/claude.md) | [官方文档](https://code.claude.com/docs/en/desktop) · [下载](https://claude.com/download) · [MCP](https://code.claude.com/docs/en/mcp) |
| AI 客户端 | [Codex](docs/guides/zh/codex.md) | [官方文档](https://developers.openai.com/codex/mcp/) · [OpenAI](https://openai.com/codex/) |
| AI 客户端 | [MCP-Compatible Agents · Hermes Agent](docs/guides/zh/mcp.md) | [官方文档](https://modelcontextprotocol.io/docs/learn/architecture) · [stdio](https://modelcontextprotocol.io/specification/latest/basic/transports) · [Hermes Agent](https://hermesagent.com/docs/user-guide/features/mcp) |
| 本地检索模型 | [MiniLM](docs/guides/zh/minilm.md) | [ModelScope](https://modelscope.cn/models/Xenova/paraphrase-multilingual-MiniLM-L12-v2) · [Hugging Face](https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2) · [原始模型](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2) |
| 本地检索模型 | [E5 Base](docs/guides/zh/e5-base.md) | [ModelScope](https://modelscope.cn/models/Xenova/multilingual-e5-base) · [Hugging Face](https://huggingface.co/Xenova/multilingual-e5-base) · [原始模型](https://huggingface.co/intfloat/multilingual-e5-base) |
| 本地检索模型 | [BGE-M3](docs/guides/zh/bge-m3.md) | [ModelScope](https://modelscope.cn/models/Xenova/bge-m3) · [Hugging Face](https://huggingface.co/Xenova/bge-m3) · [原始模型](https://huggingface.co/BAAI/bge-m3) |
| 可选集成 | [Obsidian](docs/guides/zh/obsidian.md) | [官方文档](https://help.obsidian.md/vault) · [下载](https://obsidian.md/download) |
| 可选集成 | [Supabase](docs/guides/zh/supabase.md) | [官方文档](https://supabase.com/docs/guides/database/overview) · [控制台](https://supabase.com/dashboard) · [技术参考](https://supabase.com/docs/guides/database/functions) |
| 可选集成 | [Google Drive](docs/guides/zh/google-drive.md) | [官方文档](https://developers.google.com/workspace/drive/api/guides/about-sdk) · [控制台](https://console.cloud.google.com/) · [OAuth](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) |
| 可选集成 | [WebDAV](docs/guides/zh/webdav.md) | [RFC 4918](https://www.rfc-editor.org/rfc/rfc4918) |
| 可选集成 | [S3](docs/guides/zh/s3.md) | [官方文档](https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html) · [控制台](https://console.aws.amazon.com/s3/) · [技术参考](https://docs.aws.amazon.com/AmazonS3/latest/userguide/VirtualHosting.html) |
| 可选集成 | [Cloudflare R2](docs/guides/zh/r2.md) | [官方文档](https://developers.cloudflare.com/r2/get-started/s3/) · [控制台](https://dash.cloudflare.com/) · [技术参考](https://developers.cloudflare.com/r2/api/s3/api/) |

</details>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/v0.4.0/overview-dark-zh.png" />
    <img src="docs/images/v0.4.0/overview-zh.png" width="100%" alt="CrossMem v0.4.0 概览（示例项目）" />
  </picture>
</p>

**[v0.4.1 更新说明](docs/RELEASE-v0.4.1.md#zh)** · 连续追问可复用已核对的任务摘要，普通进度可由本地钩子记录。打开「用量与节省」，按客户端查看模型用量和 CrossMem 开销。

> 笔记、任务卡和会话摘要保存在本机，无需 Python 或常驻后台服务。CrossMem 支持 SQLite FTS5 全文检索和可选的本地语义模型。你也可以按需启用 Supabase 同步和网盘冷归档。

---

<h2 id="界面预览">界面与架构预览</h2>

<table>
  <tr>
    <th width="50%">三阶渐进式存储架构</th>
    <th width="50%">多端自动记忆与接续</th>
  </tr>
  <tr>
    <td>
      <img src="docs/images/card-architecture.svg" alt="三阶渐进式存储架构" width="100%" />
      <p>热层 100% 留在本机（Obsidian + SQLite FTS5）；可选 Supabase 温层只存精炼知识卡与调用统计；冷层支持将原始导出大包归档至 Google Drive、WebDAV 或 S3/R2。</p>
    </td>
    <td>
      <img src="docs/images/card-lifecycle.svg" alt="多端自动记忆与接续" width="100%" />
      <p>在支持钩子的客户端，<code>SessionStart</code> 加载项目进度，<code>PreInvocation</code> 或 <code>UserPromptSubmit</code> 查找相关资料，<code>Stop</code> 保存会话摘要或任务断点。</p>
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
      <img src="docs/images/card-clients.svg" alt="多端接入与一键安装" width="100%" />
      <p>在 Antigravity 侧边栏打开设置中心，或运行 <code>npm run ui</code> 在本机浏览器中管理客户端、选择模型和查看任务进度。界面支持简体中文、英语和日语。</p>
    </td>
  </tr>
</table>

<details>
<summary>查看更多 v0.4.0 界面截图（示例数据）</summary>

**任务卡与接续检索**

<p align="center"><img src="docs/images/v0.4.0/tasks-zh.png" alt="任务卡与接续检索" width="100%" /></p>

**项目全链路与进度记录**

<p align="center"><img src="docs/images/v0.4.0/timeline-zh.png" alt="项目全链路与进度记录" width="100%" /></p>

**本地模型选择**

<p align="center"><img src="docs/images/v0.4.0/models-zh.png" alt="本地模型选择" width="100%" /></p>

</details>

<details>
<summary>🌐 更多语言的快速入门</summary>

[繁體中文](docs/start/zh-TW.md) · [한국어](docs/start/ko.md) · [Español](docs/start/es.md) · [Français](docs/start/fr.md) · [Deutsch](docs/start/de.md) · [Português (Brasil)](docs/start/pt-BR.md) · [Italiano](docs/start/it.md)

[Русский](docs/start/ru.md) · [العربية](docs/start/ar.md) · [हिन्दी](docs/start/hi.md) · [Bahasa Indonesia](docs/start/id.md) · [Tiếng Việt](docs/start/vi.md) · [Türkçe](docs/start/tr.md) · [ไทย](docs/start/th.md)

[Nederlands](docs/start/nl.md) · [Polski](docs/start/pl.md) · [Українська](docs/start/uk.md) · [فارسی](docs/start/fa.md) · [বাংলা](docs/start/bn.md) · [اردو](docs/start/ur.md) · [Bahasa Melayu](docs/start/ms.md)

[Filipino](docs/start/fil.md) · [Kiswahili](docs/start/sw.md) · [Svenska](docs/start/sv.md) · [Ελληνικά](docs/start/el.md) · [עברית](docs/start/he.md) · [Română](docs/start/ro.md) · [Čeština](docs/start/cs.md)

</details>

---

<h2 id="核心功能">已实现的完整功能</h2>

1. **多端共享记忆与任务接续（无需常驻后台服务）**
   - `SessionStart`：自动识别当前项目（新项目自动建档），注入近期精简记忆与跨端接力棒。
   - `PreInvocation / UserPromptSubmit`：自动去重并检索本地知识卡与历史精简记忆，无需每次手动提醒。
   - `Stop`：每轮对话结束后自动过滤私钥/Token，提炼目的、结论与涉及文件存入共享 `session-memories.db`。
2. **Obsidian 双分区知识库管理与防误改**
   - 支持 `已核验 &gt; 总结手册 &gt; 未核验` 可信度排序并隔离 `archived` 过时笔记；每次 `write_note` 前自动留存快照备份并刷新索引。
3. **双栖三语可视化设置中心（`中文` / `EN` / `日本語`）**
   - 在 Antigravity 内通过官方 MCP App（`ui://crossmem/settings.html`）侧边栏打开，或通过 `npm run ui` 在本机浏览器打开（`127.0.0.1` + CSRF Token），支持未保存草稿直接测试 Supabase / 网盘连接与 DPAPI 加密存令牌。
4. **ChatGPT 历史导出 ZIP 离线秒搜 &amp; 直连网盘冷归档**
   - 脱水压缩 ChatGPT 导出 `.zip` 为纯文本问答快照（`conv-turns.jsonl.gz`），并支持直连 Google Drive API v3、WebDAV、S3/R2 或本地同步盘目录。
5. **任务卡与版本记录**
   - 7 天未更新的任务进入休眠，完成 3 天后归档。记录不会因分类变化而删除。成果笔记保存失败可以重试。历史中只能找回实际提交过的内容。
   - 提交阶段进展或完成任务时，可生成待核验的 Markdown 笔记。确认内容后再作为知识使用。
6. **多语言检索与证据核对**
   - 接续前核对项目、版本和待办。遇到多张相似任务卡时，助手可以换词补查并阅读先前版本。
7. **概览与项目时间线**
   - 按首次引导完成配置，沿时间线查看每次接续和对应的成果笔记。
   - 接入客户端后，`Stop` 钩子按需在本机读取当前会话日志中的用量字段。用量统计只保留每日汇总和用于去重的临时指纹，缺失数据以「—」显示。
   - 模型调用按客户端可见的响应计数，MCP 工具请求单列。去重节省量按少发的摘要文本估算。CrossMem 不联网查询余额，也不推算实际扣费。
   - 图表按每张卡各接续一次估算，比较完整历史与当前摘要的差值，未计额外工具调用、推理和回答。

### 试一次跨端接续

> **A**  ·  桌面布局已测完。请保存结果，下一步检查手机端导航。

> **B**  ·  继续任务 `#42`。上次检查了哪个布局，还有什么没做？

把 `#42` 换成设置中心显示的实际任务编号。

<a id="retrieval-models"></a>

### 本地模型

增强检索的一键安装目前仅支持 Windows x64 的 CPU 环境，需 npm 和 curl.exe。无需独立显卡，macOS 和 Linux 可以使用基础检索。下表为首次安装的建议余量，索引与笔记另计。模型文件由 ModelScope 按需下载并校验 SHA-256，各档复用运行组件。

| 模型 | 建议整机内存 | 建议空闲磁盘 | 适用场景 |
| --- | --- | --- | --- |
| MiniLM · 135 MB | 8 GB | 1 GB | 日常短笔记，低资源占用 |
| E5 Base · 296 MB | 12 GB | 1.5 GB | 跨语言查询，均衡配置 |
| BGE-M3 · 587 MB | 16 GB | 2 GB | 多份证据、复杂跨语言检索 |

另有 E5 Small、E5 Large 兼容选项。下载失败时请查看当前阶段和原因，处理网络、权限或空间问题后重试。

---

<a id="start"></a>

<h2 id="一键安装">前置要求与安装方式</h2>

### 前置要求

| 类别 | 要求 | 说明 |
| --- | --- | --- |
| **运行环境（必装）** | **Node.js `22.16+ (22.x) / 24+`** | 依赖内置 `node:sqlite`；打开终端运行 `node -v` 检查，不足请去 [nodejs.org](https://nodejs.org/) 下载最新 LTS |
| **代码工具（必装）** | **Git** | 运行 `git --version` 检查，未安装请去 [git-scm.com](https://git-scm.com/) 下载 |
| **AI 客户端（至少 1 个）** | **Antigravity / Claude Code / Codex / Hermes Agent** | 本插件用于上述客户端（无需在 Obsidian 里装插件） |
| **零额外负担** | 无需 Python / Docker / 付费 Key | 纯本地开箱即用，无常驻后台进程；Obsidian、Supabase、网盘均为可选 |

---

### 方式一：AI Agent 自主安装（最推荐，小白零命令行）

直接把下面这段话复制发给你的 **Antigravity**、**Claude Code** 或 **Codex**，它会自己检查环境、拉取代码、编译并安全接入插件：

> 请阅读并严格按照 https://github.com/liuxiufan1-cell/crossmem/blob/main/docs/INSTALL_AGENT.md 的步骤，帮我在本机安装并配置 CrossMem（我的 Obsidian 文件夹路径是 `请填写或留空使用默认路径`，需要接入的客户端是 `Antigravity / Claude Code / Codex`）。

---

### 方式二：PowerShell 一键安装（Windows，兼容 PowerShell 5.1）

打开 **PowerShell**，直接粘贴运行这一行命令（会自动检查环境、下载编译、建库、配置客户端并运行体检）：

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
# 一键体检：检查 Node 版本、编译产物、索引与客户端插件状态
npm run doctor

# 打开三语可视化设置中心（浏览器通用版；Antigravity 也可直接从侧边栏打开 CrossMem Settings）
npm run ui
```

<details>
<summary>进阶：如果你想手动配置客户端的 JSON / TOML（点此展开）</summary>

1. 复制 [config.example.json](config.example.json) 到 `~/.crossmem/config.json`，将 `vaultDir` 与 `stateDir` 改为本机路径（Windows 在 JSON 里统一用正斜杠 `/`）。
2. **Antigravity**：在 `~/.gemini/config/plugins/crossmem/` 下放入 `plugin.json`、`mcp_config.json`、`hooks.json` 与 `assets/logo.svg`。
3. **Claude Code**：复制 [plugin/.mcp.example.json](plugin/.mcp.example.json) → `plugin/.mcp.json`、[plugin/hooks/hooks.example.json](plugin/hooks/hooks.example.json) → `plugin/hooks/hooks.json`，并在 `~/.claude/settings.json` 注册本地插件目录。
4. **Codex**：复制 [plugin/.codex-plugin/mcp.example.json](plugin/.codex-plugin/mcp.example.json) → `plugin/.codex-plugin/mcp.json`、[plugin/hooks/codex-hooks.example.json](plugin/hooks/codex-hooks.example.json) → `plugin/hooks/codex-hooks.json`，并在 `~/.codex/config.toml` 注册本地 marketplace 与插件。

</details>

### 下载源码并选择客户端

[下载源码](https://github.com/liuxiufan1-cell/crossmem/releases/download/v0.4.1/CrossMem-v0.4.1.zip) · [版本亮点](docs/RELEASE-v0.4.1.md#zh)

解压后进入源码目录，运行以下命令。

```sh
npm ci
npm run build
npm run setup -- --clients codex
npm run doctor
npm run ui
```

示例仅接入 Codex。可把 `codex` 换为 `claude`、`antigravity`、`hermes` 或以逗号分隔的列表。重启客户端，按提示核验插件与钩子。Claude 桌面端请在 Code 标签检查会话权限，聊天页显示本地 MCP 不等于 Code 已可用。Hermes 需要可用的模型服务。

### 升级方式

升级前请备份客户端配置、状态目录、笔记和未提交的修改。Git 安装可用 `npm run update`。使用 ZIP 时，请解压到新目录，依次运行 `npm ci` 和 `npm run build`。

如需更新客户端规则和钩子，请只对使用中的客户端重新运行 setup，沿用原来的 `--vault` 和 `--state` 路径。先加 `--dry-run` 预览，核对后移除该参数再执行。重启客户端，检查钩子提示，并使用相同状态目录运行 `npm run doctor`。

[INSTALL_AGENT.md](docs/INSTALL_AGENT.md) · [install.ps1](install.ps1) · [install.sh](install.sh) · [config.example.json](config.example.json)

---

<a id="tools"></a>

<h2 id="工具速查">34 个内置 MCP 工具速查表</h2>

总数包含 1 个仅供设置界面使用的工具 `crossmem_ui_action`。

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
| **跨端记忆** | `search_memories` | 按项目或关键词检索多端共享的精简会话记忆 |
| **跨端记忆** | `save_memory` | 手动写入一条项目级精简记忆供多端共享 |
| **跨端交接** | `handoff_save` | 为当前项目保存一份显式接力棒（目标、进度、下一步） |
| **跨端交接** | `handoff_load` | 读取当前项目的最新接力棒 |
| **任务与检索** | `task_list` / `task_resume` / `task_history` | 列出任务、查找未完成任务和分段阅读历史 |
| **任务与检索** | `task_progress` | 提交实际进度，待办为空时结案 |
| **任务与检索** | `task_edit` | 纠正任务记录、调整优先级和依赖，或填写新待办重开任务 |
| **知识审核** | `knowledge_candidates` | 查看待审核的知识候选 |
| **知识审核** | `knowledge_propose` | 引用当前任务版本的原文，提交可复用的经验供人工审核 |
| **来源追溯** | `identity_lookup` | 在最近一次本地扫描结果中查找来源和版本关系 |
| **任务与检索** | `recover_context` / `read_history_turn` | 在本机补查并分段读取历史原文 |
| **任务与检索** | `search_legacy_history` / `check_update` | 查找已导入的旧记录，检查更新 |
| **仅限应用** | `crossmem_ui_action` | 供内嵌设置界面调用的操作 |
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
| 任务检索显示待核实 | 匹配到相似项目或多个版本 | 对照待办和历史证据，用设置中心显示的任务编号接续 |
| `Cannot find module '.../dist/src/mcp/server.js'` | 忘了运行编译命令，或路径写错了 | 进到 `crossmem` 目录运行 `npm run build`，并核对路径 |
| `Cannot find module 'node:sqlite'` | Node.js 版本不符合要求 | 使用 22.16 及以上的 22.x，或 24 及以上版本，重启客户端 |
| 配置文件加载失败 / JSON SyntaxError | Windows 路径用了单反斜杠 `\` | 把所有 JSON 文件里的 `\` 全部替换成 `/` |
| Windows 下客户端找不到 `node` 命令 | 图形化客户端 PATH 没带上 Node | 把 `"command": "node"` 改成 `"C:/Program Files/nodejs/node.exe"` |

---

<h2 id="安全与协议">安全、开发与协议</h2>

不要在提示或任务里粘贴凭据。脱敏规则不能识别所有敏感内容。备份目录和模型缓存应保留在仓库外。

- **凭据隔离**：`SecretStore` 使用系统级加密（Windows DPAPI）只保存在本机；UI 专用工具声明 `visibility: ['app']`，AI 模型读不到明文密钥。
- **自动脱敏**：`Stop` 钩子与接力棒在落盘前自动过滤私钥与 Token。
- **开发与测试**：`npm install && npm run typecheck && npm run build && npm test`
- **开源协议**：[MIT](LICENSE) · 更新记录见 [CHANGELOG.md](CHANGELOG.md)
