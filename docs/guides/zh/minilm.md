[← CrossMem](../../../README.zh-CN.md) · [安装](../../../README.zh-CN.md#start) · 简体中文 / [English](../en/minilm.md) / [日本語](../ja/minilm.md)

# MiniLM

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#zh)**　·　截图来自 v0.4.0　·　本地检索模型　·　[ModelScope](https://modelscope.cn/models/Xenova/paraphrase-multilingual-MiniLM-L12-v2) · [Hugging Face](https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2) · [原始模型](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2)

| 准备材料 | 使用范围 | 快速跳转 |
| --- | --- | --- |
| Windows x64 · 约 1 GB 空闲 | 本机 | [验证与排错](#verify) · [进阶参考](#technical) |

适合短笔记和资源有限的电脑。先试这一档，跨语言查询漏掉已知结果时再试 E5 Base。

> v0.4.1 的一键增强检索适用于 Windows x64 CPU，无需独立显卡。macOS 和 Linux 可用基础检索。

| 模型 | 模型文件 | 建议内存 | 建议空闲磁盘 |
| --- | ---: | ---: | ---: |
| **MiniLM** | 135 MB | 8 GB | 1 GB |
| [E5 Base](e5-base.md) | 296 MB | 12 GB | 1.5 GB |
| [BGE-M3](bge-m3.md) | 587 MB | 16 GB | 2 GB |

首次安装还会下载约 390 MB 的共享运行组件，索引另占空间。上表是建议余量。

## 跟着设置

在安装目录（含 `package.json`）运行 `npm run ui`，保持终端打开。首次使用请先按页首安装说明完成编译和初始化。

1. 确认终端能运行 `npm -v` 和 `curl.exe --version`。在侧栏打开「本地模型」。
2. 选择 **MiniLM**，再点「下载并启用」或「切换并启用」。只选卡片不会切换。
3. 保持窗口打开，等待下载、校验和索引完成，确认所选模型显示「使用中」。

![MiniLM · 本地检索模型](../images/legacy-zh.png)

<a id="verify"></a>

## 验证与排错

在任务卡里找一张知道标题的卡。先搜编号确认记录存在，再用同义词或另一种语言搜索。比较返回的项目名、编号和证据。编号命中本身无法验证语义检索。

下载失败时先看当前阶段和原因，检查网络、可用磁盘和目录写入权限。需要退回基础检索时，选中当前模型并点「暂停」。

<a id="technical"></a>

## 进阶参考

**内部标识** `legacy`　·　候选数 10 → 20　·　历史回看上限 1

模型链接用于查阅。设置中心从 ModelScope 下载固定文件并校验 SHA-256。

[文件清单](../../../src/search/model-catalog.ts) · [检索策略](../../../src/search/retrieval-policy.ts)

---

[← CrossMem](../../../README.zh-CN.md) · [安装](../../../README.zh-CN.md#start) · 简体中文 / [English](../en/minilm.md) / [日本語](../ja/minilm.md)
