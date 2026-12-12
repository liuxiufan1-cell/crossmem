[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · Русский

**Продолжайте работу в другом клиенте**

Храните ход работы, результаты проверок и следующие шаги на своём компьютере. При смене помощника откройте ту же карточку задачи.

## Быстрая установка

Git · Node.js 24 LTS · npm

Замените `codex` на имя своего клиента. Перезапустите клиент и проверьте настройки плагина и хуков.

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

## Продолжайте работу в другом клиенте

> ① Сохрани проверенные результаты проекта и следующий шаг.

> ② Продолжи задачу #42. Сначала проверь проект и оставшиеся шаги.

Подставьте номер своей задачи. В истории есть только сохранённые записи.

## Модели и обновления

Для поиска по словам модель не нужна. В Windows x64 можно включить локальный семантический поиск. Перед обновлением сделайте резервную копию заметок, настроек и каталога состояния.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**Языки интерфейса** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
