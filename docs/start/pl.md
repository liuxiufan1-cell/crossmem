[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · Polski

**Kontynuuj pracę w innym kliencie**

Zapisuj postępy projektu, sprawdzone wyniki i następne kroki na komputerze. Po zmianie asystenta otwórz tę samą kartę zadania.

## Szybka instalacja

Git · Node.js 24 LTS · npm

Zamiast `codex` wpisz nazwę używanego klienta. Uruchom go ponownie i sprawdź ustawienia wtyczki i hooków.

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

## Kontynuuj pracę w innym kliencie

> ① Zapisz sprawdzone wyniki projektu i następny krok.

> ② Wznów zadanie #42. Najpierw sprawdź projekt i pozostałe kroki.

Użyj rzeczywistego numeru zadania. Historia obejmuje tylko zapisane wpisy.

## Modele i aktualizacje

Wyszukiwanie słów kluczowych działa bez modelu. W Windows x64 możesz włączyć lokalne wyszukiwanie semantyczne. Przed aktualizacją wykonaj kopię notatek, konfiguracji i katalogu stanu.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**Języki interfejsu** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
