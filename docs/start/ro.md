[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · Română

**Continuă lucrul în altă aplicație**

Păstrează pe calculator progresul proiectului, rezultatele verificate și pasul următor. Când schimbi asistentul, deschide aceeași fișă de lucru.

## Instalare rapidă

Git · Node.js 24 LTS · npm

Înlocuiește `codex` cu numele aplicației tale. Repornește aplicația și verifică extensia și setările pentru hookuri.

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

## Continuă lucrul în altă aplicație

> ① Salvează rezultatele verificate ale proiectului și următorul pas.

> ② Reia sarcina #42. Verifică mai întâi proiectul și ce a rămas de făcut.

Folosește numărul real al sarcinii. Istoricul cuprinde doar înregistrările salvate.

## Modele și actualizări

Căutarea după cuvinte-cheie funcționează fără model. În Windows x64 poți activa căutarea semantică locală. Înainte de actualizare, salvează o copie a notițelor, a configurației și a directorului de stare.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**Limbile interfeței** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
