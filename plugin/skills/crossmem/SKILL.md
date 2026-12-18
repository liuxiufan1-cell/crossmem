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

日常操作默认不额外调用 CrossMem 工具。普通追问沿用当前对话。本轮已有与请求匹配、来源可靠的完整任务预览，或 unchanged=true 且对应完整预览仍可见时，跳过 task_resume。明确接力和只读进度也适用。跨端接续、指定 #来源编号（含休眠任务）、切换任务或执行前缺少最新依据时，若本轮没有这样的预览，用原问题调用 task_resume，并提供已知的 cwd 和 previousSource。执行前核对目录、目标、版本、证据和 plan.blockedBy。仅询问状态时只读，可用 task_list 按状态和内容查找。

仅从仍可见的完整预览原样传入 known。收到 unchanged=true 时复用对应预览并核对版本与阻塞项，缺少原预览时省略 known 重新读取。truncated=true 表示预览已截短。缺少关键依据时，用 task_history 指定 source、revision 及 field（evidence、pending 或 title），按 nextOffset 分段读取。

正常运行的 Stop 钩子负责本地记录普通进展。localStop=true 说明本轮已匹配可本地记录的任务。正常回答时简述已验证的结果和剩余工作即可，普通测试及阶段检查无需额外调用工具保存或确认。标记不代表已保存。关键决定、重要失败、正式交接及最终完成才主动调用一次 task_progress。钩子不可用且确需保存时再显式提交。提交实际目录、观察到的 source 和 revision、简短新增证据 evidence。待办不变可省略 pending，明确完成时才传空字符串。成功回执默认只返回 ok 和 revision，需笔记路径时传 detail=true。不要重复提交已保存的同一进展，也不要粘贴整段聊天。记录可用独立行标注目标、环境、原因、失败尝试、方案、验证和来源，只写有证据的内容，不提交凭据。任务全部结束时 pending 为空。版本冲突时重读，避免覆盖。返回 notePending 时进度已保存，可在设置页重试入库，无需另建任务。

单端和跨端使用同一张卡。普通工作有明确下一步且 Stop 正常运行时，交由本地记录。仅需显式新建未完成任务时用 handoff_save 保存实际项目目录、已验证结果和下一步。

## 检索不足时如何查证

- 遵守用户要求的知识库检索规则。优先复用本轮可信的知识召回，必要时用原问题查本地知识库。提示内容重复但原文不可见且确实需要时，补查知识或历史记忆。可信结果足够时停止，普通闲聊不调用恢复工具。
- 仅在需要历史信息且关键证据缺失或冲突时调用 recover_context。scope 使用 task 或 knowledge，query 保持原问题，variants 提供一到三个译名、原词、文件名、报错或拆开后的关键词。任务候选编号可以放在 sources 里。不要传入凭据。
- 任务用 task_history 核对历史命中的版本、当前结果和待办。仅当目标唯一且符合原请求时，用原问题和 confirm 中的 source、revision 再调用 task_resume。变更、完结或范围不符时重新核对。不要把候选、旧版本、另一项目或归档对话当作执行依据。
- 知识用 read_note、read_history_turn 的 limit 和 offset 阅读必要片段。必要时查 search_legacy_history 和当前项目文件。相关证据仍不足时再换一个角度查找，不重复同一查询。数据源故障应明示，不将故障当作资料不存在。
- 只有影响答案或执行的关键信息仍不能确定时，才询问用户最小必要问题。需要区分多个项目时列出标题和差异，不要求重述全部背景。

## 任务关系与纠错

新建任务、子任务和关联任务需区分。handoff_save 的 plan 可传 parent、dependsOn、related 的同项目编号及 priority。确认属于独立任务时才使用 separate。存在未完成的依赖时说明原因，不自动切换目标。用户纠错或调整关系时用 task_edit 并写明 reason，传实际目录和最新 revision。省略未改的字段，禁止用摘要覆盖完整进度。完成建议和中断提示都需要复核。

## 可复用知识

普通提炼由本地规则负责。出现值得复用的复杂经验且当前任务已有实际证据时，用 knowledge_candidates 按主题或 #来源编号检查候选。先核对 task_history 中的最新 evidence 和适用条件，再按需调用 knowledge_propose。提交 source、revision、8 至 600 字符的逐字脱敏原文 quote 和 lesson，包含主题 title、可复用做法 solution 与验证结果 verification。按已有证据填写条件 conditions、原因 cause、无效尝试 failed、参考资料 references 和现有分类 category。不能凭空补充测试、把用户转述当作证实的事实或上传原始对话。普通进度无需调用。候选仅供复核，合并、替换与核验由用户在「知识沉淀」页决定。

## 全局身份与来源

当已有目录、确实需要区分重复资料或追溯来源时，可调用 identity_lookup，query 传名称、全局 UUID 或 #任务编号，id 传目录 UUID 查看关联和版本指纹。目录按需更新，先检查更新时间。新编号不能替代 task_resume 需要的任务来源编号。相同内容与相似标题只是比对证据，不自行删除、覆盖或合并原件。跨设备清单仅用于用户发起的本地比对。
