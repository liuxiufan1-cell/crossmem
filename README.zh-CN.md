# CrossMem（多端记忆共享系统）

[English](README.md) | 简体中文 | [日本語](README.ja.md)

Local-First、零 Python 依赖的跨客户端知识库与共享记忆插件，原生面向 **Antigravity**、**Claude Code** 与 **Codex**。

---

## 核心特性

1. **三阶存储（Local-First）**
   - **本地热层（默认可用）**：兼容 Obsidian 的 Markdown 笔记 + 内置 `node:sqlite` FTS5 全文索引 + 三端共享精简会话记忆（`session-memories.db`）+ 压缩纯文本历史快照（`conv-turns.jsonl.gz`）。
   - **可选云端温层（Supabase）**：按需同步精炼知识卡与学习/调用统计，不往云端数据库堆积原始聊天流水。
   - **可选冷归档层（直连云盘或本地归档目录）**：支持原生 HTTP/API 直连 **Google Drive API v3**（Resumable 分片上传）、**WebDAV**（坚果云 / Nextcloud / Alist / NAS）、**S3 / Cloudflare R2**（纯 Node SigV4 签名），也支持本地目录兜底；自动校验 SHA-256 并拒绝凭据类文件。
2. **三端自动生命周期闭环（无常驻后台进程）**
   - `SessionStart`：自动识别项目（新项目自动建档），注入该项目近期精简记忆与跨端接力棒。
   - `PreInvocation / UserPromptSubmit`：自动去重并检索本地知识卡与历史精简记忆，按需注入上下文。
   - `Stop`：每轮对话结束后自动脱敏、提取目的/结论/涉及文件并写入 `session-memories.db`，三端实时互通。
3. **20 个 MCP 工具**
   - 知识检索与历史回溯：`search_knowledge`、`search_history`
   - 笔记读写与复习闭环：`list_notes`、`read_note`、`write_note`（写前快照备份）、`verify_note`、`ingest_note`、`generate_review_quiz`
   - 跨会话记忆与交接：`search_memories`、`save_memory`、`handoff_save`、`handoff_load`
   - 维护、导入、云同步与冷归档：`rebuild_index`、`import_snapshot`、`cloud_sync_note`、`archive_test`、`archive_list`、`archive_file`、`archive_download`, `system_status`
4. **上下文保护与高精度召回**
   - 支持 CJK 2 字短词三层召回、可配置多语言同义词扩展、`verified > handbook > unverified` 可信度排序与 `archived` 隔离。
   - 全部检索与历史查询自带字符截断预算，防止撑爆模型上下文。

---

## 推荐的 Obsidian 双分区结构

为了兼顾人类阅读体验与 AI 检索效率，推荐将 Vault 划分为两个顶层目录：

```text
你的Vault/
├── 00_AI知识库/        # AI 全权读写区（在 Obsidian 侧边栏折叠即可）
│   ├── cards/          # 原子知识卡
│   ├── inbox/          # 待整理收件箱
│   ├── index/          # 导航与机器索引
│   └── templates/      # 自动建档与卡片模板
└── 01_我的空间/        # 人类阅读与书写区
    ├── 首页.md
    ├── 知识总结/       # 按领域整合的精简手册
    ├── 我的笔记/       # 日常手写与补充笔记（AI 检索高权重）
    └── 项目与学习/     # 项目档案与复习追踪
```

---

## 快速开始

### 1. 环境要求与构建

- **Node.js `>= 22.5.0`**（依赖内置 `node:sqlite`）

```bash
npm install
npm run typecheck
npm run build
```

### 2. 初始化配置文件

1. 复制根目录模板 [config.example.json](config.example.json) 到你的配置目录（例如 `~/.crossmem/config.json`），将 `vaultDir` 与 `stateDir` 改为你本机的实际路径。
2. 如需接入 Codex / Claude Code 本地插件，分别复制并替换模板中的 `<PATH_TO_CROSSMEM>` 与 `<PATH_TO_CONFIG>`：
   - [plugin/.mcp.example.json](plugin/.mcp.example.json) → `plugin/.mcp.json`
   - [plugin/.codex-plugin/mcp.example.json](plugin/.codex-plugin/mcp.example.json) → `plugin/.codex-plugin/mcp.json`
   - [plugin/hooks/codex-hooks.example.json](plugin/hooks/codex-hooks.example.json) → `plugin/hooks/codex-hooks.json`
   - [plugin/hooks/hooks.example.json](plugin/hooks/hooks.example.json) → `plugin/hooks/hooks.json`

> 本机运行态配置文件已通过 `.gitignore` 隔离，不会被提交到 Git 仓库。

### 3. 可选：配置直连冷归档或云同步

在 `config.json` 中启用 `coldArchive`（支持 `google-drive` / `webdav` / `s3` / `local`）或 `cloud`（`supabase`）。凭据通过 `SecretStore` 加密存储（Windows 下使用 DPAPI，环境变量可作为跨平台兜底），**不要将明文 Token 写入 `config.json`**。

---

## 安全与隐私设计

- **凭据隔离**：`SecretStore` 绝不将明文密钥写入仓库或笔记；归档器自动拒绝凭据类文件。
- **自动记忆脱敏**：`Stop` 钩子与接力棒在落盘前自动过滤私钥、API Key、Token 等敏感片段。
- **云端最小权限**：可选的 Supabase 适配层仅通过白名单 RPC 读写知识卡，不暴露任意 SQL 或原始多模态大包。

---

## 开发与测试

```bash
npm install
npm run typecheck
npm run build
npm test
```

## License

[MIT](LICENSE)
