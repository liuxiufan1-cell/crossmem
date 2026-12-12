[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · Svenska

**Fortsätt arbetet i en annan klient**

Spara projektets framsteg, verifierade resultat och nästa steg på datorn. Öppna samma uppgiftskort när du byter assistent.

## Snabbstart

Git · Node.js 24 LTS · npm

Byt ut `codex` mot namnet på din klient. Starta om klienten och kontrollera inställningarna för tillägg och krokar.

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

## Fortsätt arbetet i en annan klient

> ① Spara projektets verifierade resultat och nästa steg.

> ② Fortsätt med uppgift #42. Kontrollera först projektet och vad som återstår.

Ange uppgiftens riktiga nummer. Historiken innehåller bara sparade poster.

## Modeller och uppdateringar

Nyckelordssökning fungerar utan modell. I Windows x64 kan du aktivera lokal semantisk sökning. Säkerhetskopiera anteckningar, inställningar och tillståndsmappen före uppdatering.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**Gränssnittsspråk** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
