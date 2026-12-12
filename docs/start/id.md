[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · Bahasa Indonesia

**Lanjutkan pekerjaan di klien lain**

Simpan kemajuan proyek, hasil pemeriksaan, dan langkah berikutnya di komputer Anda. Buka kartu tugas yang sama saat berganti asisten.

## Instalasi cepat

Git · Node.js 24 LTS · npm

Ganti `codex` dengan nama klien Anda. Mulai ulang klien dan periksa pengaturan plugin serta hook.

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

## Lanjutkan pekerjaan di klien lain

> ① Simpan hasil proyek yang sudah diverifikasi dan langkah berikutnya.

> ② Lanjutkan tugas #42. Periksa dulu proyek dan pekerjaan yang tersisa.

Gunakan nomor tugas yang sebenarnya. Riwayat hanya memuat catatan yang tersimpan.

## Model dan pembaruan

Pencarian kata kunci tidak memerlukan model. Windows x64 mendukung pencarian semantik lokal opsional. Cadangkan catatan, konfigurasi, dan folder status sebelum memperbarui.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**Bahasa antarmuka** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
