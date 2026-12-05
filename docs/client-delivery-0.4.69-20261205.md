# 0.4.69：整本手帐公开审核、微信卡片与视觉复核

在 0.4.68 已审查源码上继续，保留主线较新的手帐与字体。PR #55 继续承载本次修订；不自行合并，不部署或上传体验版。

## 功能和边界

- 作者明确同意后，整本快照进入待审；管理员检查完整 `.birdjournal` 的每页和媒体后，按实际 SHA 和审核 revision 批准。待审内容对无其他授权的用户不可读。
- 原有在线整本页新增「公开整本」；作者列表显示待审/已公开/未通过及原因，公开撤回与「停止全部共享」分开。公开撤回保留独立的私信/群聊授权；原稿和已获准保存的副本不删除。
- 微信整本卡片即时返回固定公开图片/标题/入口，再校验公开状态与当前账号后解析到阅读页。超时/旧服务/撤回不会使用私有页截图或标题。原有完整阅读器支持账号入口、重试、收录和既有副本权限。
- 举报使用应用自有主题底抽；记录当前页和选择的问题类别，进入服务器审核列表。管理员可按当前版本重新拒绝，后续公开访问立即受控。公开撤回后也不能继续下载审核片段。
- 浅色次要文字对比度增强，整本操作采用两列布局，按下态显式保留圆角；窄屏、长标题、横屏、微信胶囊、安全区、来源/既有模块回归分别复核。

## 服务端操作（尚未在生产执行）

新接口 `/api/v1/community/book-publications`；普通用户走既有注册账号鉴权，审核只接受现有 staff API-key 身份。SQLite 启动时添加表/索引，不改已有私密快照。需按团队现有流程备份、部署、在测试库做两账号验收；本文不提供或改变凭证。

在已配置该服务环境的 backend 目录中：

```bash
python -m bird_business.book_moderation list
python -m bird_business.book_moderation download book_ID --output reviewed.birdjournal
# 用「整本文件」阅读器检查所有页面、媒体和原件信息。不能仅凭标题批准。
python -m bird_business.book_moderation approve book_ID --revision bookreview_ID --sha256 INSPECTED_SHA256
python -m bird_business.book_moderation reject book_ID --revision bookreview_ID --sha256 INSPECTED_SHA256 --reason '请移除敏感信息'
```

ID/revision/SHA 必须来自实际待审/举报列表和已校验文件。CLI 限定本机 127.0.0.1:8200，读取既有 `/etc/bird-assistant/business.env`；独占创建输出文件并校验完整字节。撤回/重新提交之后旧审核会被拒绝。编辑本机原稿不会更新旧快照，需要重新准备新版本。

## 验证及仍待验收

团队 **1,079** / 私有 **1,077** 客户端测试；后端 **669 通过、53 跳过**，严格 Ruff、模板编译与预检通过。源码双主题矩阵、逐例审计与实际本地后端→客户端元数据契约见[画廊](design/delivery-0.4.69/README.md)。最终精确提交 CI 在 PR 和当前交接页记录。

源码投影不是 iPhone/Android、微信分享或真实服务证据。仍需原生键盘/安全区/果冻 FPS/冻结、文件/媒体/配额/重启、实际编译包大小，以及部署后两账号分享、撤回和审核。raw main/field 接近 2 MiB；原始文件目录字节不能代替 DevTools 上传包分析。无外部 H5 托管、讨论帖子整本附件、可编辑原稿同步、混音或 MP4。资料库不加首页/底栏入口；全程序导航教程留待深入讨论。
