[← CrossMem](../../../README.zh-CN.md) · [安装](../../../README.zh-CN.md#start) · 简体中文 / [English](../en/claude.md) / [日本語](../ja/claude.md)

# Claude Code

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#zh)**　·　截图来自 v0.4.0　·　AI 客户端　·　[官方文档](https://code.claude.com/docs/en/desktop) · [下载](https://claude.com/download) · [MCP](https://code.claude.com/docs/en/mcp)

| 准备材料 | 使用范围 | 快速跳转 |
| --- | --- | --- |
| 可启动 Code 会话 | 本机 | [验证与排错](#verify) · [进阶参考](#technical) |

适用于 Claude Code，包括使用桌面端 Code 标签的用户。请先确认能打开本地项目并开始 Code 会话。

## 连接客户端

在安装目录（含 `package.json`）运行 `npm run ui`，保持终端打开。首次使用请先按页首安装说明完成编译和初始化。

1. 在首次引导中点第 03 项，或从侧栏进入客户端页面。
2. 先备份已有手动配置，再只勾选 **Claude Code**，点击「应用到所选客户端」。
3. 重启 Claude，进入 Code 标签，打开项目并检查插件及钩子权限。普通聊天中的 MCP 连接与 Code 会话分开验证。

![Claude Code · 设置中心](../images/claude-zh.png)

<details>
<summary>找不到客户端页面？查看引导图</summary>

![设置中心](../images/quick-zh.png)

</details>

<a id="verify"></a>

## 验证与排错

在新会话里发送下面这句话。确认工具调用记录里出现 `task_list`，返回空列表也算连接成功。它只验证 MCP 通道，自动钩子还需用真实会话单独检查。

> 请只调用 CrossMem 的 `task_list`，设置 `limit=1`。只告诉我调用是否成功，不要执行任务。

如果 Code 标签仍提示安装 Claude Code，请先按官方文档完成客户端设置，再检查本地插件注册和权限。

<a id="technical"></a>

## 进阶参考

以下命令适用于默认路径。第一行只预览，第二行实际写入。已有自定义目录时，优先在已加载正确配置的设置中心操作。

```sh
npm run setup -- --clients claude --dry-run
npm run setup -- --clients claude
npm run doctor
```

体检检查本地文件。需要撤回时，退出客户端并恢复本次改动前对应的配置备份。

---

[← CrossMem](../../../README.zh-CN.md) · [安装](../../../README.zh-CN.md#start) · 简体中文 / [English](../en/claude.md) / [日本語](../ja/claude.md)
