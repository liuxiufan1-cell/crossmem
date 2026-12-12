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

## 任务卡

单端和跨端使用同一张卡。新建未完成任务时用 handoff_save 保存实际项目目录、已验证结果和下一步。接续时先用原始问题调用 task_resume，核对目录、任务目标和当前进度。仅询问状态时只读。若已知任务编号，可以传入 # 加来源编号精确找回未完成的任务，含休眠任务。task_list 可按状态和内容查找。摘要不够时调用 task_history，指定 source、revision 及 field（evidence、pending 或 title），按 nextOffset 分段读取。

每完成一个可验证的阶段，使用 task_progress 提交实际目录、读取时的 source、revision、结果 evidence 和剩余工作 pending。记录可用独立行标注目标、环境、原因、失败尝试、方案、验证和来源，只写有证据的内容，不提交凭据。任务全部结束时 pending 为空。版本冲突时重读，避免覆盖。返回 notePending 时进度已保存，可在设置页重试入库，无需另建任务。

## 检索不足时如何查证

- 先用原问题进行本地检索。可信结果足够时停止，普通闲聊不调用恢复工具。
- 需要历史信息但结果为空、相互冲突、缺少关键条件或本地模型不可用时，调用 recover_context，scope 使用 task 或 knowledge，query 保持原问题，variants 提供一到三个译名、原词、文件名、报错或拆开后的关键词。任务候选编号可以放在 sources 里。不要传入凭据。
- 任务用 task_history 核对历史命中的版本、当前结果和待办。仅当目标唯一且符合原请求时，用原问题和 confirm 中的 source、revision 再调用 task_resume。变更、完结或范围不符时重新核对。不要把候选、旧版本、另一项目或归档对话当作执行依据。
- 知识用 read_note、read_history_turn 的 limit 和 offset 阅读必要片段。必要时查 search_legacy_history 和当前项目文件。相关证据仍不足时再换一个角度查找，不重复同一查询。数据源故障应明示，不将故障当作资料不存在。
- 只有影响答案或执行的关键信息仍不能确定时，才询问用户最小必要问题。需要区分多个项目时列出标题和差异，不要求重述全部背景。
