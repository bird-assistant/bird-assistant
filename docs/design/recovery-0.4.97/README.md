# 0.4.97：素材恢复与手帐复核

左栏为生成的设计参考；右侧两栏为真实WXML／WXSS／控制器的明暗主题源码投影。沿用暖纸／植物绿风格，实际界面复用已批准的枝叶线稿；选择与核对结果分阶段呈现。不是逐像素复刻，也不是真机截图。

![参考与实际源码](reference-versus-source.jpg)

![窄屏、确认、发送保留、警告、按压与滚动末尾](actual-states.jpg)

![独立选页／删页热区与44像素搜索框](journal-targets.jpg)

共54张独立截图涵盖新恢复页状态、原件／工作台／帮助入口及手帐控件。[截图索引](capture-index.json)保留源码用例与图片哈希；[参考来源](reference-provenance.json)保留原始提示词与原图哈希。图中鸟类／账号／记录为受控示例。

[原始源码检查](source-audits.json.gz) · [分类](triage.json) · [像素比较记录](golden-comparisons.json.gz) · [像素／对照判定](golden-triage.json) · [完整编辑器CSS](expanded-editor-css.json) · [客户端验证](release-verify.log) · [包体原始清单](final-preflight.json) · [运行文件哈希](runtime-fingerprint.json) · [真实文件系统恢复](real-forum-recovery.json)。不抹去旧尺寸／重叠或PNG差异，最终热区修复有单独重查。浏览器源码证据不能替代真机字体、键盘、触摸、FPS、触感、编解码、配额或Upload验收。

源码分支安装依赖后运行`npm run verify`；具备Playwright／Chromium／WebKit时运行`node scripts/review-media-directory-0497.mjs`。`BIRD_REVIEW_GROUPS=targets,consent`可单独复核最后的热区／文案；默认包含全部组。0.4.96全路由检查保留为历史，不冒充本轮真机测试。
