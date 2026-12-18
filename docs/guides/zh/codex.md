[← CrossMem](../../../README.zh-CN.md) · [安装](../../../README.zh-CN.md#start) · 简体中文 / [English](../en/codex.md) / [日本語](../ja/codex.md)

# Codex

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#zh)**　·　截图来自 v0.4.0　·　AI 客户端　·　[官方文档](https://developers.openai.com/codex/mcp/) · [OpenAI](https://openai.com/codex/)

| 准备材料 | 使用范围 | 快速跳转 |
| --- | --- | --- |
| 可用的 Codex 工作区 | 本机 | [验证与排错](#verify) · [进阶参考](#technical) |

让 Codex 在同一项目里读取 CrossMem 进度。请先打开一次要接入的 Codex 环境。

## 连接客户端

在安装目录（含 `package.json`）运行 `npm run ui`，保持终端打开。首次使用请先按页首安装说明完成编译和初始化。

1. 在首次引导中点第 03 项，或从侧栏进入客户端页面。
2. 先备份已有手动配置，再只勾选 **Codex**，点击「应用到所选客户端」。
3. 完全退出并重开 Codex。打开目标工作区，在新会话检查插件与钩子提示。

![Codex · 设置中心](../images/codex-zh.png)

<details>
<summary>找不到客户端页面？查看引导图</summary>

![设置中心](../images/quick-zh.png)

</details>

<a id="verify"></a>

## 验证与排错

在新会话里发送下面这句话。确认工具调用记录里出现 `task_list`，返回空列表也算连接成功。它只验证 MCP 通道，自动钩子还需用真实会话单独检查。

> 请只调用 CrossMem 的 `task_list`，设置 `limit=1`。只告诉我调用是否成功，不要执行任务。

多个 Codex 环境并存时，核对所用配置目录、插件市场与已启用的插件是否属于同一环境。

<a id="technical"></a>

## 进阶参考

以下命令适用于默认路径。第一行只预览，第二行实际写入。已有自定义目录时，优先在已加载正确配置的设置中心操作。

```sh
npm run setup -- --clients codex --dry-run
npm run setup -- --clients codex
npm run doctor
```

体检检查本地文件。需要撤回时，退出客户端并恢复本次改动前对应的配置备份。

---

[← CrossMem](../../../README.zh-CN.md) · [安装](../../../README.zh-CN.md#start) · 简体中文 / [English](../en/codex.md) / [日本語](../ja/codex.md)
