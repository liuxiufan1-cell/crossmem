[← CrossMem](../../../README.zh-CN.md) · [安装](../../../README.zh-CN.md#start) · 简体中文 / [English](../en/google-drive.md) / [日本語](../ja/google-drive.md)

# Google Drive

**[CrossMem v0.4.1](../../RELEASE-v0.4.1.md#zh)**　·　截图来自 v0.4.0　·　可选集成　·　[官方文档](https://developers.google.com/workspace/drive/api/guides/about-sdk) · [控制台](https://console.cloud.google.com/) · [OAuth](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)

| 准备材料 | 使用范围 | 快速跳转 |
| --- | --- | --- |
| 已授权的 Drive API | 联网，可选 | [验证与排错](#verify) · [进阶参考](#technical) |

把指定文件归档到 Google Drive。先准备一个专用文件夹，避免与日常文件混在一起。

> 冷归档按需执行。一次选择一个后端，切换后端不会迁移旧文件。只在你确认目标和文件后才执行上传。

## 跟着设置

在安装目录（含 `package.json`）运行 `npm run ui`，保持终端打开。首次使用请先按页首安装说明完成编译和初始化。

**设置中心 → 进阶设置 → 冷归档网盘**

<details>
<summary>查看入口截图</summary>

![进阶设置](../images/advanced-zh.png)

</details>

1. 在 Google Cloud 项目中启用 Drive API。通过已授权的 OAuth 应用为目标账号授予访问指定文件所需的权限。设置中心需要已有的授权结果。
2. 选择 **Google Drive**。优先填写目标文件夹网址中 `/folders/` 后的 Folder ID。留空时填写唯一的 Folder Name，测试时会查找同名文件夹，找不到就会创建。

OAuth JSON 支持 `accessToken`，或同时提供 `clientId`、`clientSecret`、`refreshToken`。只有应用信息的下载文件缺少用户授权。

![Google Drive · 冷归档网盘](../images/google-drive-zh.png)

## 保存并测试

> 凭据只在本机设置中心填写，避免发送到聊天或截图。Windows 用当前用户的 DPAPI 保存。macOS 和 Linux 的文件权限为 `0600`，文件内容为明文。

1. 核对目标后先点「保存配置」，再在专用输入框填入凭据，点「加密保存」。两个按钮分开生效，保存凭据时页面会重新载入配置。
2. 再次核对目标，点「测试连接」。成功后重新连接 AI 客户端。需要停用时将提供方设为关闭并保存，已上传的内容仍保留在远端。

<a id="verify"></a>

## 验证与排错

指定 Folder ID 后，测试可能直接返回这个 ID。请再用 `archive_list` 核对能否列出目标目录。查不到文件时检查账号、授权范围和文件夹 ID。

<a id="technical"></a>

## 进阶参考

列出文件成功只能验证读取。需要验证写入时，用不含个人信息的小文件调用 `archive_file`，再用 `archive_list` 核对结果。需要回读时用 `archive_download` 下载到新位置并比较 SHA-256。

[Google Drive · 技术参考](../../../src/storage/cloud-drive/google-drive.ts)

---

[← CrossMem](../../../README.zh-CN.md) · [安装](../../../README.zh-CN.md#start) · 简体中文 / [English](../en/google-drive.md) / [日本語](../ja/google-drive.md)
