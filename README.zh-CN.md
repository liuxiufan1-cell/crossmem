<div align="center">
  <img src="assets/logo.svg" width="88" height="88" alt="CrossMem" />

# CrossMem

**换个 AI 客户端，接着上次的任务做。**

  <p>Codex &nbsp; · &nbsp; Claude Code &nbsp; · &nbsp; Antigravity &nbsp; · &nbsp; Hermes</p>
  <p><a href="README.md">English</a> · <b>简体中文</b> · <a href="README.ja.md">日本語</a> · <a href="docs/start/README.md">🌐 更多语言</a></p>

  <p><a href="#start"><strong>快速开始</strong></a> &nbsp; / &nbsp; <a href="https://github.com/liuxiufan1-cell/crossmem/releases/download/v0.4.0/CrossMem-v0.4.0.zip">下载源码</a> &nbsp; / &nbsp; <a href="docs/RELEASE-v0.4.0.md#zh">版本亮点</a> &nbsp; / &nbsp; <a href="#tools">MCP</a></p>

  <p><a href="https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0"><code>v0.4.0</code></a> &nbsp; <code>Node.js 24 LTS</code> &nbsp; <code>SQLite FTS5</code> &nbsp; <code>Obsidian</code> &nbsp; <a href="LICENSE"><code>MIT</code></a></p>
</div>

在不同 AI 客户端之间继续工作。笔记、任务和检索索引保存在本机，云同步与云盘归档按需启用。

| 01 · 保存进度 | 02 · 查找依据 | 03 · 接续工作 |
| :--- | :--- | :--- |
| 把项目、已验证结果和下一步放在同一张卡里。 | 搜索本地笔记、历史版本和导入的对话。 | 核对最新版本和待办，再继续执行。 |

<p align="center"><img src="docs/images/overview-zh.png" width="100%" alt="使用示例数据的概览页" /></p>

<details>
<summary>🌐 更多语言的快速入门</summary>

[繁體中文](docs/start/zh-TW.md) · [한국어](docs/start/ko.md) · [Español](docs/start/es.md) · [Français](docs/start/fr.md) · [Deutsch](docs/start/de.md) · [Português (Brasil)](docs/start/pt-BR.md) · [Italiano](docs/start/it.md)

[Русский](docs/start/ru.md) · [العربية](docs/start/ar.md) · [हिन्दी](docs/start/hi.md) · [Bahasa Indonesia](docs/start/id.md) · [Tiếng Việt](docs/start/vi.md) · [Türkçe](docs/start/tr.md) · [ไทย](docs/start/th.md)

[Nederlands](docs/start/nl.md) · [Polski](docs/start/pl.md) · [Українська](docs/start/uk.md) · [فارسی](docs/start/fa.md) · [বাংলা](docs/start/bn.md) · [اردو](docs/start/ur.md) · [Bahasa Melayu](docs/start/ms.md)

[Filipino](docs/start/fil.md) · [Kiswahili](docs/start/sw.md) · [Svenska](docs/start/sv.md) · [Ελληνικά](docs/start/el.md) · [עברית](docs/start/he.md) · [Română](docs/start/ro.md) · [Čeština](docs/start/cs.md)

</details>

<a id="start"></a>
## 快速开始

在解压后的源码目录或 Git 仓库中运行以下命令。需要 Node.js 22.16 及以上的 22.x，或 Node.js 24 及以上，建议 24 LTS。Git 安装和更新需要 Git。首次启动时按引导检查笔记目录、选择可选模型、连接使用的客户端。只配置需要的客户端。

克隆仓库后运行。若已解压 ZIP，请在解压目录跳过前两行。

```sh
git clone --depth 1 https://github.com/liuxiufan1-cell/crossmem.git
cd crossmem
npm ci
npm run build
npm run setup -- --clients codex
npm run doctor
npm run ui
```

**选择客户端**

示例仅接入 Codex。可把 `codex` 换为 `claude`、`antigravity`、`hermes` 或以逗号分隔的列表。重启客户端，按提示核验插件与钩子。Claude 桌面端请在 Code 标签检查会话权限，聊天页显示本地 MCP 不等于 Code 已可用。Hermes 需要可用的模型服务。

**打开设置中心** · `npm run ui` &nbsp; · &nbsp; 设置界面语言 · English / 简体中文 / 日本語

## 试一次跨端接续

> **A**  ·  桌面布局已测完。请保存结果，下一步检查手机端导航。

> **B**  ·  继续任务 #42。上次检查了哪个布局，还有什么没做？

把 #42 换成设置中心显示的实际任务编号。

7 天未更新的任务进入休眠，完成 3 天后归档。记录不会因分类变化而删除。成果笔记保存失败可以重试。历史中只能找回实际提交过的内容。

**保存成果**  ·  提交阶段进展或完成任务时，可生成待核验的 Markdown 笔记。确认内容后再作为知识使用。

## 本地模型

增强检索的一键安装目前仅支持 Windows x64 的 CPU 环境，需 npm 和 curl.exe。无需独立显卡，macOS 和 Linux 可以使用基础检索。下表为首次安装的建议余量，索引与笔记另计。模型文件由 ModelScope 按需下载并校验 SHA-256，各档复用运行组件。

| 模型 | 建议整机内存 | 建议空闲磁盘 | 适用场景 |
| --- | --- | --- | --- |
| MiniLM · 135 MB | 8 GB | 1 GB | 日常短笔记，低资源占用 |
| E5 Base · 296 MB | 12 GB | 1.5 GB | 跨语言查询，均衡配置 |
| BGE-M3 · 587 MB | 16 GB | 2 GB | 多份证据、复杂跨语言检索 |

另有 E5 Small、E5 Large 兼容选项。下载失败时请查看当前阶段和原因，处理网络、权限或空间问题后重试。

> 图表按每张卡各接续一次估算，比较完整历史与当前摘要的差值，未计额外工具调用、推理和回答。

## 升级方式

升级前请备份状态目录、笔记和未提交的修改。Git 发行版使用 `npm run update`。源码 ZIP 不带 Git 历史，请在新目录解压，复用原来的 `--vault` 和 `--state` 路径。

[INSTALL_AGENT.md](docs/INSTALL_AGENT.md) · [install.ps1](install.ps1) · [install.sh](install.sh) · [config.example.json](config.example.json)

<a id="tools"></a>
## MCP 工具速查

<details>
<summary>MCP 工具速查 · v0.4.0</summary>

| 分类 | 工具名 | 大白话作用 |
| --- | --- | --- |
| 任务与检索 | `task_list` / `task_resume` / `task_history` | 列出任务、查找未完成任务和分段阅读历史 |
| 任务与检索 | `task_progress` | 提交实际进度，待办为空时结案 |
| 任务与检索 | `recover_context` / `read_history_turn` | 在本机补查并分段读取历史原文 |
| 任务与检索 | `search_legacy_history` / `check_update` | 查找已导入的旧记录，检查更新 |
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
| **维护与导入** | `rebuild_index` | 从 Markdown 笔记与历史快照重建本地 SQLite 全文索引 |
| **维护与导入** | `import_snapshot` | 导入 ChatGPT 导出的 `.zip` 文件并合并到本地问答快照 |
| **云端同步** | `cloud_sync_note` | 将单张笔记按需同步到 Supabase 云端 |
| **冷归档** | `archive_test` | 测试冷归档目录或网盘连接是否正常 |
| **冷归档** | `archive_list` | 查看已归档的冷文件清单 |
| **冷归档** | `archive_file` | 将大文件归档到冷存储并生成 SHA-256 校验清单（自动拦截密钥） |
| **冷归档** | `archive_download` | 从冷存储按文件名或校验值取回原始归档文件 |
| **界面与体检** | `open_crossmem_settings` / `system_status` | 打开可视化设置中心 / 一键查看本地、归档与云端状态 |

</details>

运行 `npm run doctor` 检查配置。模型缺失时仍可查关键词，遇到同名任务请用编号核对。

不要在提示或任务里粘贴凭据。脱敏规则不能识别所有敏感内容。备份目录和模型缓存应保留在仓库外。


[Changelog](CHANGELOG.md) · [MIT](LICENSE) · [Issues](https://github.com/liuxiufan1-cell/crossmem/issues)
