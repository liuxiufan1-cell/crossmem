[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · ไทย

**ทำงานต่อในแอปอื่น**

บันทึกความคืบหน้า ผลการตรวจสอบ และขั้นตอนถัดไปไว้ในเครื่อง เมื่อเปลี่ยนผู้ช่วยก็เปิดการ์ดงานเดิมได้

## ติดตั้งอย่างรวดเร็ว

Git · Node.js 24 LTS · npm

เปลี่ยน `codex` เป็นชื่อแอปที่ใช้ เปิดแอปใหม่แล้วตรวจสอบการตั้งค่าปลั๊กอินและฮุก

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

## ทำงานต่อในแอปอื่น

> ① บันทึกผลที่ตรวจสอบแล้วของโครงการนี้และขั้นตอนถัดไป

> ② ทำงาน #42 ต่อ โดยตรวจสอบโครงการและงานที่เหลือก่อน

แทนที่ด้วยหมายเลขงานจริง ประวัติจะแสดงเฉพาะข้อมูลที่บันทึกไว้

## โมเดลและการอัปเดต

ค้นหาด้วยคำสำคัญได้โดยไม่ต้องใช้โมเดล บน Windows x64 เปิดการค้นหาตามความหมายในเครื่องได้ สำรองโน้ต การตั้งค่า และโฟลเดอร์สถานะก่อนอัปเดต

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**ภาษาที่ใช้ในหน้าจอ** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
