[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · Filipino

**Ipagpatuloy ang trabaho sa ibang app**

I-save sa iyong computer ang progreso, mga nasuring resulta at susunod na hakbang. Buksan ang parehong task card kapag nagpalit ng assistant.

## Mabilis na pag-install

Git · Node.js 24 LTS · npm

Palitan ang `codex` ng pangalan ng app na ginagamit mo. I-restart ang app at suriin ang mga setting ng plugin at hook.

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

## Ipagpatuloy ang trabaho sa ibang app

> ① I-save ang nasuring resulta ng proyektong ito at ang susunod na hakbang.

> ② Ipagpatuloy ang gawain #42. Suriin muna ang proyekto at mga natitirang hakbang.

Gamitin ang aktuwal na numero ng gawain. Mga na-save na tala lang ang nasa history.

## Mga modelo at update

Hindi kailangan ng modelo para maghanap gamit ang mga keyword. Sa Windows x64, puwede ring maghanap batay sa kahulugan gamit ang lokal na modelo. I-back up ang mga tala, configuration at folder ng estado bago mag-update.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**Mga wika ng interface** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
