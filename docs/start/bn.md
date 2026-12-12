[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · বাংলা

**অন্য ক্লায়েন্টে কাজ চালিয়ে যান**

প্রকল্পের অগ্রগতি, যাচাই করা ফলাফল ও পরের ধাপ নিজের কম্পিউটারে রাখুন। সহকারী বদলালে একই কাজের কার্ড খুলুন।

## দ্রুত ইনস্টল

Git · Node.js 24 LTS · npm

`codex`-এর জায়গায় আপনার ক্লায়েন্টের নাম দিন। ক্লায়েন্ট আবার চালু করে প্লাগইন ও হুকের সেটিংস দেখুন।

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

## অন্য ক্লায়েন্টে কাজ চালিয়ে যান

> ① এই প্রকল্পের যাচাই করা ফলাফল ও পরের ধাপ সংরক্ষণ করো।

> ② কাজ #42 আবার শুরুর আগে প্রকল্প ও বাকি কাজ যাচাই করো।

কাজের আসল নম্বর ব্যবহার করুন। ইতিহাসে কেবল সংরক্ষিত তথ্য থাকে।

## মডেল ও আপডেট

কীওয়ার্ড দিয়ে খুঁজতে মডেল লাগে না। Windows x64-এ স্থানীয়ভাবে অর্থভিত্তিক অনুসন্ধান চালু করা যায়। আপডেটের আগে নোট, সেটিংস ও স্টেট ফোল্ডারের ব্যাকআপ নিন।

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**ইন্টারফেসের ভাষা** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
