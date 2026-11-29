# 0.4.32 个人页、私聊群聊与回复工具

2026年11月30日（北京时间）。继续使用个人 `feat/map-b-round-1` 与[团队草稿PR #36](https://github.com/bird-assistant/bird-assistant/pull/36)。本轮不合并、不部署、不上传体验版、不调用模型。完整契约与复现方式见[英文说明](en/VISUAL-0.4.32.md)。

| 实际源码预览 | 本轮内容 |
| --- | --- |
| [个人页](design/visual-0.4.32/profile-board.png) | 照片封面、真实观察统计、相册／日历、收藏地点与设置 |
| [个人工具](design/visual-0.4.32/profile-tools-board.png) | 本机资料、头像裁切、私人观察历史与原始记录 |
| [账号](design/visual-0.4.32/account-board.png) | 登录、注册、社区资料与隐私选项 |
| [鸟友与消息](design/visual-0.4.32/social-board.png) | 私信列表、好友申请、群聊列表、私聊 |
| [会话工具](design/visual-0.4.32/messaging-board.png) | 群聊、群资料、分享卡片、转发公开帖子 |
| [发现与成长](design/visual-0.4.32/discovery-board.png) | 外部鸟讯画廊／时间线、鸟种资料库、现有徽章 |
| [随手记与备份](design/visual-0.4.32/personal-utilities-board.png) | 随手记编辑、原图文件备份、账号专属收藏副本 |
| [讨论与音画复核](design/visual-0.4.32/forum-pair-board.png) | 方角大图与圆角缩略图、回复折叠／展开、照片加录音 |
| [短可用窗口](design/visual-0.4.32/short-window-board.png) | 327×327个人页、会话工具、主页布置与群设置 |

![个人页源码预览](design/visual-0.4.32/profile-board.png)

采用B的轻盈照片方向：[设计概念](design/visual-0.4.32/profile-concept.png)仅为虚构概念。以上画板来自实际控制器、WXML/WXSS和明确的布局样本，不是真机或真实账号截图。[照片署名](design/journal-0.4.27/fixtures/credits.json)保留。

帖子编辑的大图保留透明背景与方角，小缩略图使用12px圆角。左右滑动同步当前附件与参数；点击大图进入原生多图预览，缩略图下的前后箭头调整顺序。附件ID、原件、相机信息、写作选图与草稿顺序均保留。按反馈不改变保存草稿／发布按钮尺寸。

回复组改为白色对话外框、顶部小尖角和细分支线，保留真实父回复、三层预览折叠、展开及账号草稿。新增真实的回复点赞、发布者置顶接口；每帖一条置顶，分页外的置顶仍单独显示。仅已审核且属于该帖的回复可以操作，只有发布者可以置顶。PUT／DELETE重试幂等，旧取消请求不会撤销新置顶。

**这些回复功能须团队后续更新业务后端后才能在手机上启用。** 客户端按详情能力开关展示，旧服务不会显示虚假的按钮或计数。本轮仅提交源码和新增SQLite表／索引，不操作运行服务或数据库。私人前端镜像不含团队后端；后端来源为PR #36。

个人资料与主页布置分开进入；保留封面取景、主题、标签、状态、代表作排序、访客预览与保存。宽窗口用独立滚动区：个人身份／工具约占三分之一、相册占三分之二；私聊／群聊用会话列表加当前会话。中等展开窗口的主页布置为一半预览、一半工具，更宽时为三分之二预览、三分之一工具。短窗口回到单列，聊天输入与工具独立于消息滚动，个人封面更紧凑。[展开个人页](design/visual-0.4.32/profile-trifold.png) · [主页布置](design/visual-0.4.32/profile-studio-dual.png) · [展开私聊](design/visual-0.4.32/chat-dual.png) · [展开群聊](design/visual-0.4.32/group-trifold.png)。

切换会话先保存本账号草稿，再恢复目标会话草稿；保存失败或有待发送卡片时保留当前页。旧会话／旧账号请求不覆盖新内容。回看旧消息时保留位置，并提供返回最新消息；页面展开或打开列表不会发送消息。

照片与录音现能同屏回看，分别保留候选、人工确认、笔记和元数据，不自动把声音归到画面中的鸟。[并列音画](design/visual-0.4.32/photo-audio-dual.png) · [录音与伴随照片](design/visual-0.4.32/audio-photo-phone.png)。当前视频仍仅预览／私人保留。

队友[个人页原型PR #35](https://github.com/bird-assistant/bird-assistant/pull/35)仍未合并。七位UID、资料／头像审核、经验等级与每日问答需后续统一契约和迁移；本轮沿用现有鸟友号、头像、真实成长积分及徽章，不伪造新等级。已接受的手帐透视、长按／分享／入桶控制器不变。完整快速／等候系统、字体原生输出、帖子进入动效及写作路由仍有后续工作；[识别会话工程计划](CAPTURE-SESSION-PLAN-0.4.32.md)单独记录。

验证：593项客户端测试、WCC30/WCSC34、63项后端定向测试和定向Ruff检查通过；417个可用窗口共32,943个源码案例，后续变更另复查4,170个相关案例，最终11窗口画板另检查869个案例。[机器可读结果与边界](design/visual-0.4.32/validation.json)。这些不是设备数量；原生键盘／输入法、长会话、消息卡片、提醒授权、媒体解码及物理折叠／铰链仍需真机验收。

Windows更新仍在个人仓库运行 `git fetch origin feat/map-b-round-1 main`、切到现有功能分支并 `git pull --ff-only`，再运行 `npm ci`、`npm run setup`、`npm run verify`。先检查并保留本机未提交工作。DevTools编译后版本应为0.4.32；个人main继续仅存英文计划与评审资料。
