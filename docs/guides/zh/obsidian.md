[← CrossMem](../../../README.zh-CN.md) · [安装](../../../README.zh-CN.md#start) · 简体中文 / [English](../en/obsidian.md) / [日本語](../ja/obsidian.md)

# Obsidian

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#zh)**　·　截图来自 v0.4.0　·　可选集成　·　[官方文档](https://help.obsidian.md/vault) · [下载](https://obsidian.md/download)

| 准备材料 | 使用范围 | 快速跳转 |
| --- | --- | --- |
| 本地笔记文件夹 | 本机，可选 | [验证与排错](#verify) · [进阶参考](#technical) |

在 Obsidian 和 CrossMem 中打开同一个本地 Markdown 文件夹。Obsidian 可以关闭，无需安装额外插件。

## 跟着设置

在安装目录（含 `package.json`）运行 `npm run ui`，保持终端打开。首次使用请先按页首安装说明完成编译和初始化。

**设置中心 → 进阶设置 → 知识库路径**

<details>
<summary>查看入口截图</summary>

![进阶设置](../images/advanced-zh.png)

</details>

1. 在 Obsidian 中打开现有仓库或创建一个空仓库。确认根目录下能看到 Markdown 文件或笔记文件夹。
2. 备份配置和笔记。在 `vaultDir` 填写仓库根目录，保留原 `stateDir`。改路径不会移动笔记、任务卡或索引。
3. 核对双分区下的相对目录，再点「保存配置」。重新连接客户端，确认路径无误后让助手调用 `rebuild_index`。

![知识库路径](../images/vault-zh.png)

<a id="verify"></a>

## 验证与排错

在目标仓库中找一篇已知笔记，先用 `list_notes` 核对相对路径，再用 `read_note` 打开。列表为空时检查仓库根目录和筛选范围。结果异常时恢复原路径并重新索引。

<a id="technical"></a>

## 进阶参考

首次以默认方式安装时，`00_AI_Knowledge` 保存知识卡等资料，`01_My_Space` 用来阅读和写作。已有配置以实际布局为准。状态目录应与公开或同步的笔记目录分开。

---

[← CrossMem](../../../README.zh-CN.md) · [安装](../../../README.zh-CN.md#start) · 简体中文 / [English](../en/obsidian.md) / [日本語](../ja/obsidian.md)
