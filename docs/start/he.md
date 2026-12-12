[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · עברית

**המשך עבודה ביישום אחר**

<p dir="rtl">שמרו במחשב את התקדמות הפרויקט, את התוצאות שאומתו ואת השלב הבא. כשמחליפים עוזר אפשר לפתוח את אותו כרטיס משימה.</p>

## התקנה מהירה

Git · Node.js 24 LTS · npm

<p dir="rtl">החליפו את <code>codex</code> בשם היישום שלכם. הפעילו אותו מחדש ובדקו את הגדרות התוסף והחיבורים.</p>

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

## המשך עבודה ביישום אחר

> ① שמור את התוצאות המאומתות של הפרויקט ואת השלב הבא.

> ② המשך במשימה #42. בדוק תחילה את הפרויקט ואת השלבים שנותרו.

<p dir="rtl">השתמשו במספר המשימה האמיתי. ההיסטוריה כוללת רק רשומות שנשמרו.</p>

## מודלים ועדכונים

<p dir="rtl">חיפוש לפי מילות מפתח אינו דורש מודל. ב־Windows x64 אפשר להפעיל חיפוש סמנטי מקומי. לפני עדכון גבו את ההערות, ההגדרות ותיקיית המצב.</p>

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**שפות הממשק** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
