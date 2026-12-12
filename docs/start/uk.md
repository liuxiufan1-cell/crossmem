[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · Українська

**Продовжуйте роботу в іншому клієнті**

Зберігайте перебіг роботи, перевірені результати й наступні кроки на комп’ютері. Після зміни асистента відкрийте ту саму картку завдання.

## Швидке встановлення

Git · Node.js 24 LTS · npm

Замініть `codex` на назву свого клієнта. Перезапустіть клієнт і перевірте налаштування плагіна та хуків.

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

## Продовжуйте роботу в іншому клієнті

> ① Збережи перевірені результати проєкту й наступний крок.

> ② Продовж завдання #42. Спочатку перевір проєкт і незавершені кроки.

Вкажіть справжній номер завдання. Історія містить лише збережені записи.

## Моделі й оновлення

Пошук за ключовими словами працює без моделі. У Windows x64 можна ввімкнути локальний семантичний пошук. Перед оновленням створіть резервну копію нотаток, налаштувань і каталогу стану.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**Мови інтерфейсу** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
