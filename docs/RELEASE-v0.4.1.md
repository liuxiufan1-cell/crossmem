# CrossMem v0.4.1 · Local recall and usage reporting

[English](#en) · [简体中文](#zh) · [日本語](#ja) · [Quick starts](https://github.com/liuxiufan1-cell/crossmem/tree/v0.4.1/docs/start)

<a id="en"></a>
## English

**Resume work with fewer repeated lookups.** CrossMem reuses a matching preview while it is still visible. It refreshes changed tasks and dependencies, and asks for more evidence when a match is uncertain. Routine progress can be recorded locally at the end of a turn. Critical decisions, formal handoffs and completion may still require a tool call.

- **Usage and savings.** Expand Codex, Claude Code or Antigravity to see available response counts, input, output, cache reads and MCP activity. The dashboard compares injected text before and after deduplication. Task-history savings are a separate simulation. Token definitions vary by client. None of these figures measures a subscription charge.
- **Local data.** For supported hooks, CrossMem reads the current session log locally to identify usage, keeping daily totals and temporary deduplication fingerprints. Missing or delayed logs can leave gaps. On Antigravity, if a normal Stop event omits the reply, CrossMem can use the matching final answer from the local transcript for progress capture. No online balance check is performed.
- **Task management and storage.** Link prerequisites and subtasks, set priorities and correct a record with revision history. Review suggested lessons, trace sources and reversibly group duplicate results. This release also adds optional Windows DPAPI protection for saved originals, storage summaries, write safeguards and stricter S3/R2 configuration checks.

**Upgrade.** Back up your settings, state directory, notes and local changes first. Git installations can run `npm run update`. For a ZIP installation, verify `CrossMem-v0.4.1.zip` against `SHA256SUMS.txt`, extract into a new folder and follow the [English guide](https://github.com/liuxiufan1-cell/crossmem/blob/v0.4.1/README.md). Use Node.js 22.x from 22.16 or Node.js 24+ with npm. After rebuilding, reapply only the clients you want enabled using the original state and vault locations. Restart those clients, then run `npm run doctor` and `npm run ui`.

**Validation limits.** In a small synthetic live exercise, Codex answered all three questions on retest. Antigravity answered two of three after one tool request was denied. The Claude Code check stopped at expired authentication. Client behavior varies, and extra calls remain possible.

<a id="zh"></a>
## 简体中文

**接续任务时减少重复查询。** 本轮已有可核验的任务预览时，优先复用。任务或依赖变化后重新读取，目标不明确时保留核验。普通进展可由本地钩子在回复结束后记录，关键决定、正式交接和结项仍可能需要工具调用。

- **用量与节省。** 展开 Codex、Claude Code 或 Antigravity，可查看能核实的模型响应数、输入、输出、缓存和 MCP 活动。去重节省按自动注入前后的文本差额估算，任务历史模拟单独列出。各端计数口径不同，这些数字不能换算成会员扣费。
- **本地数据。** 支持的钩子从当前会话日志读取用量字段，本机保留每日汇总和临时去重指纹。缺少日志或日志写入延迟时可能漏计。Antigravity 正常结束但未提供答复正文时，可从匹配的本地会话提取最终答复，用于记录进展。不联网查询余额。
- **任务与存储。** 支持子任务、前置依赖、优先级和保留修订历史的纠错。可审核经验候选、查看资料来源、撤销重复结果折叠。新增可选的 Windows DPAPI 原件保护、容量统计、写入保护和更严格的 S3/R2 配置校验。

**升级方法。** 先备份配置、状态目录、笔记和本地修改。Git 安装可运行 `npm run update`。ZIP 安装请用 `SHA256SUMS.txt` 校验 `CrossMem-v0.4.1.zip`，解压到新目录后参考[中文指南](https://github.com/liuxiufan1-cell/crossmem/blob/v0.4.1/README.zh-CN.md)。使用 Node.js 22.16 及以上的 22.x，或 Node.js 24 及以上，并安装 npm。更新构建后，沿用原状态目录和知识库路径，只为希望启用的客户端重新应用接入设置。重启对应客户端，再运行 `npm run doctor` 和 `npm run ui`。

**验证范围。** 少量合成题的真实客户端测试中，Codex 复测答对 3/3，Antigravity 答对 2/3，其中一次工具请求被拒。Claude Code 因登录过期未完成实测。不同环境仍可能出现额外调用。

<a id="ja"></a>
## 日本語

**タスク再開時の重複検索を減らしました。** 内容を確認できるプレビューは再利用し、タスクや依存関係に変更があれば再取得します。候補が複数ある場合は確認を優先します。通常の進捗は応答終了時にローカルで記録できます。重要な決定、正式な引き継ぎ、完了の記録にはツールの呼び出しが必要な場合があります。

- **使用量と削減量。** Codex、Claude Code、Antigravity の各行を開くと、取得できた応答回数、入力、出力、キャッシュ、MCP の使用状況を確認できます。重複削減量は自動挿入するテキストの差から推定し、履歴の要約による試算は別に表示します。集計方法はクライアントによって異なるため、契約プランの消費量には換算できません。
- **ローカルデータ。** 対応するフックは現在のセッションログから使用量を読み取り、日別集計と重複防止用の一時的なハッシュを端末に保存します。ログの欠落や書き込みの遅延により集計できないことがあります。Antigravity の正常終了時に応答本文がない場合は、該当セッションの最終回答を進捗記録に利用できます。残量をオンラインで照会することはありません。
- **タスクと保存機能。** サブタスク、前提条件、優先度、変更履歴を残す訂正に対応しました。知識の候補を確認し、出典をたどり、重複結果のまとめ表示を解除できます。Windows DPAPI による任意の原本保護、容量の集計、書き込み保護、S3/R2 設定の検証も追加しました。

**更新方法。** 設定、状態ディレクトリ、ノート、ローカルの変更をバックアップしてください。Git 版では `npm run update` を実行できます。ZIP 版は `SHA256SUMS.txt` で `CrossMem-v0.4.1.zip` を検証し、新しいフォルダーに展開して[日本語ガイド](https://github.com/liuxiufan1-cell/crossmem/blob/v0.4.1/README.ja.md)に従ってください。Node.js 22.16 以降の 22.x または 24 以上と npm が必要です。ビルド後は既存の状態ディレクトリと保管庫を指定し、使用するクライアントだけに設定を再適用してください。対象クライアントを再起動し、`npm run doctor` と `npm run ui` を実行してください。

**検証範囲。** 少数の模擬問題を実際のクライアントで検証しました。Codex は再テストで 3 問中 3 問、Antigravity は 3 問中 2 問に正解しました。Antigravity ではツール要求が 1 回拒否され、Claude Code は認証の期限切れにより未完了です。環境によっては追加の呼び出しが発生します。
