[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · اردو

**دوسری ایپ میں کام جاری رکھیں**

<p dir="rtl">منصوبے کی پیش رفت، تصدیق شدہ نتائج اور اگلا مرحلہ اپنے کمپیوٹر پر محفوظ کریں۔ معاون بدلنے پر وہی ٹاسک کارڈ کھولیں۔</p>

## فوری تنصیب

Git · Node.js 24 LTS · npm

<p dir="rtl"><code>codex</code> کی جگہ اپنی ایپ کا نام لکھیں۔ ایپ دوبارہ چلائیں اور پلگ ان اور ہکس کی ترتیبات دیکھیں۔</p>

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

## دوسری ایپ میں کام جاری رکھیں

> ① اس منصوبے کے تصدیق شدہ نتائج اور اگلا مرحلہ محفوظ کرو۔

> ② ٹاسک #42 جاری رکھنے سے پہلے منصوبے اور باقی کام کی تصدیق کرو۔

<p dir="rtl">اپنے ٹاسک کا اصل نمبر استعمال کریں۔ تاریخ میں صرف محفوظ معلومات ہوتی ہیں۔</p>

## ماڈل اور اپ ڈیٹ

<p dir="rtl">کلیدی الفاظ کی تلاش کے لیے ماڈل ضروری نہیں۔ Windows x64 پر مقامی معنوی تلاش فعال کر سکتے ہیں۔ اپ ڈیٹ سے پہلے نوٹس، ترتیبات اور اسٹیٹ فولڈر کا بیک اپ لیں۔</p>

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**انٹرفیس کی زبانیں** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
