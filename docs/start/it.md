[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · Italiano

**Riprendi il lavoro in un altro client**

Conserva sul computer lo stato del progetto, le verifiche e i prossimi passi. Quando cambi assistente puoi aprire la stessa scheda.

## Installazione rapida

Git · Node.js 24 LTS · npm

Sostituisci `codex` con il client in uso. Riavvia il client e controlla il plugin e gli hook.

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

## Riprendi il lavoro in un altro client

> ① Salva i risultati verificati di questo progetto e il prossimo passo.

> ② Riprendi l’attività #42. Controlla prima il progetto e le attività in sospeso.

Usa il numero effettivo della scheda. La cronologia contiene solo i dati salvati.

## Modelli e aggiornamenti

La ricerca per parole chiave non richiede modelli. Su Windows x64 puoi attivare la ricerca semantica locale. Prima di aggiornare, salva una copia delle note, della configurazione e della cartella di stato.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**Lingue dell’interfaccia** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
