[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · Türkçe

**Başka bir istemcide kaldığınız yerden devam edin**

Projenin ilerlemesini, doğrulanmış sonuçları ve sonraki adımı bilgisayarınızda saklayın. Asistan değiştirirken aynı görev kartını açın.

## Hızlı kurulum

Git · Node.js 24 LTS · npm

`codex` yerine kullandığınız istemciyi yazın. İstemciyi yeniden başlatıp eklenti ve kanca ayarlarını denetleyin.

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

## Başka bir istemcide kaldığınız yerden devam edin

> ① Bu projenin doğrulanmış sonuçlarını ve sonraki adımı kaydet.

> ② Önce projeyi ve bekleyen işleri doğrula, sonra #42 numaralı göreve devam et.

Gerçek görev numarasını kullanın. Geçmiş yalnızca kaydedilen girdileri içerir.

## Modeller ve güncellemeler

Anahtar sözcük araması model gerektirmez. Windows x64 üzerinde yerel anlamsal aramayı etkinleştirebilirsiniz. Güncellemeden önce notları, yapılandırmayı ve durum klasörünü yedekleyin.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**Arayüz dilleri** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
