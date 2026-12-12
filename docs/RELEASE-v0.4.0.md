# CrossMem v0.4.0 · Task cards and multilingual search

[English](#en) · [简体中文](#zh) · [日本語](#ja) · [🌐 Quick starts](https://github.com/liuxiufan1-cell/crossmem/tree/v0.4.0/docs/start)

<a id="en"></a>
## English

**Save progress in one client and resume it in another.** Each task card keeps the project, evidence, next step and revision together. Try “Resume task #42” with the number shown in your dashboard.

- **Task history.** Follow each handoff in the project timeline. Review notes created from recorded milestones and completed tasks. Tasks go dormant after seven days without progress and move to the archive three days after completion. The records remain available.
- **Local search.** Use keywords or choose MiniLM, E5 Base or BGE-M3. The model installer runs on Windows x64. Ambiguous matches can be checked against project details, earlier revisions and source notes.
- **Settings.** Follow the first-run guide, preview task matches, view model download progress and explore activity charts. The Token panel estimates the difference between full history and the latest summary for one resume per task. It excludes extra queries and answers.
- **Documentation.** Read the [English guide](https://github.com/liuxiufan1-cell/crossmem/blob/v0.4.0/README.md) or select a localized quick start. The app interface supports English, Simplified Chinese and Japanese.

**Install or update.** Use Node.js 22.x from 22.16, or Node.js 24+ with npm. For a fresh install, extract `CrossMem-v0.4.0.zip` and follow the README. For a Git installation, back up your configuration, state, notes and edits, then run `npm run update`. Restart your clients and run `npm run doctor` and `npm run ui`.

<a id="zh"></a>
## 简体中文

**在一个客户端保存进度，换到另一个客户端接着做。** 任务卡把项目、验证记录、下一步和版本放在一起。用设置中心的实际编号试试“继续任务 #42”。

- **项目时间线**。按版本查看每次接续和阶段成果，核验自动生成的笔记。任务 7 天无进展进入休眠，完成 3 天后归档，仍可查阅历史。
- **本地检索**。可用关键词查找，也可在 Windows x64 上按需安装 MiniLM、E5 Base 或 BGE-M3。匹配不明确时，可以核对项目、历史版本和笔记原文。
- **设置中心**。新增首次引导、接续预检、模型下载进度和活动图表。Token 面板按每张卡各接续一次，估算完整历史与最新摘要的差值，不计额外查询和回答。
- **多语言文档**。阅读[中文指南](https://github.com/liuxiufan1-cell/crossmem/blob/v0.4.0/README.zh-CN.md)或选择其他语言的快速入门。设置界面提供简体中文、英语和日语。

**安装与升级**。使用 Node.js 22.16 及以上的 22.x，或 Node.js 24 及以上，并安装 npm。首次使用请解压 `CrossMem-v0.4.0.zip`，按 README 操作。Git 用户先备份配置、状态目录、笔记和本地修改，再运行 `npm run update`。重启客户端后运行 `npm run doctor` 和 `npm run ui`。

<a id="ja"></a>
## 日本語

**作業の進捗を保存し、別のクライアントで再開できます。** タスクカードにプロジェクト、確認結果、次の作業、版をまとめました。設定画面の実際の番号を使って「タスク #42 を再開して」と依頼できます。

- **プロジェクト履歴**。引き継ぎと成果を版ごとにたどり、自動作成されたノートを確認できます。7日間更新のないタスクは休止し、完了から3日後にアーカイブされます。履歴は残ります。
- **ローカル検索**。キーワードで検索できるほか、Windows x64 では MiniLM、E5 Base、BGE-M3 を導入できます。候補が曖昧な場合はプロジェクト、過去の版、ノートの原文を照合できます。
- **設定画面**。初回ガイド、再開候補の確認、モデルのダウンロード進捗、活動グラフを追加しました。トークン表示は各タスクを1回ずつ再開した場合の全履歴と最新要約の差の推定値です。追加検索と回答は含みません。
- **多言語ドキュメント**。[日本語ガイド](https://github.com/liuxiufan1-cell/crossmem/blob/v0.4.0/README.ja.md)と各言語のクイックスタートを用意しました。画面表示は日本語、英語、簡体字中国語に対応します。

**導入と更新**。Node.js 22.16 以降の 22.x または 24 以上と npm が必要です。初めて使う場合は `CrossMem-v0.4.0.zip` を展開して README に従ってください。Git 版は設定、状態ディレクトリ、ノート、ローカルの変更をバックアップしてから `npm run update` を実行します。クライアントを再起動し、`npm run doctor` と `npm run ui` で確認できます。
