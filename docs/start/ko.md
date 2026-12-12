[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · 한국어

**다른 클라이언트에서 작업 이어가기**

프로젝트의 진행 상황과 확인한 결과를 로컬에 저장하세요. 다른 AI 클라이언트에서도 작업 카드로 다음 단계를 확인할 수 있습니다.

## 빠른 설치

Git · Node.js 24 LTS · npm

`codex`를 사용하는 클라이언트 이름으로 바꾸세요. 설치 후 클라이언트를 다시 시작하고 플러그인과 훅 설정을 확인하세요.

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

## 다른 클라이언트에서 작업 이어가기

> ① 이 프로젝트에서 확인한 결과와 다음 작업을 저장해 줘.

> ② 작업 #42를 이어서 진행하기 전에 프로젝트와 남은 작업을 확인해 줘.

실제 작업 번호를 사용하세요. 기록에는 저장된 내용만 표시됩니다.

## 모델과 업데이트

키워드 검색에는 모델이 필요 없습니다. Windows x64에서는 로컬 의미 검색도 사용할 수 있습니다. 업데이트 전에 노트, 설정, 상태 폴더를 백업하세요.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**화면 언어** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
