[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · فارسی

**ادامهٔ کار در برنامه‌ای دیگر**

<p dir="rtl">پیشرفت پروژه، نتایج بررسی‌شده و گام بعدی را روی رایانه ذخیره کنید. با تغییر دستیار همان کارت کار را باز کنید.</p>

## نصب سریع

Git · Node.js 24 LTS · npm

<p dir="rtl">به جای <code>codex</code> نام برنامهٔ خود را بنویسید. برنامه را دوباره اجرا کنید و تنظیمات افزونه و هوک‌ها را بررسی کنید.</p>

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

## ادامهٔ کار در برنامه‌ای دیگر

> ① نتایج تأییدشدهٔ این پروژه و گام بعدی را ذخیره کن.

> ② پیش از ادامهٔ کار #42، پروژه و کارهای باقی‌مانده را بررسی کن.

<p dir="rtl">شمارهٔ واقعی کار را وارد کنید. تاریخچه فقط شامل موارد ذخیره‌شده است.</p>

## مدل‌ها و به‌روزرسانی

<p dir="rtl">جست‌وجوی کلیدواژه به مدل نیاز ندارد. در Windows x64 می‌توانید جست‌وجوی معنایی محلی را فعال کنید. پیش از به‌روزرسانی از یادداشت‌ها، تنظیمات و پوشهٔ وضعیت نسخهٔ پشتیبان بگیرید.</p>

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**زبان‌های رابط** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
