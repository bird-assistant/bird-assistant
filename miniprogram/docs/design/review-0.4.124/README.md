# 0.4.124 图像完整性复核

[12 段走查及版本对照](../../../../docs/recordings-0.4.124/README.md) · [全部装饰与纸面样张](../../../../docs/recordings-0.4.124/artwork.md) · [核验脚本](../../../scripts/verify_appearance_art.py)

2026 年 12 月 17 日，团队分支的[后端工作流](https://github.com/bird-assistant/bird-assistant/actions/runs/49906937525/job/153809213109)在验证图像时停在 `avatars/owl.png`。旧脚本用早期 PNG 的压缩文件摘要检查重新压缩后的图标，并假设全部手帐装饰仍在主包。该步骤发生在后端测试之前。修订仅涉及验证脚本、历史文件和说明，手机运行资源未改动。

| 文件类别 | 原件及现状 | 如何发现回归 |
|---|---|---|
| 图标和头像 | `before/avatars` 与 `before/icons` 共 35 张。对应[无损重压清单](../../../design/png-packaging-04124.json)，共节省 1,846 字节 | 校验两侧 Git 文件标识、长度、PNG 块校验码、解压后的扫描行、所有非 IDAT 块及 RGBA 像素 |
| 旧手帐和草稿图标 | `before/decorations` 保存 21 张，草稿图标已含在上面 35 张中。旧版清单及更早的调色板、像素证明继续保留 | 按各版本的原始摘要、尺寸、透明度和像素逐项核对。主包保留的树枝和太阳用于论坛修复页面和出行天气，单独与旧文件核对 |
| 新手帐分包 | [24 张候选版 PNG](../../../miniprogram/journal/assets/decorations) 和[生成清单](../../../design/field-journal-04124/inventory.json) | 检查全部标识、摘要、尺寸、原图裁切范围和透明度。21 个旧标识加 3 个新标识，另由客户端和网页测试检查比例与兼容性 |

`before` 目录的 56 份文件逐一对应团队 [0.4.123 源码](https://github.com/NoctisBaguette/bird-assistant/tree/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/miniprogram/miniprogram/assets)。它们只用于离线核验，位于应用目录之外。没有改写过往版本的校验值。

在团队仓库根目录、安装了后端测试依赖的 Python 环境中运行以下命令。

```bash
python miniprogram/scripts/verify_appearance_art.py
```

本地结果为 35 张无损重压图、22 张旧手帐及草稿图、24 张现用手帐装饰全部通过，原有历史证明和浮窗素材校验通过。另在临时副本分别改动 8 个文件的末字节，8 次均被拒绝。复核时请保留历史文件，不要为消除报错直接刷新摘要。
