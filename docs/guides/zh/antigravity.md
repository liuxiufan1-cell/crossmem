[← CrossMem](../../../README.zh-CN.md) · [安装](../../../README.zh-CN.md#start) · 简体中文 / [English](../en/antigravity.md) / [日本語](../ja/antigravity.md)

# Antigravity

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#zh)**　·　截图来自 v0.4.0　·　AI 客户端　·　[官方文档](https://antigravity.google/docs/mcp) · [下载](https://antigravity.google/download)

| 准备材料 | 使用范围 | 快速跳转 |
| --- | --- | --- |
| 已安装 Antigravity | 本机 | [验证与排错](#verify) · [进阶参考](#technical) |

用 Antigravity 在同一项目中找回任务卡。先安装并启动一次客户端，再打开 CrossMem。

## 连接客户端

在安装目录（含 `package.json`）运行 `npm run ui`，保持终端打开。首次使用请先按页首安装说明完成编译和初始化。

1. 在首次引导中点第 03 项，或从侧栏进入客户端页面。
2. 先备份已有手动配置，再只勾选 **Antigravity**，点击「应用到所选客户端」。
3. 完全退出并重开 Antigravity，在原项目确认 CrossMem 插件已启用。若侧栏没有设置入口，可继续用浏览器版。

![Antigravity · 设置中心](../images/antigravity-zh.png)

<details>
<summary>找不到客户端页面？查看引导图</summary>

![设置中心](../images/quick-zh.png)

</details>

<a id="verify"></a>

## 验证与排错

在新会话里发送下面这句话。确认工具调用记录里出现 `task_list`，返回空列表也算连接成功。它只验证 MCP 通道，自动钩子还需用真实会话单独检查。

> 请只调用 CrossMem 的 `task_list`，设置 `limit=1`。只告诉我调用是否成功，不要执行任务。

找不到工具时，检查当前用户的 `~/.gemini/config/plugins/crossmem/` 和插件状态。

<a id="technical"></a>

## 进阶参考

以下命令适用于默认路径。第一行只预览，第二行实际写入。已有自定义目录时，优先在已加载正确配置的设置中心操作。

```sh
npm run setup -- --clients antigravity --dry-run
npm run setup -- --clients antigravity
npm run doctor
```

体检检查本地文件。需要撤回时，退出客户端并恢复本次改动前对应的配置备份。

---

[← CrossMem](../../../README.zh-CN.md) · [安装](../../../README.zh-CN.md#start) · 简体中文 / [English](../en/antigravity.md) / [日本語](../ja/antigravity.md)
