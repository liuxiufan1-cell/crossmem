[← CrossMem](../../../README.zh-CN.md) · [安装](../../../README.zh-CN.md#start) · 简体中文 / [English](../en/webdav.md) / [日本語](../ja/webdav.md)

# WebDAV

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#zh)**　·　截图来自 v0.4.0　·　可选集成　·　[RFC 4918](https://www.rfc-editor.org/rfc/rfc4918)

| 准备材料 | 使用范围 | 快速跳转 |
| --- | --- | --- |
| WebDAV 地址与目录权限 | 联网，可选 | [验证与排错](#verify) · [进阶参考](#technical) |

把指定文件归档到支持 WebDAV 的 NAS 或网盘。先从服务提供商获取 WebDAV 地址。

> 冷归档按需执行。一次选择一个后端，切换后端不会迁移旧文件。只在你确认目标和文件后才执行上传。

## 跟着设置

在安装目录（含 `package.json`）运行 `npm run ui`，保持终端打开。首次使用请先按页首安装说明完成编译和初始化。

**设置中心 → 进阶设置 → 冷归档网盘**

<details>
<summary>查看入口截图</summary>

![进阶设置](../images/advanced-zh.png)

</details>

1. 选择 **WebDAV**。在 Base URL 填服务商提供的 HTTPS WebDAV 根地址。网页分享链接无法替代该地址。
2. Remote Dir 先填一层文件夹名，如 `CrossMem`。填入 Username，准备该服务允许的应用密码。测试可能会创建此目录。

![WebDAV · 冷归档网盘](../images/webdav-zh.png)

## 保存并测试

> 凭据只在本机设置中心填写，避免发送到聊天或截图。Windows 用当前用户的 DPAPI 保存。macOS 和 Linux 的文件权限为 `0600`，文件内容为明文。

1. 核对目标后先点「保存配置」，再在专用输入框填入凭据，点「加密保存」。两个按钮分开生效，保存凭据时页面会重新载入配置。
2. 再次核对目标，点「测试连接」。成功后重新连接 AI 客户端。需要停用时将提供方设为关闭并保存，已上传的内容仍保留在远端。

<a id="verify"></a>

## 验证与排错

测试会尝试用 `MKCOL` 建目录，并接受已存在时可能返回的 405。再用 `archive_list` 验证 `PROPFIND`。若返回 409，先确认父目录已存在。

<a id="technical"></a>

## 进阶参考

列出文件成功只能验证读取。需要验证写入时，用不含个人信息的小文件调用 `archive_file`，再用 `archive_list` 核对结果。需要回读时用 `archive_download` 下载到新位置并比较 SHA-256。

[WebDAV · 技术参考](../../../src/storage/cloud-drive/webdav.ts)

---

[← CrossMem](../../../README.zh-CN.md) · [安装](../../../README.zh-CN.md#start) · 简体中文 / [English](../en/webdav.md) / [日本語](../ja/webdav.md)
