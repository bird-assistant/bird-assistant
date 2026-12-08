# 0.4.90实际源码视觉复查

以现有小程序与同内容.89标签样式为参考，保留配色／字体／图标／主题组件。以下为受控源码投影，不是真机截图、真实模型输出或新生产美术。

[标签前后](tags-before-after.jpg) · [标签测量](tag-geometry.json) · [长文件名／计数测量](media-caption.json) · [浅色概览](source-light.jpg) · [深色概览](source-dark.jpg) · [短窗](short-windows.jpg)。

43状态完整图集：[浅色1](gallery-light-1.jpg)、[2](gallery-light-2.jpg)、[3](gallery-light-3.jpg)、[4](gallery-light-4.jpg)；[深色1](gallery-dark-1.jpg)、[2](gallery-dark-2.jpg)、[3](gallery-dark-3.jpg)、[4](gallery-dark-4.jpg)。[覆盖明细](coverage.json) · [原始标记与例外](audit-summary.json) · [旧版10项失败](baseline-regressions.txt)。

43状态×6窗口×双主题×双变体为1032初始视图，加滚动共3104观察（有重复）。卡片打开区与自身置顶／更多按钮的原始分层标记保留；记录范围内0项未分诊问题。327×327选择窗口需滚动正文到选项，关闭／取消保留。此前.89全应用覆盖独立保留。

复现：先npm run verify，再使用已安装的Playwright／Chromium运行node scripts/review-interactions-0490.mjs；模块与输出目录由BIRD_PLAYWRIGHT_MODULE／BIRD_CHROMIUM_MODULE／BIRD_REVIEW_OUT指定。仅受控源码检查，真机／真实提供方／托管／两设备／Compile／Upload仍待验收。
