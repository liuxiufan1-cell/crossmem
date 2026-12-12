[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · Português (Brasil)

**Continue o trabalho em outro cliente**

Guarde no computador o progresso do projeto, os resultados verificados e os próximos passos. Ao trocar de assistente, abra o mesmo cartão de tarefa.

## Instalação rápida

Git · Node.js 24 LTS · npm

Troque `codex` pelo cliente que você usa. Reinicie o cliente e confira o plugin e os hooks.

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

## Continue o trabalho em outro cliente

> ① Salve os resultados verificados deste projeto e a próxima etapa.

> ② Retome a tarefa #42. Confira primeiro o projeto e as pendências.

Use o número real da tarefa. O histórico contém apenas o progresso salvo.

## Modelos e atualizações

A busca por palavras-chave não exige modelo. No Windows x64, você pode ativar a busca semântica local. Antes de atualizar, faça backup das notas, da configuração e da pasta de estado.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**Idiomas da interface** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
