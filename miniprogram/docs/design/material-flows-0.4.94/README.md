# 0.4.94概念与实际源码对照

[概念板](concept.jpg) · [来源说明](PROVENANCE.md) · [实际源码对照](actual-source-comparison.jpg)。概念不是实现、原生截图或模型结果；实际画面由生产WXML／WXSS及编译后控制器、原稿／缩略图函数渲染，使用受控内容。保留既有图标与作者纸张，不把概念文案或插画当生产素材；全应用审美／功能仍未完成。

每变体35状态×6窗口×双主题：420初始画面、420定点／即时CSS检查；双变体分别复核，覆盖助手、媒体、原件和帮助。最终标记0；每主题／变体4项减少动画（合计16项）。原生触摸／触感硬件、键盘／动画计时／FPS、真实服务和模型仍待验。

[浅色助手](light-assistStart.jpg) · [暗色助手](dark-assistStart.jpg) · [目标](light-assistGoal.jpg) · [提案预览](light-assistReview.jpg) · [横纸](dark-localWide.jpg) · [正文选择](light-localStory.jpg) · [媒体](light-mediaStart.jpg) · [素材详情](light-mediaDetails.jpg) · [备份](light-backupStart.jpg) · [本机副本](light-backupSaved.jpg) · [恢复预览](light-backupRestore.jpg)。

相同受控精简目标状态、390×844窗口，私有变体的DOM非空白文字644→386码点、控件25→17、助手内容高1786→1318px。包含完整滚动内容，不是可读性评分或全应用降幅；见density.json与标明的私有.93基线。复核修正媒体字数计数挤靠与上方冗余留白。

完整测量audit.json.gz／focused-audit.json.gz；保留的真实字节独立校验originals-verification.json只证明受控字节／提取，不等于真机发送或外部保存。

[私有.93源码基线](before-private-0.4.93-goal.jpg) · [参考提示原文](PROMPT.txt)。
