# 0.4.76 实际源码复核

以下为当前 WXML/WXSS、编译后的布局方法和受控 wx 接口生成的 Chromium 源码投影。存储分类行来自实际编译客户端对受控文件列表的统计。不是微信真机、原生文件系统、FPS 或实际送达验收。

![明暗设置页](settings-light-dark.jpg)

团队与私有版本分别通过 **266 个不重复案例，最终实现审计失败为零**：7 个新设置状态＋12 个既有流程回归 × 7 种窗口／安全区 × 明暗两套主题。额外按下截图不重复计数。人工检查明暗、320 px、短横屏、空／部分／失败／忙／保护写入未完成／极大数值、图标尺寸、换行、按下圆角和对比度；回归手帐卡组／阅读、收到的整本／目录、讨论素材／回收站、混合备份确认、笔记、资料库、找鸟和介绍文件。

- [逐项摘要](audit-summary.json) · [完整原始审计 gzip](audit.json.gz) · [真实本机文件检查](filesystem.json)。
- [明色原图](browser/light-deviceStorageReady-390-detail.png) · [暗色原图](browser/dark-deviceStorageReady-390-detail.png)。
- [320 px 部分统计](browser/light-deviceStoragePartial-320-detail.png) · [320 px 极大数值](browser/dark-deviceStorageLarge-320-detail.png)。
- [明色按下](browser/light-deviceStorageReady-390-pressed.png) · [暗色按下](browser/dark-deviceStorageReady-390-pressed.png)。

先运行 `npm test`，再运行 `node scripts/review-device-storage.mjs` 和 `node scripts/review-delivery-0476.mjs`。浏览器复核需要本机 Playwright Chromium，可用 `BIRD_CHROMIUM`／`BIRD_CHROMIUM_MODULE` 指定。不会部署、上传或调用线上模型。
