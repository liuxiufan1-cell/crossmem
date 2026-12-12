[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · Deutsch

**Im anderen Client weiterarbeiten**

Speichere Projektstand, Prüfergebnisse und nächste Schritte lokal. Beim Wechsel zu einem anderen KI-Assistenten bleibt die Aufgabenkarte verfügbar.

## Schnellstart

Git · Node.js 24 LTS · npm

Ersetze `codex` durch deinen Client. Starte ihn neu und prüfe die Einstellungen für Plugin und Hooks.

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

## Im anderen Client weiterarbeiten

> ① Speichere die geprüften Ergebnisse dieses Projekts und den nächsten Schritt.

> ② Setze Aufgabe #42 fort. Prüfe zuerst das Projekt und die offenen Punkte.

Verwende die tatsächliche Aufgabennummer. Der Verlauf enthält nur gespeicherte Einträge.

## Modelle und Updates

Die Stichwortsuche funktioniert ohne Modell. Unter Windows x64 ist die lokale semantische Suche optional. Sichere vor dem Update Notizen, Konfiguration und Zustandsverzeichnis.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**Sprachen der Oberfläche** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
