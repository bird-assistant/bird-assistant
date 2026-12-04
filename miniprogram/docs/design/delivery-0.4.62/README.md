# 0.4.62 源码布局复查

以下图片来自实际 WXML/WXSS、已打包图标及受控测试数据的 Chromium 投影。状态栏、安全区和键盘按测试配置提供。它们不是微信原生渲染、iPhone Safari、真实相机识别或线上模型结果；真机布局和性能仍须验收。

![随手记工具栏、深色及窄屏](controls-board.png)
![资料库两处圆角指示器与动画采样](library-board.png)
![历史记录分布、分享阅读与笔记恢复](features-board.png)
![地图、键盘、徽章及设置](compatibility-board.png)
![笔记编辑、分享与 AI 布局](secondary-board.png)

[指示器 CSS 动画回放](library-selectors-source-replay.mp4) · [动画元数据](motion.json) · [420 项浏览器检查](browser/audit.json) · [校验记录](verification.json)。

30 个状态 × 7 种窗口 × 浅深色，共 420 个源码投影，已实现的自动审计零失败。另检查了恢复区域滚动后的浅深色布局。检查项目包括横向溢出、素材缺失、图标尺寸与按钮包含关系、开关滑块、浮窗边界、资料库按钮透明背景、指示器圆角与无缩放，以及找鸟面板重叠。

MP4 为 4.7 秒 CSS 源码回放，记录 229 帧；使用生产指示器函数和 130 ms 收束延时，名录内容固定以同时显示两处控件。它不能证明原生桥接帧率或真机流畅性。

复现：在客户端目录执行 `npm ci`、`npm run setup`、`npm run verify`，准备独立的 Playwright/Chromium 后执行 `node scripts/review-delivery-0462.mjs` 与 `node scripts/capture-library-0462.mjs`。可通过 `BIRD_PLAYWRIGHT_MODULE`、`BIRD_CHROMIUM` 或 `BIRD_CHROMIUM_MODULE` 指定浏览器依赖。此次使用临时 QA 环境的 `@sparticuz/chromium@158.0.0` 和 Chromium 158.0.8127.0，未增加客户端运行依赖。

真机顺序及边界见[中文交接](../../../../docs/client-delivery-0.4.62-20261204.md)。
