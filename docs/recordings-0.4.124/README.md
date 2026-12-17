# 羽迹 · 从 0.4.123 到 0.4.124
> [后续华为 0.4.124 复测及 0.4.125 修订](../recordings-0.4.125/README.md) · 本页保留首次 12 段对照。

**12 段华为实机走查 · 113 项追踪记录 · 2026 年 12 月 17 日**  
[团队草稿 PR #69](https://github.com/bird-assistant/bird-assistant/pull/69) · [仅看两版差异](https://github.com/NoctisBaguette/bird-assistant/compare/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0...aaf3ea93f176fe031b0dac2afe02d94eb15ef789) · [24 款手帐装饰实图](artwork.md) · [测试、未决项和复测路线](verification.md) · [历次交付记录](../client-review-0.4.124.md)

0.4.123 的实机走查发现，已有内容在切换页面后可能丢失选择或显示错误，部分操作在键盘弹出、快速反向切换或网络失败时难以完成。0.4.124 分别调整了原件与识别证据的保存、跨页面状态、手帐排版与分享，以及客户端与服务端的消息分页。视觉修订覆盖整套装饰和多个页面的横向指示条。

**当前交付到草稿分支。** 已有源码和自动测试，尚未用这版完成华为复测。合并、服务端部署、微信体验版上传和其他机型验收分别记录。

## 助教快速复核

| 想确认的问题 | 从这里看 | 可以直接比对的依据 |
|---|---|---|
| 旧照片还能否打开，是否真的丢了 | [R1225](04.md#r1225) · [R1243](04.md#r1243) · [R1244](05.md#r1244) | 三处空白与次日截图、只读诊断、相册回执及手帐选图。文件状态仍待确认 |
| 识别建议改变后，谁作出的判断是否仍然清楚 | [R1208](03.md#r1208) · [R1226](04.md#r1226) · [R1228](04.md#r1228) | 中断写入重试、双鸟目标隔离与快门证据来源 |
| 找鸟 AI 不可用时还能否作选择 | [第 02 段三鸟示例](02.md) · [R1198](02.md#r1198) | 公开记录按鸟和日期比较，优先目标改变排序，覆盖不足会给出说明 |
| 画面究竟变了什么 | [整套装饰](artwork.md) · [R1250](05.md#r1250) · [R1264](07.md#r1264) | 21 款重绘和 3 款新增、十种纸面、双图裁剪及手写层预览 |
| 哪个问题需要客户端和后端一起改 | [R1281](10.md#r1281) · [验证方法](verification.md) | 同时间戳私信与群聊，60、61、121 条的 6 个边界用例 |
| 为什么只看静止截图不够 | [R1279](10.md#r1279) · [R1280](10.md#r1280) · [R1290](11.md#r1290) | 反向切换时端点变平、短暂停在全宽、浮窗重开首帧 |

## 12 段逐项记录

每段按原编号列出时间、旧版表现、候选版处理、复测动作和对应的代码或测试。表中三列互斥，表示工程进展。**113 项包含故障、设计反馈、隔离复现和待核实问题，不能解读为 113 个已修复缺陷。**

- **已调整**　对应源码已变化，仍需按具体条件验收。
- **部分**　已有处理，但关键路径、视觉结果或真实环境仍有未决问题。
- **待核**　主要缺少设备或线上证据，暂不下修复结论。

| 录屏段与入口 | 编号 | 旧版现象与本轮重点 | 已调整 | 部分 | 待核 |
|---|---|---|---:|---:|---:|
| [01　首页地图与鸟讯](01.md) | R1184–1193 | 定位后键盘连退、倍率变远，准星和鸟讯定位分开处理，预览与聚合并行 | 7 | 1 | 2 |
| [02　找鸟、记录分布与出行顾问](02.md) | R1194–1206 | 查找报错时仍可逐鸟对照，拖图不改检索中心，出行咨询独立保存 | 10 | 3 | 0 |
| [03　相机、实时识别与素材复核](03.md) | R1207–1224 | 等候取样会丢、候选空白，分离原件与副本，处理过期、重试及重复停止 | 13 | 4 | 1 |
| [04　双目标、原图追查与个人页](04.md) | R1225–1243 | 同图两只鸟可能串用判断，逐目标保留来源、记录相册结果并增加只读诊断 | 11 | 8 | 0 |
| [05　手帐选图、排序和首版排版](05.md) | R1244–1251 | 分批重号、来源网格乱序、横版裁掉主体，先读尺寸，再按选择顺序布局 | 6 | 2 | 0 |
| [06　手帐编辑、装饰、画笔与保存](06.md) | R1252–1261 | 从一张模糊蕨叶扩展到整套重绘，裁剪、文字、局部擦除和上次编辑页分别复核 | 7 | 1 | 2 |
| [07　书架、长按分享与阅读](07.md) | R1262–1267 | 封面小图文字重叠、无法选内页，预览与导出共用绘制，图片分享显式选页 | 5 | 1 | 0 |
| [08　鸟种资料库、鸣声与对比](08.md) | R1268–1273 | 重复地名、排序失败、参考图等待，保留各区域身份，先取回列表再切排序 | 5 | 1 | 0 |
| [09　讨论、回复与本机草稿](09.md) | R1274–1277 | 键盘遮按钮、空态闪现和审核计数歧义，拆分输入、请求与审核状态 | 4 | 0 | 0 |
| [10　消息、私信、群聊与横向动效](10.md) | R1278–1288 | 指示条被削平、附件盖住输入、话筒失效，补充私信与群聊同时间翻页 | 10 | 1 | 0 |
| [11　随手记、吸附与写入失败](11.md) | R1289–1292 | 浮窗高度不足、重开闪字，按真实边界排布，写入失败时保留编辑现场 | 4 | 0 | 0 |
| [12　主题、文件占用、照片恢复与备份](12.md) | R1293–1296 | 偏好切换重复刷新、文件明细闪空、恢复入口不清和勾选位移 | 4 | 0 | 0 |
| **合计** | **R1184–R1296** | **113 项，跨段问题只计一次** | **86** | **22** | **5** |

**时间怎么读**　12 月 15 日为第 01–04 段，12 月 16 日为第 05–12 段。12 段指测试任务。第 03 段有三段本地时间，第 05、06 段在 A、B 两个片段中分别从零计时。第 07–09 段共用一条 12:06.55 时间线，第 10–12 段共用另一条 13:53 时间线。口述感受、画面现象、故障注入与产品建议分别标明。使用浏览器页内搜索可直接查找 R 编号。

**证据范围**　机型为华为 Pura 70 Pro+，版本来自测试会话记录。录屏没有逐帧标明构建号或服务端版本。这里只保留脱敏现象、时间定位和可重复的测试数据，不附私人录屏、照片、聊天、账号、草稿正文或坐标。下方对比基于团队代码提交。

## 只比较这次修订

| 范围 | 依据 |
|---|---|
| 0.4.123 基线 | [23f81b5](https://github.com/NoctisBaguette/bird-assistant/commit/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0) · [版本文件](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/miniprogram/package.json) |
| 0.4.124 候选 | [aaf3ea9](https://github.com/NoctisBaguette/bird-assistant/commit/aaf3ea93f176fe031b0dac2afe02d94eb15ef789) · [版本文件](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/package.json) |
| 增量 | [11 次连续提交](https://github.com/NoctisBaguette/bird-assistant/compare/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0...aaf3ea93f176fe031b0dac2afe02d94eb15ef789)，涉及 288 条文件路径。小程序目录 255、后端 32、文档 1，含素材、测试和文件迁移 |
| 团队评审 | [PR #69](https://github.com/bird-assistant/bird-assistant/pull/69) 还包含较早版本。这里以两个具体源码提交界定修订范围，本次补充的走查文档不计入上述增量 |

| 提交，按时间先后 | 变更摘要 | 相关段落 |
|---|---|---|
| [c3576e8](https://github.com/NoctisBaguette/bird-assistant/commit/c3576e836a49262909ebf0c682a0c35830be1c03) | 保留守候取样与拍摄证据，分离多目标判断，增加原图读取诊断 | [03](03.md)、[04](04.md) |
| [fd96831](https://github.com/NoctisBaguette/bird-assistant/commit/fd968310ae0b4174a70c4495e75babf61d51f7e0) | 修复横向切换越界、私信话筒与随手记写入失败，补充回归说明 | [03](03.md)、[04](04.md)、[08](08.md)、[09](09.md)、[10](10.md)、[11](11.md)、[12](12.md) |
| [c9f83c0](https://github.com/NoctisBaguette/bird-assistant/commit/c9f83c07387142326b760484877109ec1b33d7f1) | 地图定位与搜索、手帐双图排版和局部擦除、图鉴排序及回归用例 | [01](01.md)、[05](05.md)、[06](06.md)、[07](07.md)、[08](08.md) |
| [e08f6e2](https://github.com/NoctisBaguette/bird-assistant/commit/e08f6e2be08494994ac4872f5ef894c842da9b13) | 逐鸟比较公开区域并修复群聊与私信同秒翻页 | [02](02.md)、[10](10.md) |
| [1914853](https://github.com/NoctisBaguette/bird-assistant/commit/1914853cb61c8937f3dc61ad43436b4fb7370d9b) | 保留出行咨询、按页分享手帐并修复输入布局 | [02](02.md)、[06](06.md)、[07](07.md)、[08](08.md)、[09](09.md)、[10](10.md) |
| [db47c2a](https://github.com/NoctisBaguette/bird-assistant/commit/db47c2a7d838eeba913496c56b34cd735c1832d3) | 修正素材顺序、候选对比与手帐裁剪（0.4.124续接） | [03](03.md)、[04](04.md)、[05](05.md)、[06](06.md)、[07](07.md)、[08](08.md)、[11](11.md) |
| [1aedee7](https://github.com/NoctisBaguette/bird-assistant/commit/1aedee7d8aba4a1177a256cbbb307aff981a8765) | 修正地图预览、找鸟图层时钟与笔记置顶状态 | [01](01.md)、[02](02.md)、[11](11.md) |
| [5711722](https://github.com/NoctisBaguette/bird-assistant/commit/571172269231566e0f1ff90feaf52bd2f8ae5082) | 手帐全套插画重绘，统一客户端与网页阅读器并修复比例、边缘缩放和连续输入 | [06](06.md)、[07](07.md) |
| [8ee8b90](https://github.com/NoctisBaguette/bird-assistant/commit/8ee8b909038ad051bf1709e168e24d3f2a8e32cc) | 修复找鸟重试、求鉴定、输入区与随手记，稳定群聊设置并补充出行顾问分段耗时 | [02](02.md)、[03](03.md)、[04](04.md)、[08](08.md)、[09](09.md)、[10](10.md)、[11](11.md)、[12](12.md) |
| [10b6da8](https://github.com/NoctisBaguette/bird-assistant/commit/10b6da802e0cdc61fdbc108bdaf4e6ecf8e78214) | 固定找鸟添加入口并核对五个长鸟名在窄屏上的首末位置 | [02](02.md) |
| [aaf3ea9](https://github.com/NoctisBaguette/bird-assistant/commit/aaf3ea93f176fe031b0dac2afe02d94eb15ef789) | 合并记录分布同格标记，保留区域明细并显示候选色块等待状态 | [02](02.md) |

## 对照同一份源码

下表取两版都存在且内容确有变化的文件。新增的只读诊断、对照排序、局部擦除和按页分享等模块从各条记录进入。

| 功能 | 走查基线 | 修订候选 | 文件 |
|---|---|---|---|
| 首页地图 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/miniprogram/miniprogram/components/field-map/index.ts) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/miniprogram/components/field-map/index.ts) | `field-map/index.ts` |
| 找鸟页面 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/miniprogram/miniprogram/field/components/bird-finder/index.wxml) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/miniprogram/field/components/bird-finder/index.wxml) | `bird-finder/index.wxml` |
| 出行咨询 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/miniprogram/miniprogram/travel/trip/index.ts) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/miniprogram/travel/trip/index.ts) | `trip/index.ts` |
| 相机与复核 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/miniprogram/miniprogram/pages/identify/index.ts) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/miniprogram/pages/identify/index.ts) | `identify/index.ts` |
| 逐目标显示 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/miniprogram/miniprogram/pages/identify/index.wxml) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/miniprogram/pages/identify/index.wxml) | `identify/index.wxml` |
| 我的 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/miniprogram/miniprogram/pages/profile/index.ts) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/miniprogram/pages/profile/index.ts) | `profile/index.ts` |
| 双图排版 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/miniprogram/miniprogram/services/journal-model.ts) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/miniprogram/services/journal-model.ts) | `services/journal-model.ts` |
| 装饰清单 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/miniprogram/miniprogram/services/journal-appearance.ts) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/miniprogram/services/journal-appearance.ts) | `services/journal-appearance.ts` |
| 手帐编辑 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/miniprogram/miniprogram/journal/editor/index.ts) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/miniprogram/journal/editor/index.ts) | `editor/index.ts` |
| 书架分享 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/miniprogram/miniprogram/pages/journal/shelf.ts) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/miniprogram/pages/journal/shelf.ts) | `journal/shelf.ts` |
| 资料库 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/miniprogram/miniprogram/field/hub/index.wxml) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/miniprogram/field/hub/index.wxml) | `hub/index.wxml` |
| 发帖与回复 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/miniprogram/miniprogram/pages/community/index.ts) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/miniprogram/pages/community/index.ts) | `community/index.ts` |
| 横向动效 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/miniprogram/miniprogram/services/elastic-tabs.ts) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/miniprogram/services/elastic-tabs.ts) | `services/elastic-tabs.ts` |
| 消息 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/miniprogram/miniprogram/field/social/index.ts) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/miniprogram/field/social/index.ts) | `social/index.ts` |
| 随手记 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/miniprogram/miniprogram/services/floating-note.ts) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/miniprogram/services/floating-note.ts) | `services/floating-note.ts` |
| 照片恢复说明 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/miniprogram/miniprogram/pages/profile/index.wxml) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/miniprogram/pages/profile/index.wxml) | `profile/index.wxml` |
| 私信分页 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/backend/src/bird_business/community.py) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/backend/src/bird_business/community.py) | `bird_business/community.py` |
| 群聊分页 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/backend/src/bird_business/social_groups.py) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/backend/src/bird_business/social_groups.py) | `bird_business/social_groups.py` |
| 出行顾问服务 | [0.4.123](https://github.com/NoctisBaguette/bird-assistant/blob/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0/backend/src/bird_business/trip.py) | [0.4.124](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/backend/src/bird_business/trip.py) | `bird_business/trip.py` |

[复现命令、结果与未决项](verification.md) · [重绘图案与实排样张](artwork.md) · [从第 01 段开始](01.md)
