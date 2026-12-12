[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · Nederlands

**Ga verder in een andere client**

Bewaar de voortgang, gecontroleerde resultaten en volgende stap op je computer. Open dezelfde taakkaart als je van assistent wisselt.

## Snel aan de slag

Git · Node.js 24 LTS · npm

Vervang `codex` door je eigen client. Start de client opnieuw en controleer de plug-in en hooks.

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

## Ga verder in een andere client

> ① Sla de gecontroleerde resultaten van dit project en de volgende stap op.

> ② Ga verder met taak #42. Controleer eerst het project en wat er nog moet gebeuren.

Gebruik het echte taaknummer. De geschiedenis bevat alleen opgeslagen gegevens.

## Modellen en updates

Zoeken op trefwoorden werkt zonder model. Op Windows x64 kun je lokaal semantisch zoeken inschakelen. Maak vóór een update een back-up van je notities, instellingen en statusmap.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**Interfacetalen** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
