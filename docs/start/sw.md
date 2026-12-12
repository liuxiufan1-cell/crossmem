[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · Kiswahili

**Endelea na kazi kwenye programu nyingine**

Hifadhi maendeleo ya mradi, matokeo yaliyothibitishwa na hatua inayofuata kwenye kompyuta yako. Fungua kadi ileile ya kazi unapobadili msaidizi.

## Usakinishaji wa haraka

Git · Node.js 24 LTS · npm

Badilisha `codex` ili utumie jina la programu yako. Anzisha programu upya na uhakiki mipangilio ya programu-jalizi na hook.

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

## Endelea na kazi kwenye programu nyingine

> ① Hifadhi matokeo yaliyothibitishwa ya mradi huu na hatua inayofuata.

> ② Endelea na kazi #42. Hakiki mradi na kazi zilizobaki kwanza.

Tumia nambari halisi ya kazi. Historia ina taarifa zilizohifadhiwa pekee.

## Modeli na masasisho

Utafutaji wa maneno muhimu hauhitaji modeli. Windows x64 inaweza pia kutafuta kwa maana kwa kutumia modeli ya ndani. Hifadhi nakala za madokezo, mipangilio na folda ya hali kabla ya kusasisha.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**Lugha za kiolesura** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
