[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · Bahasa Melayu

**Sambung kerja dalam klien lain**

Simpan kemajuan projek, hasil yang disahkan dan langkah seterusnya pada komputer anda. Buka kad tugas yang sama apabila bertukar pembantu.

## Pemasangan pantas

Git · Node.js 24 LTS · npm

Gantikan `codex` dengan nama klien anda. Mulakan semula klien dan semak tetapan pemalam serta hook.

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

## Sambung kerja dalam klien lain

> ① Simpan hasil projek yang telah disahkan dan langkah seterusnya.

> ② Sambung tugas #42. Semak projek dan baki kerja dahulu.

Gunakan nombor tugas sebenar. Sejarah hanya memaparkan rekod yang disimpan.

## Model dan kemas kini

Carian kata kunci tidak memerlukan model. Windows x64 menyokong carian semantik setempat. Sandarkan nota, konfigurasi dan folder keadaan sebelum mengemas kini.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**Bahasa antara muka** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
