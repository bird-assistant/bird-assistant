# 0.4.92实际源码图集

由生产WXML／WXSS及编译后的原稿／提案／缩略图函数渲染，使用受控显示数据；不是原生微信截图、真实观察或真实AI输出。私有变体.89源码基线用于检查原手帐风格（团队当前变体另测），没有把理想参考图当成实现。

本变体16状态×6窗口×2主题，共192初始画面、1408滚动／几何观察与192次定点／即时按压样式检查，最终标记为0。双变体分别复核。原生键盘／触摸／FPS、真实模型含义及特殊用户原稿仍待验。

[风格比较](style-comparison.jpg) · [浅色参考范围](light-contextReferences.jpg) · [暗色参考范围](dark-contextReferences.jpg) · [浅色发送清单](light-contextSendExpanded.jpg) · [暗色发送清单](dark-contextSendExpanded.jpg) · [浅色引用原文](light-contextSources.jpg) · [暗色引用原文](dark-contextSources.jpg) · [浅色原稿／提案](light-contextBefore.jpg) · [暗色原稿／提案](dark-contextBefore.jpg)。完整测量audit.json.gz与focused-audit.json.gz。

复核修复20px拖动命中区与短窗键盘下不足44px的操作空间；扩大到44px并复用原生测量所用尺寸函数，覆盖键盘叠加与已缩窗而不重复扣除。静态role=img媒体绘图依控制器interactive=false语义排除可操作按钮审计；按压只验证即时CSS样式，不当作原生动画计时。
