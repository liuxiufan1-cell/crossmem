---
name: crossmem
description: 本地优先的三端共享记忆与个人知识库插件（Antigravity / Claude Code / Codex），支持知识检索、历史对话检索、核验晋升、跨端接力棒、按需 Supabase 云同步与 Google Drive 冷归档。
---

# CrossMem 三端共享记忆与个人知识库

CrossMem 为 **Antigravity**、**Claude Code** 和 **Codex** 提供统一、Local-First 的个人知识库与跨端记忆能力，所有检索优先走本地 SQLite FTS5 索引。

## 核心工具分工

1. **知识与历史检索（优先使用）**
   - `search_knowledge`：本地 FTS5 + 同义词扩展检索（排序权重：`verified > handbook > unverified`，自动隔离 `archived`）；按需可传 `include_cloud: true` 联合查询云端。
   - `search_history`：离线检索压缩后的 ChatGPT 历史对话快照（`conv-turns.jsonl.gz`）。
   - `search_legacy_history`：按关键词、记录类型、记录 ID 或会话 ID 查询已建立索引的旧版历史，返回记录标识与时间。
   - `list_notes` / `read_note`：按目录分类或相对路径浏览与读取 Markdown 笔记。
2. **笔记写入与核验晋升**
   - `write_note`：新建、覆盖或追加笔记（自动留存修改前快照备份并重建本地索引）。
   - `verify_note`：将 `unverified` 笔记晋升为 `verified`，提高后续检索排序。
   - `ingest_note`：将外部学习资料或排错记录整理写入知识库并建立索引。
   - `generate_review_quiz`：从非归档笔记生成复习测验清单。
3. **跨端自动精简记忆与接力棒（Handoff & Memories）**
   - **自动机制**：每次对话结束（`Stop` 钩子）自动按项目抓取并精简记忆写入 `session-memories.db`；新对话（`SessionStart`）自动注入项目近期记忆；提问前自动联动检索。
   - `search_memories` / `save_memory`：显式检索或保存跨端项目精简记忆。
   - `handoff_save`：保存当前项目的进度、卡点与下一步，供其他客户端接续。
   - `handoff_load`：读取接力棒；传 `clear: true` 可在接手后清理手动接力棒与自动断点。
4. **按需云同步与冷归档维护**
   - `system_status`：查看本地索引、历史快照、Supabase 云端与冷归档状态。
   - `cloud_sync_note`：按需将单张本地笔记同步到 Supabase 云端（不进行后台轮询）。
   - `import_snapshot`：导入或增量合并新的 ChatGPT 导出 ZIP 并重建本地索引。
   - `rebuild_index`：手动全量重建本地 SQLite FTS5 索引。
   - `archive_test` / `archive_list` / `archive_file` / `archive_download`：管理冷归档目录/云盘的连通性检查、列表、SHA-256 校验上传与下载。
