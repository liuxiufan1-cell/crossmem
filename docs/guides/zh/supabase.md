[← CrossMem](../../../README.zh-CN.md) · [安装](../../../README.zh-CN.md#start) · 简体中文 / [English](../en/supabase.md) / [日本語](../ja/supabase.md)

# Supabase

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#zh)**　·　截图来自 v0.4.0　·　可选集成　·　[官方文档](https://supabase.com/docs/guides/database/overview) · [控制台](https://supabase.com/dashboard) · [技术参考](https://supabase.com/docs/guides/database/functions)

| 准备材料 | 使用范围 | 快速跳转 |
| --- | --- | --- |
| 已有兼容网关 | 联网，可选 | [验证与排错](#verify) · [进阶参考](#technical) |

按需检索和同步单张知识卡。首次使用可以先保留本地模式。

> **需要已有的兼容网关。** 新建 Supabase 项目后，还需要由项目维护者部署兼容的 `pks_gateway`。v0.4.1 没有附带数据库初始化 SQL。没有网关时保持关闭，笔记和任务卡仍可在本机使用。

## 跟着设置

在安装目录（含 `package.json`）运行 `npm run ui`，保持终端打开。首次使用请先按页首安装说明完成编译和初始化。

**设置中心 → 进阶设置 → 云端数据库**

<details>
<summary>查看入口截图</summary>

![进阶设置](../images/advanced-zh.png)

</details>

1. 请项目维护者确认网关已部署并提供项目地址、可发布密钥以及专用运行令牌。不要使用数据库密码或管理员密钥。
2. 选择 **Supabase**。填写 Project URL 与 Publishable Key，保留默认令牌名称。地址用项目根地址，客户端会追加 RPC 路径。

![Supabase · 云端数据库](../images/cloud-zh.png)

## 保存并测试

> 凭据只在本机设置中心填写，避免发送到聊天或截图。Windows 用当前用户的 DPAPI 保存。macOS 和 Linux 的文件权限为 `0600`，文件内容为明文。

1. 核对目标后先点「保存配置」，再在专用输入框填入凭据，点「加密保存」。两个按钮分开生效，保存凭据时页面会重新载入配置。
2. 再次核对目标，点「测试连接」。成功后重新连接 AI 客户端。需要停用时将提供方设为关闭并保存，已上传的内容仍保留在远端。

<a id="verify"></a>

## 验证与排错

测试调用 `pks_stats`。若提示找不到函数，请核对项目地址、网关部署和参数。测试成功只表示可读取统计信息。

<a id="technical"></a>

## 进阶参考

客户端向 `/rest/v1/rpc/pks_gateway` 发送 `p_token`、`p_method`、`p_args`。网关按功能处理 `pks_stats`、`pks_search`、`pks_sync_write` 和 `pks_sync_note`。

确定要上传时，先用一张有 UUID 的非敏感测试卡。让助手用仓库相对路径调用 `cloud_sync_note`，核对返回版本与本地 `sync_revision`。这会发送笔记内容并修改本地元数据。

[Supabase RPC](../../../src/storage/cloud.ts)

---

[← CrossMem](../../../README.zh-CN.md) · [安装](../../../README.zh-CN.md#start) · 简体中文 / [English](../en/supabase.md) / [日本語](../ja/supabase.md)
