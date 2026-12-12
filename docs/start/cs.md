[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · Čeština

**Pokračujte v jiném klientu**

Uložte si do počítače průběh projektu, ověřené výsledky a další krok. Po změně asistenta otevřete stejnou kartu úkolu.

## Rychlá instalace

Git · Node.js 24 LTS · npm

Nahraďte `codex` názvem svého klienta. Restartujte ho a zkontrolujte nastavení pluginu a hooků.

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

## Pokračujte v jiném klientu

> ① Ulož ověřené výsledky projektu a další krok.

> ② Pokračuj v úkolu #42. Nejprve ověř projekt a zbývající práci.

Použijte skutečné číslo úkolu. Historie obsahuje jen uložené záznamy.

## Modely a aktualizace

Vyhledávání podle klíčových slov funguje bez modelu. Ve Windows x64 můžete zapnout místní sémantické vyhledávání. Před aktualizací zálohujte poznámky, konfiguraci a složku stavu.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**Jazyky rozhraní** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
