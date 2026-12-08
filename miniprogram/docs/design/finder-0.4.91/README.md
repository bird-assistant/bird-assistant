# 0.4.91实际源码找鸟复核

参考是已有.89小程序，不是新概念图。使用真实WXML/WXSS／控制器与受控显示数据，非微信真机／真实Qwen。保留现有授权美术／字体。

![参考与实现](reference-source.jpg)

[亮色](gallery-light.jpg) · [暗色](gallery-dark.jpg) · [短窗](short-windows.jpg) · [亮色依据](evidence-light.jpg) · [暗色依据](evidence-dark.jpg) · [按压](pressed-dark.jpg)。

每变体14状态×6窗口×双主题共168初始，加中段／末端滚动416次，两变体832次；本范围几何／图像／图标／隔离标记均0。另336项控制／对比度／按压检查，96项专注阅读，滚动区最小85px、返回文字对比最小7.75:1，短标题保持一行。不是336个独立产品状态或真机触摸／FPS验收。

样式作者稿／生成稿每变体52状态×2窗口×双主题208对，双方416对。解析CSSOM（仅规范引号外逗号空白）及实测样式／几何一致；24份生成WXSS另校验非空白token、引号内容和顺序不变（末尾可选分号除外）。本变体205/208图像逐字节相同，3份不同光栅保留，不算图像等同。见[比较](style-comparison.json)及[保留差异](raster-review.json)。不放宽图像阈值、不声称像素级或真机等同。

修复阅读空间不足、暗色返回文字、短窗标题换行、AI无效历史日期控件以及序列化import／颜色／零单位改写。稳定捕获使用同一字体URL和一次同源对照重捕，剩余光栅差异照实保留。

复现先npm run verify，再运行scripts/review-finder-0491.mjs、review-finder-feedback-0491.mjs与compare-style-projections-0491.mjs；外置QA安装可设置BIRD_PLAYWRIGHT_MODULE／BIRD_CHROMIUM_MODULE。比较脚本对保留光栅差异仍非零退出，不能记作全图像通过。[几何](audit.json) · [反馈](feedback.json) · [客户端](client-verification.txt) · [真实回环HTTP](finder-http.txt)。
