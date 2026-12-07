> 当前源码批次 **0.4.85**：三份媒体工作台、公开多片段／回复审核、私信群聊附件与撤回回执。 [交付／验证边界](../../docs/client-delivery-0.4.85-20261207.md)；部署、真机、推送权益、合并、Upload 分别待验。

> 当前为 0.4.46：个人页红点移至头像头部，讨论标签与消息入口增加独立提醒；见 [中文记录](REPAIR-0.4.46.md)。公网写作 / 出行路由现已可命中，下一步先做登录后的配置检查，再决定部署。以下历史全部保留。

> 当前为 0.4.45：点赞 / 收藏采用实心图标而非选中底色，细化私信和群聊两种主题，见 [中文评审与截图](REPAIR-0.4.45.md)。部署与真实服务 / 手机 QA 留到下一轮同一聊天。以下历史全部保留。

> 当前为 0.4.44：明亮深色快门与观察日历单层毛玻璃，见 [中文评审与截图](REPAIR-0.4.44.md)。每日问答的活动 / 奖励设计记入后续；下一轮同一聊天中交互部署与 QA。以下历史全部保留。

> 当前为 0.4.43：本轮集中修复深色控件对比，见 [中文评审与前后对比](REPAIR-0.4.43.md)。部署与真实服务验证按用户要求留到下一轮同一聊天中交互完成。以下历史全部保留。

> 当前为 0.4.42：地图拖动、图鉴照片滑动、主题与整套徽章。见 [中文评审](REPAIR-0.4.42.md) 与 [维护者部署交接](../../docs/PR/0.4.42-zh.md)。线上写作 / 音频路由和真机验收仍未完成；内部英文完整计划保留在个人仓库。以下历史全部保留。

> 0.4.41 团队交接见仓库 docs/PR/0.4.41-zh.md；内部下一步保留英文，历史条目全部保留。

# Current: 0.4.41 — species interactions, nearby evidence and focused page repairs

1 December 2026 (Beijing). [English repair review, source screenshots, limits and Windows update commands](REPAIR-0.4.41.md). Runtime: `feat/map-b-round-1`, [private draft PR #5](https://github.com/NoctisBaguette/bird-assistant-miniprogram/pull/5). Team source including the trip backend: [draft PR #39](https://github.com/bird-assistant/bird-assistant/pull/39). Private main remains documentation/evidence only. The user has not yet simulator-tested 0.4.40; their supplied screenshots are not represented as verified failures of that revision.

All prior history, including the original 48 items and every earlier R item, remains below unchanged. This newest status supersedes older descriptions of the same feature.

| ID | State / next action |
| --- | --- |
| R303 | SOURCE-COMPLETE — transparent species facts panel, elastic three-tab underline; identity always eases to the top; places/posts only move a below-midpoint bar up under the header; above-midpoint position remains. Stable mounted hero prevents content-height jumps; finger/new tab/hide cancels scrolling |
| R304 | SOURCE-COMPLETE — species/place-to-map handoff fills the bird search name as well as its filter; X clears both. Existing public scope, sorting, zoom and location precision remain |
| R305 | FIRST STAGE SOURCE-COMPLETE — `找鸟线索` inside the advisor, up to five deduplicated temporary watched birds, no silent sixth-item eviction; existing public species/place API, nearest 50 areas, radius filter, observation dates/counts/distances, per-bird retry and stale-result cancellation. Works without Qwen. No-record does not mean absent; this is recorded evidence, not an encounter probability |
| R306 | SOURCE-COMPLETE / SERVER UPDATE FOR 50 KM — 10/30/50/80 km search ranges; existing dawn plus generated daylight/sunset/night backgrounds chosen by selected departure hour, shared custom header and refined form/overlays. Time bands are decorative, not astronomical sunrise or weather forecasts. An older server rejecting 50 km gets a useful alternative-range message; the evidence explorer can already filter to 50 km |
| R307 | SERVER SOURCE-COMPLETE / HOSTED ACCEPTANCE OPEN — reserve final-answer time in the 48-second Qwen budget; after an optional model lookup times out, finalize once from existing validated evidence instead of repeating the slow tool round; stop late extra evidence calls. Offline timeout/finalization regression passes. Hosted model latency, credentials, proxy and deployed revision still require authenticated diagnosis. Public readiness only proved the vision service ready; no paid inference, credentials change or deployment occurred |
| R308 | SOURCE-COMPLETE — scoped notes pane spacing, full write target, quieter empty/list surfaces; saved-place vertical ellipsis; readable settings rows, account/privacy shortcut grid and account explanation, backup/export/recovery spacing. Private-observation page now explains the actual save flow and the distinction from journal backup |
| R309 | FIRST RENDERED SAMPLE INTEGRATED — generated enamel/embroidered community-contributor badge replaces that badge's old icon; generated day/dusk/night hero art, packaged under the field subpackage. Remaining 12 badge designs and the rank emblem still need individual art direction/rendering; this checkpoint does not claim the whole badge collection is redesigned |
| R310 | DESIGN DECISION / NEXT — keep manual System / Light / Dark selection in Settings. Current automatic system theme remains. Audit token usage and isolated components before implementing a manual override; do not ship a toggle that only changes some surfaces. Future day-bird/night-owl outline logo can indicate theme; no logo replacement or hidden logo gesture yet |
| R311 | SOURCE-COMPLETE — photo and parameter faces keep the supplied dimensions, photo uses aspectFit, rounded clipping belongs to faces rather than the perspective stage; successive flips advance by +180 degrees; scroll gestures do not flip; reduced-motion transition preserved |
| R312 | LOCAL VALIDATION — 704 client tests, typecheck/native WXML/WXSS compilation; 552 backend passes / 53 optional-runtime skips, 87.64% coverage; 234 light + 234 dark source geometry cases over thirteen windows, 13 photo-window geometry checks and intermediate-turn captures. Source projections are not WeChat/device acceptance; native fonts, IME, 3D rendering, package size and phone service flows remain open |
| R313 | P1 / OCCURRENCE EXPLORER — extend the evidence-first view with provenance/freshness/deduplication, vetted association/public sources and licensed bounded web retrieval. Add seasonal/time/weather context only with stated support. Validate effort/negative observations and calibration before any encounter probabilities. Province search requires real administrative boundaries and bounded spatial queries; blank must never mean an unbounded expensive search. Current radius/first-50 limitation remains visible |
| R314 | NEXT EXECUTION ORDER — native acceptance of 0.4.40/0.4.41 and actual upload package → hosted parity including trip patch, replies/group events and Qwen writing → original R298 system/cache/cancellation work and R299 recognition acceptance → R300 bilingual content evaluation. Keep all prior open items; avoid another unrelated visual rewrite |

The existing central Identify control, journal gestures/fog, map result deck, notification semantics, profile ticket and twelve-month background coverage are not redesigned here. No experience upload, server deployment, real message, paid inference or CloudBase activation was performed.

---

# 当前：0.4.40 — 按反馈恢复地图与手帐交互

[英文修复评审、截图、控制器录像及完整 Windows 更新命令](REPAIR-0.4.40.md)。继续 [团队草稿 PR #39](https://github.com/bird-assistant/bird-assistant/pull/39)。本轮仅修复用户列出的问题，保留完整历史。

- 恢复地图照片鸟讯卡、观察列表和定位波纹；修正独立拖动条与标题布局。
- 手帐静止/仅长按时无雾；上滑渐显小范围云雾，增加毛笔标题和透视/缩小幅度；区分按钮与手势分享的背景纸页，保留已挂载预览以复用缓存和适配缩放。
- 修正鸟种资料库布局、输入/占位文本行框、分享图标、票券孔位；会话弹性指示条、论坛消息入口和“我的”待办红点。
- 全月份使用本地背景与失败回退；当前复用已有三张图片，不声称新增十二张摄影作品。
- 后续顺序：真机/开发者工具与实际分包验收 → 已有后端功能部署 → 识别会话/缓存同步与性能 → Qwen 内容评估。票券交互与月份图片策划留在后续。

英文完整计划见 [docs/en/NEXT-STEPS.md](en/NEXT-STEPS.md)。原 48 项与历次 R 项均保留；下面是之前的原始记录。

---

# 当前检查点：0.4.39 — 交互、清晰度与缓存修复

本轮建立在已合并的 PR #38（`ebc7b21`）之上，请为 0.4.39 新建评审，不再修改已合并的 PR。[中文交接](../../docs/PR/0.4.39-zh.md)；[截图、控制器回放与完整更新命令](REPAIR-0.4.39.md)。

客户端本地验证 688 项通过；后端全量 551 项通过、53 项可选跳过，覆盖率 87.64%。弹层按钮与拖动区域分开，手帐直接核验 PNG 像素，照片回复和群资料系统消息已实现客户端/后端契约。后端新增功能仍需维护者部署；本机签到不冒充云端同步或账号经验。

原始 48 项及历史修订完整保留。私人仓库的英文计划是内部进度与下一步的规范版本。原生模拟器/手机验收仍待完成，不能从源码测试宣布腾讯地图鉴权错误或全程序卡死已经消失。

---

# 当前：0.4.38 手帐／地图反馈修复

见 [本轮中文交接](../../docs/PR/0.4.38-zh.md) 与 [评审、动效、Windows 更新命令](JOURNAL-MAP-0.4.38.md)。现有团队草稿 PR #38 继续更新。

本轮完成：每日问答自愿入口、持久预览清晰度迁移、首末圆点逻辑、不透明云雾与卡片终点、白色方向提示、等大三操作、亮金收藏角标、恢复定位准星及具体原生 Promise 空异常路径。保留已接受的 E 透视与原件／撤销数据。

下一步：微信完整编译与实际上传包分析；模拟器后台恢复／Tab／分享退出复测；手机手势与折叠窗口连续性。整机冻结是否消失仍需原生验收，不能用源码检查替代。随后再推进已记录的快速／等候识别会话与鉴权后的同步／写作／语音联调。

以下保留之前的项目记录。

---

# 当前：0.4.37 — 手帐持久预览、地图图层与原生对齐

2026年11月30日（北京时间）。[本轮界面、三段动效、验证与完整 Windows / 微信开发者工具更新命令](JOURNAL-MAP-0.4.37.md)；[团队交接](../../docs/PR/0.4.37-zh.md)。基于团队 main `6afb674abc2c6b15673cc2ae9dbf55d5e566797d`，包含已合并的个人页／每日问答、资源压缩与后端管理改动。原 PR #36 已合并，本轮继续通过现有 fork 分支发起新草稿评审，不直接写入团队 main。

本轮已完成：手帐暖滑动只使用持久 PNG，实际修改才失效自身预览；森林聚光舞台、透明脉冲、上下渐隐云雾；静止三个圆点连续交换、标题与日期分行、长按重命名及“打开／分享／删除”；地图收藏开关与金色标记、完整年份；隔离组件本地样式和原生合法选择器；地图／定位／中央识别图标居中；短窗口裁剪和筛选面板适配。可选页面滚动拒绝、重复原生视口读取及预览准备超时也已处理。

验证：656 客户端测试，34 WXML／38 WXSS 编译，15 路由；5,416 亮色对齐场景、2,041 夜间固定栏场景，3,681 次图标／组合居中检查，1,264 个操作组及 327 帧真实编译控制器回放。浏览器源投影不能替代微信渲染、真机性能与实际上传包分析。用户日志不能单独证明整机冻结根因或服务器宕机；未修改本地 canary 选择。

下一步：微信完整编译与手机回归，检查缓存切换、操作取消／分享关闭／入桶、收藏图层、日期、图标及折叠连续性；随后继续快速／等候识别的拍摄会话所有权和取消，以及鉴权后的写作／语音／同步联调。保持现有 AppID 与本地资料，无需为升级清空手帐或缓存。未部署服务、调用模型、发送真实消息、激活 CloudBase 或上传体验版。

R259–R267、原48项及全部英文历史保留在[个人英文计划](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md)。约90%不是停止条件。

## 历史检查点（保留原文）

# 当前：0.4.36 — 手帐轮播及固定控件回归修复

[实际界面、动效、验证及完整Windows更新命令](JOURNAL-CAROUSEL-0.4.36.md)。统一3:4封面，保留真实编辑／分享／导出比例；位图完成前保留轻量排版，修复闲时队列阻断、编辑返回的加载标记、旧回调及尺寸测量竞争；向上分享更明显缩小并停在雾区内。顶部改为不滚动view，保留E透视、云鸟／发光、隐藏背景及入桶。

639测试与33 WXML／37 WXSS通过；轮播3336源码场景，固定栏每种主题1947场景，真实Page手势回放327帧。原生加载／帧率及手机验收仍待确认。继续[团队草稿PR #36](https://github.com/bird-assistant/bird-assistant/pull/36)，不合并团队main、PR #35，不部署或上传体验版。R251–R258及全部原历史见[个人英文计划](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md)。约90%不是停止条件，后续继续原生／线上、完整拍摄会话及同步工程。

---

# 当前：0.4.35 — DevTools更新、只读发布检查及联调

约90%是视觉进度估计，不是停止条件。继续修复视觉与兼容问题，并推进原生／线上联调，再做拍摄会话和同步工程。运行界面仍为0.4.35，本次只增加发布工具及交接说明。

[当前完整Windows命令及体验版检查](DEVTOOLS-UPDATE-0.4.35.md)已恢复。团队代码继续通过[草稿PR #36](https://github.com/bird-assistant/bird-assistant/pull/36)共享，尚未合并团队main。`npm run preflight`只读检查版本／本地配置／原始目录体积；可选 `--remote`仅三个无凭据GET，区分视觉就绪、旧社区契约、缺失写作路由、待鉴权及网络未验证。

627项客户端测试及33 WXML／37 WXSS通过；运行／视觉源码不变，旧布局证据保留为基线。10:58北京时间：视觉200／ready，社区200但缺签到／群末条／群头像能力，手帐能力404。需核对运行服务版本及代理，不能据此称整个服务宕机或密钥无效。实际上传大小、手机交互和鉴权后实际操作尚待验收。

R245–R250、原48项和全部历史保留在[个人英文计划](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md)。本轮未部署、合并、请求模型、发送真实消息或上传体验版。

---

# 当前：0.4.35 — 会话、语音、玻璃与深色界面检查点

本轮实现消息尖角气泡与时间分组、输入末尾留白、按住语音直接转写/左右手势、周边压暗的双指裁切、紧凑群设置分区、玻璃日历及系统深色界面。主视觉覆盖5/5标签和14/14路由外观，约90%仅为视觉估计。实际界面与动效见[本轮评审](VISUAL-0.4.35.md)。

下一步先做[体验版及线上联调](RELEASE-CHECKPOINT-0.4.35.md)，再完成快速/等候识别系统、同步及PR #35协调集成。保留现有草稿PR，未合并、部署、调用模型、发送真实消息或上传体验版。完整浅色回退与已确认手帐控制器保留。以下历史记录继续保留。

---

# 当前：0.4.34 整行会话、群头像与影像日历

2026年11月30日（北京时间）。[实际画板与接口](VISUAL-0.4.34.md) · [进度与下一体验候选](RELEASE-CHECKPOINT-0.4.34.md)。普通高／中／小手机显示四／三／两行完整群聊，统一粗体和白色渐隐，折叠保留滚动；输入一行起步，最多五行内部滚动，框内独立麦克风／附件／发送条；好友备注直接进入。

群主可1:1裁切、缩放／拖动／旋转并明确保存头像；后端校验群主、媒体归属、正方形与版本，只向成员／受邀者提供当前私密图。十一月日历使用带署名和日期的摄影，增强日期对比。地图选点页补齐共享标题、全窗口地图、紧凑操作和旧定位防护。

视觉覆盖为5/5主Tab、14/14路由外壳；整体打磨估计约90%，不等于全部产品工程完成。下一步应以0.4.34做DevTools打包、手机及匹配业务服务验收。完整快速／等候、原生字体／Canvas／导出、PR #35契约及其他月份选图继续单独跟进。已接受手帐动效不变。本轮不合并、不部署、不上传体验版、不发送消息、不调用模型。

R224–R233与全部原48项、R系列历史保留在[个人英文计划](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md)。以下保留团队原有记录。

---

# 当前：0.4.33 紧凑会话、语音输入与每日活动

2026年11月30日（北京时间）。[本轮实际源码画板、接口与验收](VISUAL-0.4.33.md) · [团队草稿PR #36](https://github.com/bird-assistant/bird-assistant/pull/36)。消息列表强化昵称／单行摘要／右上时间／红色未读，群聊优先独立滚动，短窗口切换；双屏大小一半列表一半聊天，更宽窗口三分之一／三分之二。好友申请／群邀请改为紧凑身份行与独立操作行，设置／收藏地点改为紧凑分组列表。

私聊、非好友消息与群聊均加入明确的录音→转写→核对→加入草稿→独立发送流程。业务服务新增真实有界千问转写、独立语音额度、账号北京时间每日签到，以及符合入群／屏蔽边界的群末条预览。观察日历统计真实有效日期，签到与观察分开；两者分享只带天数和固定风景图。本轮不引入奖励、问答积分或UID迁移。新功能仍须后续更新业务服务并做原生权限、模型权限与网络验收。

已接受的手帐透视和长按／分享／入桶保持不变；队友PR #35仍待协调。完整快速／等候系统、字体／Canvas／导出、长会话与物理折叠验收单独推进。本轮测试数和窗口证据见[验证记录](design/visual-0.4.33/validation.json)。不合并、不部署、不上传体验版、不发送消息、不调用模型。

R212–R223及全部原48项和R系列历史保留在[个人仓库英文计划](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md)。以下保留团队原有记录。

---

# 当前：0.4.32 个人页、消息与回复工具

2026年11月30日（北京时间）。[本轮源码画板、接口与验收边界](VISUAL-0.4.32.md) · [团队草稿PR #36](https://github.com/bird-assistant/bird-assistant/pull/36)。个人页／主页布置、账号／隐私、私聊群聊及相关工具已做视觉重整；讨论新增附件顺序、回复对话框与真实点赞／发布者置顶，音画同屏复核保留各自证据。回复接口须后续更新业务服务才启用，本轮不部署。

593项客户端测试、63项后端定向测试、模板编译及32,943项源码窗口案例通过，另有相关变更复查。原生键盘、长会话、提醒授权、媒体与折叠验收仍待进行。队友PR #35未合并，其UID／审核／经验与问答契约需后续协调。本轮不合并、不上传体验版、不调用模型。

[快速／等候会话工程计划](CAPTURE-SESSION-PLAN-0.4.32.md)。R199–R211及全部原48项与R系列历史保留在[个人仓库英文计划](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md)。以下保留历史记录。

---

# 当前：0.4.31 手帐透明圆角与识别子页

2026年11月30日（北京时间）。[本轮实际预览、动效与验收边界](VISUAL-0.4.31.md) · [团队草稿PR #36](https://github.com/bird-assistant/bird-assistant/pull/36)。保留已接受的相邻封面透视；修复圆角后白底、短外屏右操作列、完整颜色面板、对比选框、讨论统一标题/分享行/回复组，以及识别导入至结果/保存各子页和展开窗口布局。

587项客户端测试、WCC30/WCSC34通过；417个可用窗口共29,607个源码布局案例，相关裁切组件另复查1,251个案例。手机与短外屏生产控制器回放共654帧。源码投影不替代微信真机的键盘、媒体播放、手势、分享菜单、Canvas及折叠验收。

下一检查点先确认当前页面，再进入个人页与私聊群聊。快速/等候完整系统工程、字体原生集成、帖子展开动效和写作服务路由仍单独待完成。本轮不合并、不部署、不上传体验版、不调用模型。R187–R198记录在个人仓库英文计划；以下保留团队原有历史。

---

# 当前：0.4.26 地图稳定性与照片优先详情

2026年11月29日。候选分支仍为 `feat/map-b-round-1`。[本轮改动、实际预览与服务依赖](MAP-0.4.26.md) · [团队草稿PR #34](https://github.com/bird-assistant/bird-assistant/pull/34)。

本轮落实完整原生地图、手动/自动弹层展开状态、去除灰色加载背景和搜索箭头、定位保留倍率并居中于可见区域、短窗口折叠筛选、展开态半屏/三分之一共享详情区，以及无照片衬底的观察/鸟种详情。客户端523项测试和模板编译通过；社区服务28项测试及定向Ruff通过。

下一步先做微信原生长会话与折叠/返回验收，尤其全局点击失灵问题；地图视觉验收后再推进手帐。所选位置精度修复代码待团队部署，旧服务不会继续静默发布偏移数公里的点；旧约略记录须作者重新分享原始点或重选位置。本轮不部署、不上传体验版。

R140：完整地图与加载操作；R141：自动/手动状态及长会话失灵待验收；R142：倍率与居中；R143：详情视觉与照片；R144：精确选点契约待部署；R145：面板高度和触摸归属。R135–R139及原48项历史均保留在下方。

---

# 当前：0.4.25，先落地01出行顾问首页

2026年11月29日。用户已选01用于顾问及两种详情。[0.4.25实际渲染与更新说明](MAP-0.4.25.md)已准备；包、启动和诊断一致。当前先实现顾问：头图、统一设置组、紧凑起点选择、单一主操作；按钮不遮问题框，既有调用／历史／建议结果保留。

511项测试及4,170项顾问布局检查通过。此前9,591项为0.4.24全地图快照，不能相加或扩大为真机认证。R135已选01，顾问先交评审、两种详情后续；R136全幅地图／共享辅助区、R138筛选收起仍待实现；R137保留设备证据；R139记录本次顾问实现。后续先对照顾问，再做详情；手帐、消息、识别、深色及服务端不在本次范围。

[概念及折叠导航归属](MAP-VISUAL-EXPLORATION.md)。旧ID与交付历史保留。

---

# 当前评审：地图新参考与折叠导航归属

2026年11月29日。应用版本保持 **0.4.24**；[新视觉参考与导航规则](MAP-VISUAL-EXPLORATION.md)已准备：01照片主导、02地图主导、03可选深色，默认白色。上一轮固定左栏地图首页提案由用户新的全幅地图要求替代；右侧记录／共享详情区仍是待实现提案。

扩展源码检查完成417窗口×23状态＝9,591项，未检出所列几何违规；[审计说明](PHONE-REVIEW-2026-11-29.md)区分源码几何、设计修订和原生待验项，不声称全部手机认证。当前应用更新命令仍看[0.4.24](MAP-0.4.24.md)。

R135已选01用于顾问及两种详情；R136全幅地图与共享辅助区；R137设备证据与审计；R138矮窗口筛选收起。旧ID与历史保留。

---

# 当前：0.4.24 地图目的页与手机／折叠适配

2026年11月29日。沿用 `feat/map-b-round-1`，更新[团队PR #34](https://github.com/bird-assistant/bird-assistant/pull/34)。上一轮地图主体方向已获用户确认；本轮新增预览定位与上拖反馈、观察详情／鸟种资料／出行顾问的白绿视觉、手机与折叠窗口适配，版本统一0.4.24。

[新截图、设备／合成窗口标签与待验项](MAP-0.4.24.md) · [英文更新命令](en/MAP-0.4.24.md)。509测试、28 WXML／31 WXSS、874源码布局案例通过；不替代所有真机姿态／微信容器验收。先评审新地图目的页，再进入手帐。以下保留历史，不再指示使用0.4.22标签。

| 编号 | 状态 | 本轮内容 |
| --- | --- | --- |
| R124 | 地图主体已接受，整体视觉仍开放 | 保留悬浮搜索；目的页待反馈，手帐后续 |
| R131 | 源码检查完成，硬件待验 | 手机／封面／展开／分屏及安全区；折叠切换状态保留 |
| R132 | 首轮视觉待反馈 | 观察详情、鸟种资料与顾问；其他地图目的页后续 |
| R133 | 已实现并测试 | 预览独立定位、保留倍率、上拖展开与旧回调保护 |
| R134 | 已实现并测试 | 包、启动与诊断统一0.4.24 |

---

# 当前：地图 B 专项第一轮，待视觉反馈

2026年11月29日。使用 `feat/map-b-round-1`，基于团队主分支 `ed907d9`，运行时仍标0.4.22。只推进地图及其筛选／观察列表，不将先前整体0.4.23候选混入；旧体验版和[整体候选PR #33](https://github.com/bird-assistant/bird-assistant/pull/33)保留。R124继续开放，R125–R130保留在该独立候选的评审队列。

[本轮前后截图、边界及原生验收](MAP-B-ROUND-1.md) · [英文更新命令](en/MAP-B-ROUND-1.md)。502测试、28 WXML／30 WXSS、456源码布局案例通过；不替代视觉／原生验收。下一步先收敛地图，再评审地图其他目的页，之后转手帐。以下为历史记录，不指示切换旧分支。

---

# 当前候选0.4.22：手机布局与前后片段

独立 `feat/capture-and-layout-0.4.22` 包含0.4.21全部工作。修复编辑器漏算名称栏及底部滚动、地图旋转俯视、社区主资料与外部鸟讯对齐；增加真实左右文字排版及快速60秒／等候前后5秒的有界稀疏片段。清理保护扩展至手帐撤销与帖子恢复附件。

492项客户端测试通过，25 WXML／27 WXSS编译，38窗口×12状态=456项源码投影通过；真机相机性能、地图鉴权／passive、两设备账号与自定义头像服务契约仍待验。豆包仅完成接入设计，CloudBase仍未启用，业务服务器未改。

[本轮说明与验收](CAPTURE-AND-LAYOUT-0.4.22.md) · [私人英文当前计划](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md)。保留0.4.20冻结上传基线及团队PR #30，新增R117–R123，原48项及R01–R116不删除。以下旧候选章节为历史。

---

# 当前：0.4.20上传基线与独立0.4.21评审候选

本轮修复地图涟漪整数线宽、启动同步读取、随手记过大列表载荷；新增窗口感知的笔记双栏、滚动／草稿／返回规则，修正页头旋转与零状态栏／无胶囊场景。独立CloudBase收藏副本源码已补齐，SDK审计0告警；并不依赖队友业务服务器，但尚待真实环境ID／类型、绑定与合法部署权限。

[工程评审与控制台分类](ENGINEERING-REVIEW-0.4.21.md) · [窗口／返回设计](WORKSPACE-NAVIGATION-0.4.21.md) · [CloudBase开通与边界](CLOUDBASE-VAULT-0.4.21.md)。475项客户端测试、25 WXML／27 WXSS编译，另4项离线SDK检查；38窗口×18状态=684投影，另152窗格专项。原生Compile、键盘／折叠、地图鉴权／passive错误及云端双账号权限仍待验。

用户计划上传的0.4.20已冻结为release/experience-0.4.20，未代确认上传；原fix候选运行时保持0.4.20。本轮是新feat/engineering-review-0.4.21分支，未改团队PR#30／业务服务器、未部署／付费。保留原48项与R01–R108，新增R109–R116；私人英文计划持续在GitHub docs/NEXT-STEPS.md。

---

# 当前候选0.4.20：日期与缓存资料保护

新建手帐、首页与筛选统一横排日期按钮；实心绿色地图收藏改白边。收藏地点／手帐迁移到校验的本机用户文件保护副本，应用内清理仅清衍生缓存；新增「我的 → 本机备份与恢复」，包含当前和撤销历史中的原照片，恢复时合并、冲突留副本。

**微信清除全部小程序数据仍可能删除本机文件，必须先另存完整备份到微信之外。** 不能恢复之前没有备份且已经被全部清除的资料。[操作、边界与复测](CACHE-SAFETY-0.4.20.md)。458项通过，24 WXML／26 WXSS编译；30屏幕 × 8状态 = 240布局投影通过。原生Compile、文件选择／分享与真机恢复待验。

用户选择继续暂停服务器／CloudBase工作；原48项及R01–R104保留，新增R105–R108。0.4.18冻结体验版与团队PR #30不混入本轮。下面旧版本为历史；[私人英文当前计划](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md)持续更新。

---

# 当前候选0.4.19：鸟友社区与本机随手记

0.4.18保持已上传体验版冻结，团队PR #30已进入审查，仍需仓库规定的队友批准。新代码在独立0.4.19分支，不混入冻结体验版。

[本轮可检查内容与原生复测](COMMUNITY-WORKBENCH-0.4.19.md) · [社交／媒体决策](SOCIAL-CLIENT-0.4.19.md) · [不联网的交互设计预览](design/social-controls-0419.html)。本机随手记、私信／回复草稿、好友／群抽屉、公开帖转发、资料库／外部鸟讯、公开图鉴缓存与成长展示已补齐客户端。手帐雾保留已认可时机，加入标题下方祥云／鸟影；长按去常驻绿边。

**客户端446通过、0失败／跳过；23 WXML／25 WXSS编译。** 原生触摸、权限、帧率及双账号服务联调待验收。本轮按最后指示暂停服务器相关开发：未改后端、凭据、部署或启用CloudBase；识别／融合与深度手帐扩展仍待后续。原48项与R01–R90保留，新增R91–R104。下面较早的“当前候选／服务端下一步”均为历史；[私人英文Windows更新计划](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md)是当前工作入口。

---

## 0.4.19新增跟踪项

| ID | 工作 | 状态 |
| --- | --- | --- |
| R91 | 冻结已上传0.4.18并交接团队 | 已冻结；PR30待队友批准 |
| R92 | 手帐标题下方祥云与鸟影 | 客户端已做；原生动效待验收 |
| R93 | 长按仅保留向外光圈，去常驻绿边 | 客户端已做；原生动效待验收 |
| R94 | 本机随手记与可还原回收站 | 客户端已测；设备验收待做 |
| R95 | 按账号隔离私信草稿与会话设置 | 客户端已测；服务联调待做 |
| R96 | 鸟友号入口与群成员抽屉 | 已接既有合同；双账号待验收 |
| R97 | 公开帖转发前确认好友／群 | 客户端已测；服务联调待做 |
| R98 | 楼中楼折叠与回复草稿／慢响应保护 | 客户端已测；楼中楼服务待验收 |
| R99 | 图鉴分层、服务端名录翻页与本机书签 | 客户端已测；原生／服务待验收 |
| R100 | 外部鸟讯图卡／日期与本页筛选 | 客户端已测；原生／服务待验收 |
| R101 | 有界公开参考图缓存 | 客户端已测；设备文件系统待验收 |
| R102 | 真实成长数据分层展示 | 已接既有合同；服务待验收 |
| R103 | 群权限／图片回复／媒体生命周期设计 | 离线原型及设计；接口未做 |
| R104 | 服务器恢复与CloudBase启用 | 本轮明确暂缓；保留此前未启用准备 |

---

# 0.4.18体验版已交接，运行时冻结

用户报告已上传当前体验版。[团队交接与确认反馈](EXPERIENCE-0.4.18-HANDOFF.md)。后续开发走独立分支；以下是上传前记录，旧的“未上传”表述由本状态取代。

---

# 当前候选0.4.18：弹层与视觉快修

[本轮变更与快速原生检查](POPUP-POLISH-0.4.18.md)：实心绿金书签、绿色渐白涟漪、接触日期前完全覆盖的动态雾、更窄牌组；全部15个自定义弹层灰条／标题可下拖关闭，X／空白保留，背景和正文滚动独立。

客户端421通过、22 WXML／24 WXSS编译；30屏幕900源码布局案例通过。仍须原工程完整Compile及短面板／长面板滚动复测后上传。保留助手终端、AppID／私有配置和本机数据。下一轮再推进云开发／我的／更多六模块，识别／手帐扩展等队友返回。原48项与R01–R86保留，新R87–R90；下面是历史。[英文更新命令](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md)。

---

# 当前候选0.4.17：交互稳定性与云开发准备

2026-11-28，北京时间。[修订／证据／原生复测](INTERACTION-0.4.17.md) · [CloudBase准备](CLOUDBASE-0.4.17.md) · [鸟友／私信／群聊设计](SOCIAL-0.4.17.md)。

定位改9秒地图坐标涟漪，保留倍率及所选行相对位置；私人数字圈和收藏书签；日历可取消端点／单日循环；出行短时间面板和咨询历史；手帐固定视口、边缘淡出、外扩光圈及真正入云后雾化，**删除45秒超时**，分享成功／取消返回仍留面板；论坛跨Tab／详情互动同步和旧响应补全；上下草稿牌组及鸟友申请分栏。

**客户端416通过；22 WXML／24 WXSS编译；后端510通过／53跳过、86.76%覆盖率；30屏幕×30状态900源码投影。** 原生Compile、真机触摸／权限／FPS和长闲置仍需复测。用户已确认的微信／论坛分享及删除后右侧入中保留。CloudBase源码和部署说明已备好但未启用；04:47:05写作404／404、音频404，撤票405需部署业务，不伪报恢复。

[英文Windows命令与当前计划](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md)。保留助手终端、AppID／私有配置、`.venv`、`image/`和本机数据。原48项与R01–R74完整保留，新R75–R86见交接；以下旧版本为历史，旧45秒方案已被取代。

---

# 当前候选0.4.16：交互续修与投票闭环

2026-11-28，北京时间。[改动、部署合同与原生复测](INTERACTION-0.4.16.md)。原48项及R01–R64完整保留，新增R65–R74；下面0.4.15及更早内容为历史。

地图／手帐自定义选择与范围日历、涟漪定位、出行层级、加粗绿色→白色光边、闭盖／开盖垃圾桶、上划入云／下划入桶及淡入恢复、三比例分享、论坛同页Tab滑块与固定互动图标、独立鉴定投改撤票。我的链接也进入同页Tab。地图新增收藏地点入口，只是本机书签，不是打卡；缓存清理保留原件。

**客户端391通过；22 WXML／24 WXSS编译通过；后端509通过／53跳过，覆盖率86.78%；30屏幕×22状态共660源码布局案例无横向溢出／面板越界／武装卡片被遮挡。** 浏览器投影、模拟时间闲置测试和旧版内置编译器不能证明真机触摸／FPS及当前DevTools完整Compile。上传前仍需Pura70Pro+和朋友手机。

R71修复漏回调、过密轮询及遗失手势状态，但R34真实闲置卡死全因未结案。R73须部署DELETE撤票及我的／收藏完整合同；旧后端404／405保留原票并明确说明。02:31:36北京时间写作仍404／404，维护者需更新活动HTTPS业务／代理；Windows助手保留，仅用于DevTools。未改密码、部署、合并团队PR或上传体验版。

[英文Windows更新命令](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md)：保留候选分支、AppID及本机数据，npm ci／setup／verify后完整Compile。R65–R74及具体复测见本轮交接。

---

# 当前候选0.4.15：交互与「我的」修订

R64：修复识别页变焦绑定编译错误；新增严格WXML验证及微信WCC／WCSC门禁，20份WXML／22份WXSS编译通过。此前360项绿色测试未能发现此回归。先npm ci再verify，仍需原生DevTools完整Compile。

2026-11-28，北京时间。[变更、证据与原生复测](INTERACTION-0.4.15.md)。基于团队main a6a3f88，保留已合并PR27及队友的投票、鸟种选单、原图网关、懂鸟兜底、帧恢复和底栏动画。客户端368／368通过；仍需原生Compile与两台手机验收，本轮未代上传。

R57定位图标／加载槽；R58按钮图标、发现关闭及自适应滚动；R59原卡长按至少1秒、阻尼上下划／横向取消及仅3卡挂载；R60自定义整页分享；R61分组我的、真实本机收藏地点和保护原件的预览缓存清理；R62既有私信群聊与投票通知呈现、迟到回执保留新草稿；R63团队整合、线上写作检查及动效。原48项与R01–R56保留。

最新只读健康检查：视觉200 ready、地点排序支持当前契约；写作404／404与音频404仍未就绪，手机写作需维护者更新活动部署／代理，不能用重启Windows本地助手解决。R34鉴权／null异常继续定位。现有AppID、草稿、手帐、历史及原图保留；先原工程Compile／真机复测，再上传下一体验版。

---

2026-11-27 · **当前候选0.4.14**：[真机修订、证据和复测](PHONE-REVIEW-0.4.14.md)。PR26已合并，已上传0.4.13保留供复现；本轮地图／导入／弹层／牌组及有限拍摄分享工作等待原生验收，公网写作404、视觉502及旧全局排序仍待部署。以下原48项与R系列保留。

---

2026-11-27 · **当前0.4.13交接**：[说明、验证与快速复测](EXPERIENCE-0.4.13.md)。已保留0.4.12验收：日期、跨次撤销／重做、新分支、删除、标签。R40–R45继续记录可选要求、自适应面板、整页缩略图、分享／删除手势、AI意图规划与帖子转发；原48项及R01–R39不变。上传前须现有工程原生Compile，助手终端保持运行。

---

2026-11-27 · **当前候选0.4.12**：[草稿日期、编辑记录与主动生成](EDITING-CACHE-0.4.12.md)。旧草稿恢复／名称保留已获用户确认；跨次撤销重做、删除和图注修复等待新原生复测。下面为历史记录，原48项及R系列完整保留。

---

2026-11-27 · **当前候选0.4.11**：[写作目标、手帐牌组与多草稿恢复](WRITING-AND-DRAFTS-0.4.11.md)。按用户本轮反馈实现，客户端281通过；原生、真实输出质量、E1/V1与PNG继续待验。下面旧状态为历史，完整原48ID和R系列保留。

---

# 当前：0.4.10统一复核与紧急服务联调

用户确认0.4.9专项复测目前通过，含音频边框。新增导入仅收集、进入统一素材复核、按所选未分析文件提交；已有相机/保留帧结果与笔记保留。写作404与视觉502仍复现。先独立开通本人的百炼北京API，使用本机无GPU写作测试；生产恢复与队友核对活动进程/路由/隧道。

[当前英文命令与完整计划](en/NEXT-STEPS.md) · [0.4.10实现及边界](REVIEW-AND-WRITING-0.4.10.md) · [独立Qwen操作](en/WRITING-LOCAL-0.4.10.md)。预期客户端0.4.10/264通过，本地后端520/51及87.49%；本机测试不等于真实Qwen或公网恢复。以下旧计划保留为历史，涉及0.4.9尚待复测的文字已由用户本轮通过反馈取代。

---

# 当前推进计划：升级、分批验收与部署

最新：用户已测试0.4.8，确认两行说明高度/内边距通过；本轮导入类型校验、素材边框/文字、翻面返回和固定弹层页头见[0.4.9复测](IMPORT-AND-SHEETS-0.4.9.md)。仍更新原候选分支，预期package0.4.9、客户端257通过。先做该页五项复测，再继续下文完整队列。

2026-11-26（北京时间）。[English / 更新命令](en/NEXT-STEPS.md) · [48项完整队列](BACKLOG.md)

用户已明确同意按需要切换最新版；此前“暂不更新0.4.6”不再是限制。用户已在两台手机体验版运行0.4.7；0.4.9修复待升级、verify及DevTools编译后复测；安装不等于功能验收通过。候选分支是`fix/recognition-acceptance-0.4.7`。本次先切该分支，核心原生流程通过后再考虑提升为正常main；团队PR与生产部署另行处理。

## 1. 现在更新

在现有Windows工程`C:\Workspace\bird-assistant\bird-assistant-miniprogram`检查本机改动，fetch候选、switch、ff-only更新，随后`npm ci`、`npm run setup`、`npm run verify`。完整带失败停止保护的PowerShell命令见英文页。setup会保留已有AppID；真实微信/设备测试继续使用项目真实AppID及开发者权限。

预期package版本0.4.9、客户端257项通过。然后在现有微信开发者工具点击“编译”，无需重新导入工程或下载验收包。已有图片、手帐与草稿是测试恢复的数据，不先清空微信缓存/存储。若工作树有改动，保留并检查，不reset/覆盖。普通使用走公共HTTPS；以前依赖个人GPU SSH别名的WSL联调命令不属于本轮启动步骤。

## 2. 验收顺序

每次只做一批，记录预期/实测/截图/控制台；出现阻断就定位修复，再重测该部分。已确认的社区注册不反复重做。用户有额外反馈时追加到队列。

| 批次 | 检查内容 | 完成证据/依赖 |
| --- | --- | --- |
| A：识别界面与素材，现在先做 | 画面/声音两行说明同高；紧凑上传入口；正常流程无重复单照片入口；完整素材卡/原文件名；仅照片/仅声音/组合多选；复核自然比例/透明底/间距/本机EXIF。 | 不需要模型。先导入04、05与06；不点击开始识别。截图显示布局及选择状态。 |
| B：发帖与草稿 | 1:1牌组、点开完整原图、逐图参数上下间距；两照片和一份已保存手帐；保存、离开、重启、重开。再验9张视觉附件中最多3手帐、重复保存、缺图与低空间恢复。 | 本机编辑/草稿可先测；多图服务器预览/上传/审核需新gallery能力。额度不足须保留文字/参数并明确缺图，不清别的模块。 |
| C：地图、论坛与个人页 | 抽屉折叠/展开标题顶距；搜索单结果与超过3行滚动；聚合首点/缩放；深层图鉴的出现地点/相关讨论/对比；照片翻面；赞/收藏互不影响；头像裁剪/取消/保存/重启及咨询历史。 | 本机/只读功能先测，互动与日期/距离全局排序按实际业务部署验。注册成功不等于身份失效/退出/账号隔离都通过。 |
| D：手帐与真实Qwen，可独立推进 | 本机选材、裁剪/比例、撤销、自动保存/重开、PNG导出；再以自己选择的1–4照片生成手帐，预览/编辑/应用/撤销；论坛AI写作同样检查事实边界。 | 本机编辑不依赖模型；真实Qwen依赖业务身份/模型配置，**不必等YOLO恢复**。不得编造未提供的鸟名、日期、地点或天气。 |
| E：真实识别、声音、推荐与语音 | 清晰04、双图、无鸟05、取消/离页→实时/多目标/后台；真实鸟鸣及控制；命名地点、日期/距离、天气/季节/生境/社区引用与咨询历史；中英ASR编辑后只确认追加一次。 | 各自服务就绪后测试，分别记录失败；使用真机实际GPS，校内/校外Wi-Fi和移动数据复验。 |
| F：适配与打磨 | 手机/Windows微信/平板等实际可用设备，安全区、键盘、旋转/分屏/尺寸变化；统一交互动效。 | 先确保核心流程可靠；动画不遮住错误或引入点击串联。 |

## 3. A批具体操作与回传

1. 两行说明高度/内边距已由用户确认通过。当前先按[0.4.9五项复测](IMPORT-AND-SHEETS-0.4.9.md)检查导入拒绝、音频边框、翻面返回、固定页头与地图条，再继续原有素材回归。
2. 导入旧验收包`media/04-Tree-Sparrow-EXIF.jpg`、`05-no-bird-control.png`和`06-校园西侧清晨录音-长文件名显示与回听控制样本.wav`。检查缩略图、名称、状态与移除动作没有被底部裁切；两个照片默认都选中。依次切换仅照片/仅声音/组合，确认边框对应实际选项，取消某一张只改变这一张。
3. 进入04素材复核：自然比例、无实色底、字段与按钮留白；照片参数应包含Nikon D5100、ISO800、600mm、f/6.3、1/50s，与作者填写分开。没有的字段保持未知，不借当前GPS/时间补历史照片。

先回传0.4.9未通过项；原有补充可提供导入牌组/模式及04复核。能用文字说明的变化无需每个按钮各一截图。A批通过或修复后再进入B批。

06/07音频是静音控制，不是真实鸟鸣；适合回听/文件名/未知结果和误报检查，不能证明鸟鸣识别准确率。本地BirdNET报告的有授权真实鸟声未重新打包到这个验收包。

## 4. 维护者部署与独立验收门槛

08:49:05北京时间再次只读检查：视觉readyz502、音频readyz404。网页后台账号不等于SSH/GPU访问权；维护者需检查活动Caddy、实际进程/隧道和模型。此会话继续负责客户端、Qwen业务与配套源码/验证准备，不把所有AI工作都转给队友。

| 服务 | 开始真实验收的门槛 |
| --- | --- |
| 视觉 | `/api/v1/vision/readyz`返回200、真实模型就绪；随后实际照片和实时请求有有效结果，公共入口不依赖用户个人WSL常开。 |
| 业务/多图/出行 | 部署当前业务与完整审核资源；gallery能力/9与3额度可用；新排序、出行证据schema5及共享身份按候选合同工作。 |
| Qwen写作/照片手帐 | 现有业务会话、国内模型/密钥/额度配置有效；真实建议经过预览再应用。与视觉GPU是否就绪分别判断。 |
| 鸟鸣 | 音频进程/真实BirdNET与目录、共享移动签名、Caddy路由和合法域名；`/api/v1/audio/readyz`200且模型ready，再从真机上传实际文件。 |
| 人声转写 | 维护者确认国内ASR模型权限，启用默认关闭的开关；真实WAV/中英/同音词/取消/人工确认验收。 |

## 5. 本轮后续开发优先级

先修A/B批实际暴露的缺陷，再完成真实核心闭环与账号/个人页故障恢复。论坛音频/短视频是后续完整功能：时长/格式、存储、转码、播放、审核、撤回、导出和失败恢复必须一起考虑；10秒视频/60秒音频仍是建议产品限额，不是平台最大值。外部社区检索、跨设备咨询同步再后排；区域点亮仍可选。云端先部署现有FastAPI职责和共享身份，按实际缺口再决定是否需要额外云函数。
