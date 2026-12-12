[English](../../README.md)  ·  [简体中文](../../README.zh-CN.md)  ·  [日本語](../../README.ja.md)  ·  [🌐](README.md)

# CrossMem · Tiếng Việt

**Tiếp tục công việc trên ứng dụng khác**

Lưu tiến độ dự án, kết quả đã kiểm tra và bước tiếp theo trên máy của bạn. Khi đổi trợ lý, hãy mở lại cùng một thẻ công việc.

## Cài đặt nhanh

Git · Node.js 24 LTS · npm

Thay `codex` bằng tên ứng dụng bạn dùng. Khởi động lại ứng dụng và kiểm tra cấu hình plugin cùng các hook.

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

## Tiếp tục công việc trên ứng dụng khác

> ① Lưu kết quả đã xác minh của dự án này và bước tiếp theo.

> ② Tiếp tục công việc #42. Trước tiên hãy xác nhận dự án và phần việc còn lại.

Dùng mã công việc thực tế. Lịch sử chỉ chứa thông tin đã lưu.

## Mô hình và cập nhật

Tìm kiếm theo từ khóa không cần mô hình. Trên Windows x64, bạn có thể bật tìm kiếm ngữ nghĩa cục bộ. Hãy sao lưu ghi chú, cấu hình và thư mục trạng thái trước khi cập nhật.

MiniLM · E5 Base · BGE-M3  |  `npm run update`

**Ngôn ngữ giao diện** · English · 简体中文 · 日本語

[v0.4.0](https://github.com/liuxiufan1-cell/crossmem/releases/tag/v0.4.0) · [MCP](../../README.md#tools) · [MIT](../../LICENSE)
