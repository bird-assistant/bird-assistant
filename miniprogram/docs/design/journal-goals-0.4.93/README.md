# 0.4.93实际源码图集

由生产WXML／WXSS与编译后的控制器、原稿、排版和缩略图函数渲染，使用受控显示数据；不是原生截图、真实观察或真实AI输出。.89源码基线用于比较现有手帐风格，没有把理想参考图当作实现。

本变体21状态×6窗口×2主题：252初始画面、252定点／即时样式检查，含更新后的帮助页。双变体分别复核；滚动测量总数见验证文件，最终标记0。44px拖动区与启用控件通过；原生键盘、触摸、过渡计时和FPS仍待验。

[风格对照](style-comparison.jpg) · [写作目标](light-goalConcise.jpg) · [发送清单](light-goalSend.jpg) · [提案复核](light-goalReview.jpg) · [使用指南](light-goalHelp.jpg) · [本机图文分栏](light-layoutStory.jpg) · [不可用方案](light-layoutUnavailable.jpg) · [方纸](light-layoutSquare.jpg) · [暗色横纸](dark-layoutWide.jpg) · [即时按压](light-layoutPressed-pressed.jpg)。完整测量：audit.json.gz与focused-audit.json.gz。

首轮帮助折叠窗重叠来自审计重复滚动根节点、忽略overflow:hidden及保留无关滚动偏移；仅滚动实际内层复现无重叠。审计已尊重页面锁、去重并在每次独立探测前归零；这是工具纠正，不虚报产品布局修复。保留横／方纸预览约束与本机状态清理回归。轴对齐测量不证明全部旋转／笔迹重叠或所有真实字体适配。
