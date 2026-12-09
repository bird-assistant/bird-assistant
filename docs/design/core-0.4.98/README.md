# 0.4.98 源码视觉与混合字体复现证据
+
+以下为实际源码投影/编译后渲染器，使用有许可的真实照片及明确受控的候选、字体就绪状态；不是手机截图、另做的概念稿或真实线上鸟种/Qwen返回。保留既有森林、纸张及半透明风格。
+
+字体对照：0.4.97旧源码在部分字形就绪时混用字体 → 0.4.98统一加载中回退 → 完整所选字体。两引擎、两版本均复现旧问题并区分修复路径。R1011超小折叠窗口、作者原稿小区域以及CPU模型漏检/额外检测均未隐藏，不能宣称全通过或通用准确率。
+
+- 字体：[Chromium](font-chromium.png)、[WebKit](font-webkit.png)
+- 识别：[亮色](light-identifyTarget.webp)、[暗色](dark-identifyTarget.webp)、[变焦展开](light-identifyZoomOpen.webp)
+- 手帐：[编辑](light-editorCaption.webp)、[构图](light-journalSetup.webp)、[阅读](light-journalReader.webp)
+
+1,024次聚焦源投影执行，加256次最后HUD复查；共2,352次观察、5,408次按压检查。16个主状态、8个逻辑窗口、4条路由、双主题/双版本/两引擎。设备尺寸/安全区是受控假设；Pura70实测及真机验收仍开放。原始压缩JSON保留全部标记，详见[核验报告](../../VERIFICATION-0.4.98.json)。
+
+相机照片：Julian Herzog，[Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Eurasian_Magpie_Pica_Pica_Brackley_2025_01.jpg)，[CC BY4.0](https://creativecommons.org/licenses/by/4.0/)，已缩放/裁切并叠加源码UI，不代表作者背书。其他回放照片许可在客户端 `tests/fixtures/core-0498/provenance.json`。未发布用户截图或原片，字体许可及字节未更改。
+
+复现脚本：客户端 `build-identification-replay-0498.py`（Pillow/FFmpeg）→ `replay-identification-0498.mjs`（编译后的真实客户端编码/传输）→ 后端 `evaluate_client_replay.py`（独立获取的YOLO11n权重，不分发模型、关闭鸟种分类）。字体脚本 `review-core-fonts-0498.cjs` 明确设置旧源码、字体目录及浏览器环境参数。受控状态不冒充供应商验收。
+
+本材料不表示已合并、部署、完成真机验收或体验版Upload。
+