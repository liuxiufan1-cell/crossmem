[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · Español

**Retoma tu trabajo en otro cliente**

Guarda en tu equipo el avance del proyecto, las pruebas y el siguiente paso. Al cambiar de asistente, abre la misma ficha de tarea.

## Instalación rápida

Git · Node.js 24 LTS · npm

Sustituye `codex` por el cliente que uses. Reinicia el cliente y revisa el complemento y los hooks.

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

## Retoma tu trabajo en otro cliente

> ① Guarda los resultados comprobados de este proyecto y el siguiente paso.

> ② Retoma la tarea #42. Confirma primero el proyecto y lo que queda por hacer.

Usa el número real de la tarea. El historial solo incluye los avances guardados.

## Modelos y actualizaciones

La búsqueda por palabras clave funciona sin modelo. En Windows x64 puedes activar la búsqueda semántica local. Antes de actualizar, haz una copia de las notas, la configuración y la carpeta de estado.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**Idiomas de la interfaz** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
