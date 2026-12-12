[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · Français

**Reprendre un projet dans un autre client**

Conservez sur votre ordinateur les résultats vérifiés et les prochaines étapes. Retrouvez la même fiche de tâche en changeant d’assistant.

## Installation rapide

Git · Node.js 24 LTS · npm

Remplacez `codex` par votre client. Redémarrez-le et vérifiez la configuration du module et des hooks.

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

## Reprendre un projet dans un autre client

> ① Enregistre les résultats vérifiés de ce projet et la prochaine étape.

> ② Reprends la tâche #42. Vérifie d’abord le projet et les étapes restantes.

Utilisez le numéro réel de la tâche. Seules les étapes enregistrées figurent dans l’historique.

## Modèles et mises à jour

La recherche par mots-clés fonctionne sans modèle. La recherche sémantique locale est disponible en option sous Windows x64. Sauvegardez vos notes, votre configuration et le dossier d’état avant la mise à jour.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**Langues de l’interface** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
