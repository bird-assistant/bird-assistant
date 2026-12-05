# 0.4.75 实际源码复核

以下为真实 WXML/WXSS 在 Chromium 158.0.8127.0 的源码投影，账号、文件和视频是受控测试数据，不是真机微信截图，也不证明识别效果。绿色画面是实际解码的 9.6 秒测试视频，无新增生产图片。

本版本 **504 个不重复案例**：24 个素材管理状态＋12 个既有流程 × 7 个窗口 × 明暗主题，最终实现审计失败为零。按下帧属于原案例，不重复计数。人工检查全部 24 个新状态明暗主题、320 px／横屏、长名、失败／保留、确认框、按下、视频预览以及团队手帐／收到手帐／笔记／资料库回归。

![明暗素材管理、视频原件和永久删除确认](review-overview.jpg)

| 检查 | 实际源码画面 |
| --- | --- |
| 明色 1–8 | [入口、空目录、文件、长名、引用保护、回收站、空回收站、待确认保留](storage-light-1.jpg) |
| 明色 9–16 | [发送中、目录损坏、引用不完整、缺失／冲突／变化、分页、忙、取消、写失败](storage-light-2.jpg) |
| 明色 17–24 | [音视频预览、回收／恢复／删除／解除保留确认、回执、换号](storage-light-3.jpg) |
| 暗色 1–8 | [暗色目录与保护状态](storage-dark-1.jpg) |
| 暗色 9–16 | [暗色保留／错误／忙状态](storage-dark-2.jpg) |
| 暗色 17–24 | [暗色预览、确认框与换号](storage-dark-3.jpg) |
| 窄屏／横屏 | [320 px、长名、横屏警告和确认](narrow-and-landscape.jpg) |
| 按下／确认 | [真实 hover class、永久删除与系统发送确认](controls-and-confirmations.jpg) |

[完整逐例审计](audit.json) · [源码 SHA／窗口／证据](review-evidence.json) · [两个独立进程的真实本机文件合同](forum-storage-contract.json) · [源码预检](source-preflight.json)。

真实本机合同使用 FFmpeg WAV/JPEG、编译客户端、Node 文件系统与受控 wx 适配器；跨进程保留未完成发送，验证双草稿槽保护、回收／恢复字节一致、只删除选定回收站备份、外部副本／原件保留，以及 v2 恢复为未提交新草稿。不是原生微信文件系统／权限／系统送达验收。可在客户端 verify 后运行 `node scripts/review-forum-storage.mjs`；布局脚本 `scripts/review-delivery-0475.mjs` 需要 Playwright、可用 Chromium 和受控视频。渲染读取同一版本 `.test-build` 时不要并行重编译。

产品补齐等宽分栏、不可读统计和精简文案；投影器同时修正布尔属性实际值和视频 seek 后解码等待。没有把投影器错误冒充产品修复。原生 iPhone/Huawei 文件／配额／重启、发送／接收、编解码、键盘／安全区、jelly/FPS／冻结和 DevTools 实际包体仍待独立验收；未合并、部署／激活、生产审核／回填或 Upload。
