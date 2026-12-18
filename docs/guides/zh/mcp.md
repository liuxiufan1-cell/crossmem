[← CrossMem](../../../README.zh-CN.md) · [安装](../../../README.zh-CN.md#start) · 简体中文 / [English](../en/mcp.md) / [日本語](../ja/mcp.md)

# MCP 兼容客户端与 Hermes Agent

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#zh)**　·　截图来自 v0.4.0　·　AI 客户端　·　[官方文档](https://modelcontextprotocol.io/docs/learn/architecture) · [stdio](https://modelcontextprotocol.io/specification/latest/basic/transports) · [Hermes Agent](https://hermesagent.com/docs/user-guide/features/mcp)

| 准备材料 | 使用范围 | 快速跳转 |
| --- | --- | --- |
| 能启动本地 stdio 进程的客户端 | 本机 | [验证与排错](#verify) · [进阶参考](#technical) |

Hermes Agent 有内置接入选项。使用其他客户端时，先确认它能在本机通过 stdio 启动 MCP 服务，然后直接看下方手动配置。

## 连接 Hermes Agent

在安装目录（含 `package.json`）运行 `npm run ui`，保持终端打开。首次使用请先按页首安装说明完成编译和初始化。

先在 Hermes 中选好配置档案并配置模型服务，确认可以正常对话。

1. 在首次引导中点第 03 项，或从侧栏进入客户端页面。
2. 先备份已有手动配置，再只勾选 **Hermes**，点击「应用到所选客户端」。
3. 重启 Hermes，在同一配置档案中开启新会话，检查 MCP 工具列表。

![Hermes · 设置中心](../images/hermes-zh.png)

<details>
<summary>找不到客户端页面？查看引导图</summary>

![设置中心](../images/quick-zh.png)

</details>

## 手动配置其他 MCP 客户端

已有配置时沿用同一个文件。仅使用通用客户端且没有配置时，参考下方配置模板，按实际目录填写 `vaultDir` 和 `stateDir`。

[config.example.json](../../../config.example.json) · [mcpServers](../../../plugin/.mcp.example.json)

在支持 `mcpServers` 的客户端合并以下条目。替换两处绝对路径，保留已有服务。其他格式按客户端文档填写相同的命令、参数和环境变量。

```json
{
  "mcpServers": {
    "crossmem": {
      "command": "node",
      "args": [
        "/absolute/path/crossmem/dist/src/mcp/server.js"
      ],
      "env": {
        "CROSSMEM_CONFIG": "/absolute/path/state/config.json"
      }
    }
  }
}
```

> 仅支持远程网址的客户端无法直接使用此示例。通用 MCP 接入不保证自动会话钩子。

<a id="verify"></a>

## 验证与排错

在新会话里发送下面这句话。确认工具调用记录里出现 `task_list`，返回空列表也算连接成功。它只验证 MCP 通道，自动钩子还需用真实会话单独检查。

> 请只调用 CrossMem 的 `task_list`，设置 `limit=1`。只告诉我调用是否成功，不要执行任务。

Hermes 使用当前配置档案的 `config.yaml`。若终端可用但桌面端失败，请核对档案和桌面进程能否找到 Node。

<a id="technical"></a>

## 进阶参考

以下命令适用于默认路径。第一行只预览，第二行实际写入。已有自定义目录时，优先在已加载正确配置的设置中心操作。

```sh
npm run setup -- --clients hermes --dry-run
npm run setup -- --clients hermes
npm run doctor
```

体检检查本地文件。需要撤回时，退出客户端并恢复本次改动前对应的配置备份。

---

[← CrossMem](../../../README.zh-CN.md) · [安装](../../../README.zh-CN.md#start) · 简体中文 / [English](../en/mcp.md) / [日本語](../ja/mcp.md)
