# CrossMem（多端共享记忆与个人知识库插件）

[English](README.md) | 简体中文 | [日本語](README.ja.md)

一个**本地优先、零 Python 依赖**的 AI 记忆与知识库系统，原生打通 **Antigravity**、**Claude Code** 和 **Codex**。  
平时所有笔记和记忆都存在你自己的电脑里，**不靠常驻后台程序**、**断网也能用**，换一个 AI 客户端开新对话也不会“失忆”。

---

## 一、CrossMem 帮你解决什么痛点？

1. **换端不失忆**：在 Codex 写到一半的项目、在 Claude Code 查过的报错、在 Antigravity 聊出的结论，结束对话后自动精简存盘；下一次在任何一端新开对话，AI 会自动想起最近在干嘛。
2. **笔记再多也不撑爆上下文**：内置 SQLite 全文索引和字符截断预算，AI 只按需读取最相关的摘要与段落，不会一次性把几万字聊天记录硬塞进窗口。
3. **数据 100% 掌握在自己手里**：Markdown 笔记、索引和会话记忆全在本地，零服务器费用；云端数据库和网盘归档都是**可选项**，需要时才按需连网。

---

## 二、已实现的完整功能与 20 个工具速查表

### 核心能力一览

1. **三端无感自动记忆闭环（无后台常驻进程）**
   - `SessionStart`（开新对话时）：自动识别当前项目文件夹（新项目自动建档），把该项目的近期精简记忆和“跨端接力棒”注入上下文。
   - `PreInvocation / UserPromptSubmit`（每次提问前）：自动去重并检索本地知识卡与历史精简记忆，把最相关的 2～3 条背景喂给 AI，**不需要你每次提醒“先查一下笔记”**。
   - `Stop`（每轮回答结束时）：自动过滤密钥/Token，提炼本轮“目的 / 结论 / 涉及文件”，写入三端共享的 `session-memories.db`。
2. **Obsidian 双分区知识库管理与防误改保护**
   - 兼容任意 Obsidian 文件夹；支持 `已核验（verified）> 总结手册（handbook）> 未核验（unverified）` 可信度排序，并自动隔离 `archived` 过时笔记。
   - 修改笔记前自动备份旧版本快照并刷新索引；内置 CJK 两字短词三层召回与可配置多语言同义词扩展。
3. **跨端项目接力棒（Handoff）**
   - 按项目分槽保存大任务的进度、决定和待办，支持 TTL 过期与防重复消费，适合跨天、跨客户端接力开发。
4. **ChatGPT 历史导出 ZIP 离线脱水秒搜**
   - 一键解析 ChatGPT 官方导出的 `.zip` 大包，过滤图片/附件等冗余体积，只把纯文本问答压成极小的 `conv-turns.jsonl.gz`，随时离线检索过往对话原话。
5. **可选云端同步与直连网盘冷归档**
   - **Supabase（可选温层）**：只同步精炼知识卡与学习统计，不堆积原始聊天流水；通过白名单 RPC 读写，锁死防误删。
   - **冷归档（可选冷层）**：原生直连 **Google Drive API v3**（分片断点续传）、**WebDAV**（坚果云 / Nextcloud / Alist / NAS）、**S3 / Cloudflare R2** 或本地归档目录；自动校验 SHA-256 并拦截密钥文件。

---

### 20 个内置 MCP 工具速查表

| 分类 | 工具名 | 大白话作用 |
| --- | --- | --- |
| **检索与历史** | `search_knowledge` | 搜本地知识库（支持同义词与可信度排序），可选顺带查 Supabase 云端 |
| **检索与历史** | `search_history` | 离线检索导入过的 ChatGPT 历史对话原话，自动截断防撑爆 |
| **笔记读写** | `list_notes` | 列出知识库中的笔记路径 |
| **笔记读写** | `read_note` | 读取指定笔记正文与属性 |
| **笔记读写** | `write_note` | 创建或更新笔记（自动留存修改前快照备份并刷新索引） |
| **笔记读写** | `verify_note` | 把“未核验”笔记晋升为“已核验”，提高后续召回优先级 |
| **笔记读写** | `ingest_note` | 将对话中提炼的新知识按分类整理入库 |
| **复习测验** | `generate_review_quiz` | 按学习领域均衡抽题，生成复习小测验 |
| **跨端记忆** | `search_memories` | 按项目或关键词手动检索三端共享的精简会话记忆 |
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
| **系统体检** | `system_status` | 一键查看本地库、索引、快照、冷归档与云端连接状态 |

---

## 三、推荐的 Obsidian 双分区结构

为了兼顾人类阅读清爽与 AI 检索准确，推荐把你的 Obsidian 文件夹分成两大块：

```text
你的Vault/
├── 00_AI知识库/        # 👈 给 AI 全权管理，你在 Obsidian 侧边栏折叠收起即可
│   ├── cards/          # 零散原子知识卡
│   ├── inbox/          # 待整理的收件箱
│   ├── index/          # 机器索引与导航
│   └── templates/      # 自动建档模板
└── 01_我的空间/        # 👈 留给你自己看和写
    ├── 首页.md
    ├── 知识总结/       # 按领域整理的精简总结手册
    ├── 我的笔记/       # 日常手写笔记（AI 检索时权重更高）
    └── 项目与学习/     # 项目档案与复习计划
```

---

## 四、零基础小白保姆级安装教程（5 步搞定）

> 假设你是 Windows 用户，下面所有示例统一放在 `D:/CrossMem`（macOS / Linux 用户把路径换成 `/Users/你的用户名/CrossMem` 即可）。  
> **重要提醒：JSON 配置文件里的 Windows 路径请全部用正斜杠 `/`，不要用反斜杠 `\`！**

### 第 0 步：检查电脑环境

打开终端（Windows 按 `Win + R` 输入 `powershell` 回车；Mac 打开“终端”），依次运行两行命令：

```bash
node -v
git --version
```

- `node -v` 必须显示 **`v22.5.0` 或更高**（例如 `v24.15.0`）。如果提示找不到或版本太低，去 [nodejs.org](https://nodejs.org/) 下载最新 LTS 安装包，一路点“下一步”装好后重开终端。
- 如果没有 `git`，去 [git-scm.com](https://git-scm.com/) 下载安装。

---

### 第 1 步：下载代码并编译

在终端里逐行粘贴运行（把 `D:/CrossMem` 换成你想存放程序的文件夹）：

```bash
cd D:/CrossMem
git clone https://github.com/liuxiufan1-cell/crossmem.git
cd crossmem
npm install
npm run build
```

看到没有红字报错、且目录里多出了一个 `dist` 文件夹，就说明编译成功了！

---

### 第 2 步：准备知识库目录和 `config.json`

1. 新建两个空文件夹（如果你已经有 Obsidian 仓库，`vaultDir` 直接填你现有 Obsidian 文件夹的路径就行）：
   - `D:/CrossMem/vault`（存放笔记）
   - `D:/CrossMem/state`（存放索引和记忆数据库）
2. 在 `D:/CrossMem/state/` 下新建一个文本文件，改名为 **`config.json`**，把下面这段最简纯本地配置复制进去保存（UTF-8 编码）：

```json
{
  "vaultDir": "D:/CrossMem/vault",
  "stateDir": "D:/CrossMem/state",
  "preset": "default",
  "layout": {
    "notes": "01_我的空间/我的笔记",
    "inbox": "00_AI知识库/inbox",
    "knowledge": "00_AI知识库/cards",
    "projects": "01_我的空间/项目与学习/项目档案",
    "study": "01_我的空间/项目与学习/学习追踪",
    "handbooks": "01_我的空间/知识总结"
  },
  "coldArchive": {
    "enabled": false,
    "provider": "none"
  },
  "cloud": {
    "enabled": false,
    "provider": "none"
  }
}
```

---

### 第 3 步：接入你的 AI 客户端（用哪个就配哪个）

把下面路径里的 `D:/CrossMem/crossmem` 和 `D:/CrossMem/state/config.json` 换成你第 1、2 步的真实路径即可。

#### 3.1 接入 Antigravity

在 Antigravity 插件目录 `~/.gemini/config/plugins/crossmem/`（Windows 完整路径为 `C:/Users/你的用户名/.gemini/config/plugins/crossmem/`）下，放入以下 3 个文件：

1. **直接复制项目里的 `plugin.json`** 过去。
2. 新建 **`mcp_config.json`**：
```json
{
  "mcpServers": {
    "crossmem": {
      "command": "node",
      "args": ["D:/CrossMem/crossmem/dist/src/mcp/server.js"],
      "env": {
        "CROSSMEM_CONFIG": "D:/CrossMem/state/config.json",
        "CROSSMEM_CLIENT": "antigravity"
      }
    }
  }
}
```
3. 新建 **`hooks.json`**（开启自动记忆注入与每轮结束抓取）：
```json
{
  "crossmem": {
    "enabled": true,
    "SessionStart": [
      {
        "type": "command",
        "command": "node D:/CrossMem/crossmem/dist/src/hooks/runner.js --config D:/CrossMem/state/config.json --client antigravity --event session-start",
        "timeout": 5
      }
    ],
    "PreInvocation": [
      {
        "type": "command",
        "command": "node D:/CrossMem/crossmem/dist/src/hooks/runner.js --config D:/CrossMem/state/config.json --client antigravity --event pre-invocation",
        "timeout": 5
      }
    ],
    "Stop": [
      {
        "type": "command",
        "command": "node D:/CrossMem/crossmem/dist/src/hooks/runner.js --config D:/CrossMem/state/config.json --client antigravity --event stop",
        "timeout": 5
      }
    ]
  }
}
```

#### 3.2 接入 Claude Code

1. 在 `D:/CrossMem/crossmem/plugin/` 目录里：
   - 把 `.mcp.example.json` 复制一份改名为 `.mcp.json`，把里面的 `<PATH_TO_CROSSMEM>` 和 `<PATH_TO_CONFIG>` 改成你的真实路径。
   - 把 `hooks/hooks.example.json` 复制一份改名为 `hooks/hooks.json`，同样替换好真实路径。
2. 打开 `~/.claude/settings.json`，在 `enabledPlugins` 与 `extraKnownMarketplaces` 中注册你的本地插件目录：
```json
{
  "enabledPlugins": {
    "crossmem@crossmem-local": true
  },
  "extraKnownMarketplaces": {
    "crossmem-local": {
      "source": {
        "source": "directory",
        "path": "D:/CrossMem/crossmem"
      }
    }
  }
}
```

#### 3.3 接入 Codex

1. 在 `D:/CrossMem/crossmem/plugin/` 目录里：
   - 把 `.codex-plugin/mcp.example.json` 复制一份改名为 `.codex-plugin/mcp.json`，替换 `<PATH_TO_CROSSMEM>` 和 `<PATH_TO_CONFIG>`。
   - 把 `hooks/codex-hooks.example.json` 复制一份改名为 `hooks/codex-hooks.json`，同样替换好真实路径。
2. 打开 `~/.codex/config.toml`，追加以下配置（如果已有 `[plugins]` 可合并到一起）：
```toml
[marketplaces.crossmem-local]
source_type = "local"
source = 'D:\CrossMem\crossmem'

[plugins."crossmem@crossmem-local"]
enabled = true
```

---

### 第 4 步：10 秒验证是否安装成功

1. **完全重启**你刚刚配置好的 AI 客户端。
2. 新开一个对话，直接对 AI 说：
   > “请调用 crossmem 的 `system_status` 检查当前状态。”
3. 如果返回结果里看到 `"vaultDirExists": true`，就代表安装成功！接着对 AI 说一句“帮我运行 `rebuild_index` 建立索引”，就可以开始日常使用了。

---

## 五、小白常见报错排错（FAQ）

| 报错现象 | 原因 | 一句话解决办法 |
| --- | --- | --- |
| `Cannot find module '.../dist/src/mcp/server.js'` | 忘了运行编译命令，或路径写错了 | 进到 `crossmem` 目录运行 `npm run build`，并核对路径中是否包含 `dist` |
| `Cannot find module 'node:sqlite'` | Node.js 版本低于 22.5.0 | 去 nodejs.org 升级到 Node.js `v22.5.0` 以上版本并重启客户端 |
| 配置文件加载失败 / JSON SyntaxError | Windows 路径用了单反斜杠 `\` | 把所有 JSON 文件里的 `\` 全部替换成正斜杠 `/` |
| Windows 下客户端找不到 `node` 命令 | 图形化客户端环境变量没带上 Node 路径 | 把配置里的 `"command": "node"` 改成 `"C:/Program Files/nodejs/node.exe"` |

---

## 六、进阶可选与安全说明

- **开启直连网盘或云同步**：参考 [config.example.json](config.example.json) 在 `config.json` 中启用 `coldArchive`（支持 `google-drive` / `webdav` / `s3` / `local`）或 `cloud`（`supabase`）。密钥通过 `SecretStore`（Windows DPAPI 加密或环境变量）管理，**千万不要把明文 Token 写进 `config.json`**。
- **自动脱敏与白名单**：`Stop` 钩子和接力棒会在落盘前自动过滤私钥、API Key 等敏感文本；可选的 Supabase 同步仅允许白名单 RPC，不暴露任意 SQL。

### 开发与测试命令

```bash
npm install
npm run typecheck
npm run build
npm test
```

## License

[MIT](LICENSE)
