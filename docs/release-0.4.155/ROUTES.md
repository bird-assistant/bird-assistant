# 全部页面与操作入口

「指南」均指「我的 → 羽迹指南针」，搜关键字后打开文章，点文末入口。先用游客，再用甲乙两个测试账号和测试数据。详情页通过上级页面进入，保留有效的对象、账号及回传通道。投影名对应一个示例状态，其他流程需要逐项实测。

|相对小程序根目录的路径|入口与验收动作|投影名|
|---|---|---|
| `pages/home/index` | 首页 → 搜索鸟种 / 日期 / 鸟讯范围 / 筛选 → 上拉「本区域鸟讯」→ 定位，再点记录 → 查看详情。另测书签、找鸟、关闭后回到原视野。 | `mapBHome` |
| `pages/identify/index` | 识别 → 实时、单张、导入素材、声音 → 保留一帧 → 切换目标 → 复核并保存。分别拒绝相机与麦克风。 | `identifyLive` |
| `pages/journal/index` | 手帐 → 新建 → 相册 / 观察记录 → 选择素材 → 版式和 AI → 编辑。已有手帐左右切换，长按上滑分享，中途松手取消。 | `journalDeck` |
| `pages/community/index` | 讨论 → 最新讨论 / 我的发布 / 我的收藏 → 帖子、图片参数、回复。发帖 → 预览 → 本机草稿 → 重开。 | `forum` |
| `pages/profile/index` | 我的 → 登录后调整快捷入口，试长按、换位选择与还原。逐个打开观察相册、日历、观察与识别历史、收藏的本机观察、收藏地点、记录详情、头像裁剪。 | `personalHome` |
| `field/hub/index` | 我的 → 鸟种资料库 → 搜索 → 鸟种资料 → 图鉴、出现地点、相关讨论。另走「云端私人观察」「徽章与成长」及讨论详情。 | `librarySettled` |
| `field/picker/index` | 首页 → 地点 → 找附近 → 使用附近区域，或轻点地图 → 使用所选地点。另测出行更改和地点收藏。拒绝、超时、返回、手动改选都不能误落点。 | `pickerSelected` |
| `field/social/index` | 我的 → 鸟友号与隐私 / 我的好友 / 观鸟群聊 / 私信与通知。用甲乙测试好友申请、动态、私信、群邀请、成员、群设置、转发、屏蔽名单。 | `inbox` |
| `field/studio/index` | 登录 → 我的 → 布置主页。换头像框、封面、标签，切换林间枝影和水岸鸟踪，取消后重开。 | `personalStudio` |
| `field/post-edit/index` | 讨论 → 我的发布 → 自己有编辑权限的帖子 → 编辑。保存前返回，核对草稿和原帖。 | `editSignedPost` |
| `field/compare/index` | 我的 → 鸟种资料库 → 鸟种对比，或识别复核 → 对比候选。测一、二、三列及删除、横滑、选回候选。 | `comparisonPage` |
| `field/trip/index` | 旧版出行链接，正常自动前往 travel/trip。开发者工具用此路径无参数启动，模拟分包失败，试重新打开、返回地图。 | `legacyTripFailure` |
| `field/nearby/index` | 旧版附近找鸟链接，正常转至首页找鸟。用此路径无参数启动，测返回和失败重试。 | `compatNearbyError` |
| `field/notes/index` | 我的 → 我的随手记 → 写一笔 → 文件夹 / 标签 / 分享。显式开启浮窗后测拖动、吸边、切换已有笔记、收起和恢复。 | `notesList` |
| `field/backup/index` | 我的 → 本机备份与恢复。只用测试资料，先导出并确认可打开，另测账号副本、按类别取回、取消。 | `backupReady` |
| `field/cloud-vault/index` | 本机备份与恢复 → 单独备份收藏地点 · 需开通。当前 CloudBase 关闭，检查不可用提示与返回。 | `vaultReady` |
| `field/daily-quiz/index` | 登录 → 我的 → 每日观鸟问答，或把每日问答设为快捷入口。答题后重进，检查当天状态。 | `dailyQuiz` |
| `field/capture-recovery/index` | 指南搜「拍摄被打断」→ 拍摄恢复工作区。另测拍摄中断后识别页的恢复提示，核实不重复导入。 | `captureRecovery` |
| `field/post-clip/index` | 讨论 → 发帖 → 发视频（10 秒内）或声音。需服务支持，检查暂不可用和返回时保留草稿。 | `clipPostEmpty` |
| `field/help/index` | 我的 → 羽迹指南针。切分类、搜关键词、打开文章和操作入口，重看各项导览并中途退出。 | `helpHome` |
| `field/media-studio/index` | 指南搜「媒体工作台」或「把照片」→ 打开媒体工作台 / 已发附件与撤回。测顺序、预览、发送范围。 | `studioPost` |
| `field/forum-repair/index` | 指南搜「管理目录」→ 媒体目录核对。先查空状态和取消，不在真实库制造损坏。 | `forumRepairChosen` |
| `field/sync/index` | 手帐 → 原稿同步，或指南搜「可编辑原稿」→ 私有原稿同步。登录后测冲突、取消、异机副本。 | `syncPopulated` |
| `journal/editor/index` | 手帐 → 新建或打开已有手帐 → 编辑。测两张横图 4∶3 首次生成、字号加粗、旋转、视频、录音、分页、键盘和重开。 | `editorSquareSelected` |
| `journal/reader/index` | 手帐 → 选一本 → 阅读。测翻页、媒体、配乐、编辑返回、整本视频和 PDF 导出入口。 | `journalReader` |
| `journal/shared/index` | 乙在私信中打开甲发来的单页手帐，或从公开的单页手帐帖子进入。检查权限和失效提示。 | `sharedJournal` |
| `journal/collection/index` | 手帐 → 收录手帐。切换收到的整本文件、在线整本、公开分享、私信和分页。 | `collectionOffline` |
| `journal/received/index` | 收录手帐 → 收到的整本文件，或私信打开整本卡片。另走分享 → 发送整本只读文件。 | `receivedMediaReader` |
| `journal/network/index` | 手帐 → 长按上滑 → 在线共享整本。检查仅在线阅读 / 允许保存副本、我的共享和撤销访问。 | `networkPublish` |
| `journal/discussion/index` | 在线整本管理 → 选择本人可公开的整本 → 发讨论帖 → 填写介绍、预览、返回。只用测试内容，勿提交真实帖子。 | `bookDiscussionEdit` |
| `journal/library-backup/index` | 指南搜「阅读与收录」→ 阅读资料备份。测试收到的文件、取消和恢复到副本。 | `readingBackupLong` |
| `journal/storage/index` | 指南搜「空间不足」→ 手帐素材与恢复。查占用、引用、文件回收、原稿和恢复副本。 | `storageEmpty` |
| `journal/repair/index` | 指南搜「管理目录」→ 手帐目录核对。仅在隔离的测试库验证中断后恢复。 | `repairChoices` |
| `journal/web/index` | 在线整本 → 网页阅读与权限，或已收到且可访问的整本 → 网页阅读。测试终止会话，遮住阅读码。 | `webOwner` |
| `travel/trip/index` | 首页 → 出行顾问 → 更改 → 找附近 / 手动选点。选关注鸟种、收起找鸟线索、查建议依据。我的 → 观鸟咨询记录重开。 | `mapTripSetup` |
| `encounter/review/index` | 指南搜「逐帧」→ 相遇线索对照 / 本机对照报告。加入照片和录音，核对目标与历史。 | `encounterAgree` |
| `encounter/repair/index` | 指南搜「管理目录」→ 相遇目录核对。检查无数据提示、返回和测试副本恢复。 | `recoverPlan` |
| `personal/appearance/index` | 我的 → 设置与缓存 → 小鸟与日历外观。切换小鸟、轻动、照片和位置，确认预览与应用。 | `lookDefault` |
| `personal/settings/index` | 我的 → 设置与缓存。切主题、微信权限、实时识别 · 区域辅助、备份、存储和清理缓存确认。 | `personalSettings` |
| `portable/transfer/index` | 指南搜「成组备份」→ 多份媒体原件 / 相遇原件与报告。测试导出、校验、取消和原件重开。 | `originalsStudio` |

## 资源分包

以上 40 个入口含两个旧链接。团队版共注册 41 项，扩展版 50 项。下列入口用于加载资源，用户从对应功能验证，无需找独立菜单。

|路径|版本|测试入口|
|---|---|---|
| `typography/index` | 仅扩展版 | 手帐 → 编辑 → 文字样式，切换字体后阅读 |
| `typography-hand/index` | 仅扩展版 | 手帐 → 编辑 → 文字样式，切换字体后阅读 |
| `typography-brush/index` | 仅扩展版 | 手帐 → 编辑 → 文字样式，切换字体后阅读 |
| `paper-art-a/index` | 仅扩展版 | 手帐 → 编辑 → 纸张 / 装饰 |
| `paper-art-b/index` | 仅扩展版 | 手帐 → 编辑 → 纸张 / 装饰 |
| `paper-art-c/index` | 仅扩展版 | 手帐 → 编辑 → 纸张 / 装饰 |
| `typography-running/index` | 仅扩展版 | 手帐 → 编辑 → 文字样式，切换字体后阅读 |
| `typography-cursive/index` | 仅扩展版 | 手帐 → 编辑 → 文字样式，切换字体后阅读 |
| `calendar-art/index` | 两版 | 我的 → 日历，切换月份 |
| `typography-extra/index` | 仅扩展版 | 手帐 → 编辑 → 文字样式，切换字体后阅读 |
