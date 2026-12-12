[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · 繁體中文

**跨用戶端接續工作**

把專案進度、驗證結果與下一步留在本機。換到另一個 AI 用戶端時，可以直接從任務卡接手。

## 快速安裝

Git · Node.js 24 LTS · npm

將 `codex` 換成你使用的用戶端。安裝後重新啟動用戶端，並確認外掛與掛鉤設定。

```sh
git clone --depth 1 https://github.com/liuxiufan1-cell/crossmem.git
cd crossmem
npm ci
npm run build
npm run setup -- --clients codex
npm run doctor
npm run ui
```

| Codex | Claude Code | Antigravity | Hermes |
| :---: | :---: | :---: | :---: |
| `codex` | `claude` | `antigravity` | `hermes` |

## 跨用戶端接續工作

> ① 儲存這個專案已驗證的結果和下一步。

> ② 繼續任務 #42，先確認專案和待辦事項。

請換成實際編號。只有已儲存的進度才會出現在歷史中。

## 模型與更新

關鍵字搜尋不需要模型。Windows x64 可選本機語意搜尋。更新前先備份筆記、設定與狀態目錄。

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**介面語言** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
