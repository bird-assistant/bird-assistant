# 羽迹 · 0.4.135 多窗口适配与手帐重试

[录屏复测、样张、测量与部署核对](docs/recordings-0.4.135/README.md)

保留 0.4.134 源码回退点。小程序本地通过 2,460 项测试，Chromium 检查 36 种窗口的 2,880 个画面，WebKit 另测 6 种窗口的 780 个画面。待开发者工具预览、真机复测与线上策略 7 核验。

---

# 羽迹 · 0.4.134 华为源码回退点

[两段录屏逐项复盘、画面与后端部署说明](docs/recordings-0.4.134/README.md)

小程序通过 2,453 项测试，后端写作通过 83 项受控测试。待微信预览、真机验收与策略 7 上线。

---

# 羽迹 · 0.4.133 手帐、讨论写作与本机文件

[四段华为录屏逐项复盘、36 张排版样例及服务端复测步骤](docs/recordings-0.4.133/README.md)

上轮首页底部间距已在华为录屏中确认。团队小程序包通过 2,447 项测试，写作相关后端通过 82 项测试。新版尚待微信预览、真机复测与写作服务部署。

---

# 羽迹 · 0.4.132 首页面板间距

[四态对照、静置写入与真机复测](docs/recordings-0.4.132/README.md)

0.4.131 已生成微信预览二维码。0.4.132 团队包通过 2,432 项测试，真机复测待完成。

---

# 羽迹 · 0.4.131 微信预览与存储修订

[截图分析、包体对照与复核步骤](docs/recordings-0.4.131/README.md)

团队包通过 2,428 项测试。微信实际预览、长时间静置与华为真机仍待复核。

---

# 羽迹 · 0.4.130 手帐排版候选版

[一至四图、长文与复测步骤](docs/recordings-0.4.130/README.md) · [上旧下新对照](docs/recordings-0.4.130/comparison-130.jpg) · [首轮 12 段录屏与 113 项问题](docs/recordings-0.4.124/README.md)

新增副标题和分图笔记，按照片数量与比例调整主次和标题位置。团队包通过 2,420 项测试。微信实际包体、真机显示和线上写作仍需验收。

---

# 羽迹 · 0.4.129 候选版评审

[三段录屏逐项复现与复测](docs/recordings-0.4.129/README.md) · [九种起始排版](docs/recordings-0.4.129/layouts.jpg) · [整页采用与画笔](docs/recordings-0.4.129/review.jpg) · [首轮华为 12 段、113 项记录](docs/recordings-0.4.124/README.md)

书架改用临时封面，文件空间不足时尝试在内存生成小图。同步修正画笔偏移、底部采用整页设计、图文布局、重复跳转和日历目录探测。团队小程序 2,406 项、业务端相关 88 项测试通过。真机存储、消息页切换、实际包体和写作策略 5 部署仍待复核。

# 羽迹 · 0.4.127 候选版评审

**[录屏时间对照、服务部署与开发者工具验证](docs/recordings-0.4.127/README.md)** · [亮色](docs/recordings-0.4.127/light.jpg) · [暗色](docs/recordings-0.4.127/dark.jpg) · [交互](docs/recordings-0.4.127/controls.jpg) · [团队草稿 #69](https://github.com/bird-assistant/bird-assistant/pull/69)

2026 年 12 月 17 日。新增找鸟到出行顾问的分钟级衔接、随手记本机视频、单段静音 GIF 与 MP4 导出，修正地图返回和重复保存问题。团队小程序 2,384 项通过，首轮服务端 1,016 项通过、63 项跳过。追加[页面编辑请求修正](backend/deploy/course/JOURNAL-WRITING.md)后 216 项定向检查通过。当前网关两轮只读检查均有 12 条路径返回 404。尚待授权部署、真实账号模型验证、微信包体与真机验收。

# 羽迹 · 0.4.126 候选版评审

**[华为三段真机复测、逐项修订和待验内容](docs/recordings-0.4.126/README.md)** · [亮色间距](docs/recordings-0.4.126/spacing-light.jpg) · [暗色间距](docs/recordings-0.4.126/spacing-dark.jpg) · [短横屏](docs/recordings-0.4.126/short.jpg) · [最初 12 段和 113 项对照](docs/recordings-0.4.124/README.md) · [团队草稿 #69](https://github.com/bird-assistant/bird-assistant/pull/69)

2026 年 12 月 17 日。针对 0.4.125 的 27 分钟录屏，复核地图、手帐、识别、备份、发帖与聊天。客户端 2,358 项测试通过，服务端本地 1,004 项通过、63 项跳过。两种主题共检查 1,960 个界面投影。新版真机、服务部署与正式发布需另行验收。请先将原件和备份文件保存到微信之外。

## 羽迹 · 0.4.125 候选版评审

**[华为复测与逐段修订](docs/recordings-0.4.125/README.md)** · [亮色](docs/recordings-0.4.125/source-light.jpg) · [暗色](docs/recordings-0.4.125/source-dark.jpg) · [测试与未决项](docs/recordings-0.4.125/verification.md) · [团队草稿 #69](https://github.com/bird-assistant/bird-assistant/pull/69)

2026 年 12 月 17 日。在 0.4.124 的六个复测文件中重新检查手帐、识别、地图、出行、随手记、讨论和消息。复测记录已关联前一轮 12 段的 113 个编号。客户端通过 2,330 项自动测试，服务端本地通过 1,004 项、跳过 63 项。尚待 0.4.125 真机复测、服务部署与团队评审。

## 上一轮 0.4.124 的交付记录

**[0.4.123 → 0.4.124 · 华为实机走查与修订对照](docs/recordings-0.4.124/README.md)**　｜　[全部装饰实图](docs/recordings-0.4.124/artwork.md) · [验证方法与待办](docs/recordings-0.4.124/verification.md) · [团队草稿 #69](https://github.com/bird-assistant/bird-assistant/pull/69)

2026 年 12 月 17 日。按原时间线整理 12 段、113 项反馈。86 项已调整源码，22 项部分调整，5 项待实机或线上核验。团队候选 [aaf3ea9](https://github.com/NoctisBaguette/bird-assistant/commit/aaf3ea93f176fe031b0dac2afe02d94eb15ef789) 客户端 2,312 项通过，后端 1,000 项通过、67 项跳过。候选版华为复测、合并、部署及体验版上传仍待完成。

[本轮变更记录](docs/client-review-0.4.124.md) · [仅看两版源码差异](https://github.com/NoctisBaguette/bird-assistant/compare/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0...aaf3ea93f176fe031b0dac2afe02d94eb15ef789)

以下保留此前各轮的交付说明与项目文档。

---

# 0.4.106源码视觉复核

跨页面操作含义、符号、选中态与原件预览修复；团队1,968项客户端测试通过。R1095和真机/实际部署验收仍开放。[本轮交付](docs/client-delivery-0.4.106-20261211.md) · [后续](docs/next-steps-0.4.106.md)。本说明不提升MAIN运行版本。

---

# 0.4.105：素材与AI生命周期复核

6组额外源码修复；团队1,962项客户端测试通过。[交付与边界](docs/client-delivery-0.4.105-20261211.md) · [截图／视频](docs/design/review-0.4.105/README.md) · [下一步](docs/next-steps-0.4.105.md)。真机移动相机与真实部署／供应商、逐设备及导入视频识别仍开放。

---

# 0.4.104源码与复核检查点

独立找出并修复11处额外产品问题；团队1,932项客户端测试通过。[交付](docs/client-delivery-0.4.104-20261211.md) · [截图／视频](docs/design/review-0.4.104/README.md) · [下一步](docs/next-steps-0.4.104.md)。真机移动相机、逐设备兼容及真实部署／识别质量仍开放。无自动合并、部署或Upload。

---

# bird-assistant — 0.4.103 素材与交互核验

统一缩略图、原图比例、红色操作、音频进度、透明图标、明暗层级与弹性选项；减少相机重复编码，真机卡顿仍待验收。[交付与测试](docs/client-delivery-0.4.103-20261211.md) · [图集／视频](docs/design/review-0.4.103/README.md) · [下一步](docs/next-steps-0.4.103.md) · [精确发布／PR／CI](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.103.json)。新分支基于PR66之后的上游084aebe，保留四份新会议纪要与后端有效回滚；未自动合并／部署／Upload。下方保留历史与原项目说明。

# bird-assistant — 0.4.102 视觉与AI会话核验

候选／未知标题、登录与旧401归属、随手问取消／超时及音频就绪模板已修复并核验。[交付与画面判断](docs/client-delivery-0.4.102-20261210.md) · [图集／MP4](docs/design/review-0.4.102/README.md) · [下一步](docs/next-steps-0.4.102.md) · [实时发布／PR／CI](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.102.json)。客户端1,896／1,899、后端1,041通过；新增336窗口观察／448动作状态／9真实本地录音。真实供应商、真机与视频识别继续开放；保留队友回滚，未合并／部署／Upload。下方保留历史。

# bird-assistant — 0.4.101 全流程源码核验

修复导入／取消归属、缩略图独立操作与手帐AI主题。[交付结果](docs/client-delivery-0.4.101-20261210.md) · [当前交接](docs/DEV-STATE.md) · [源码截图／MP4](docs/design/review-0.4.101/README.md) · [实时源码／PR／CI回执](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.101.json)。保留队友有效后端回滚；真机／真实供应商／视频识别仍开放，未自动合并、部署或Upload。原项目说明和协作约定保留在下方。

# bird-assistant — 0.4.100 识别检查点

修复上传重连与空／丢失搜索节奏，将真实未确认当前目标明确显示为暂定目标。身份连续性、鸟种和真实漏检不作完成声明。[当前交接](docs/DEV-STATE.md) · [交付](docs/client-delivery-0.4.100-20261210.md) · [实际源码／模型回放](docs/design/identification-0.4.100/README.md) · [精确发布／CI／PR](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.100.json)。

源码分支 `fix/client-delivery-0.4.100-20261210`；自有 fork main 仅更新 README／根 docs。保留队友有效后端回滚、鸟声与包体压缩改动。R1026、R978/R979/R1011、真实供应商／真机仍开放；未自动合并、部署或 Upload，暂不要求用户本机测试。12月11日开发就绪、13日比赛提交，北京时间。

原项目简介、实现及需求入口保留在 [历史 README](docs/history/README-0.4.99-source.md)。

## 项目说明与既有协作约定

以下保留原项目说明与历史核验记录；当前版本及下一步以上方入口为准。

# 0.4.98 核心字体、识别视觉与AI稳定核验

源代码修订；合并、部署、真机和真实供应商验收分别管理。已保留小目标漏检、额外检测及超小折叠窗口问题。 [当前交接](docs/core-readiness-0.4.98.md).

# bird-assistant
2026软工项目组！做一个观鸟助手

最新客户端审阅：**0.4.97素材目录恢复、手帐热区与包体余量**。[当前状态](docs/DEV-STATE.md) · [交付](docs/client-delivery-0.4.97-20261209.md) · [实际源码图](docs/design/recovery-0.4.97/README.md) · [精确源码／当前CI／PR](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.97.json)。保留未合并.96祖先、PR60与旧固定版本。自有fork main只README／根docs，保留67个非文档对象；未自动合并、部署或Upload。

## 当前实现

- 原生微信小程序源码检查点：[运行与交接说明](https://github.com/NoctisBaguette/bird-assistant/blob/fix/client-delivery-0.4.97-20261209/miniprogram/README.md) · [验证记录](https://github.com/NoctisBaguette/bird-assistant/blob/fix/client-delivery-0.4.97-20261209/miniprogram/TESTING.md)。0.4.97五Tab候选含整本H5、可编辑同步、媒体、相遇及Finder证据；真实托管／提供方／真机仍待验收。

- 第 1 周视觉与音频可行性预研：[即时鸟类识别](docs/即时鸟类识别/识别技术预研-README.md)
- 可部署视觉后端：[backend](backend/README.md)
- 视觉后端架构与接口：[视觉识别后端](docs/视觉识别后端/README.md)
- 完整需求规格说明书：[Markdown 源文件](docs/需求规格说明书/羽迹观鸟助手_软件需求规格说明书_V1.1.md) / [提交版 PDF](docs/需求规格说明书/羽迹观鸟助手_软件需求规格说明书_V1.1.pdf)

视觉后端已经提供实时会话、图片安全校验、鸟体检测、会话级跟踪、BioCLIP 2、AviList v2026 全球 11,172 种名录、未知鸟拒识、GBIF 当地列表严格优先与低相似度全球回退、最新帧背压、WebSocket、鉴权、指标和自动化测试。地区与出现次数不修改模型原始相似度；只有当地列表没有视觉可用候选时才使用全球模型。物种候选仍需使用本地鸟类评测集完成准确率与阈值校准验收，不能把模型原始分数称为正确率。

感谢大家参与观鸟助手项目的开发！我是组长刘景程。

以下是一些公告，会不时更新：

1:项目统一使用github管理，微信群则用于临时沟通和提醒、约时间，希望大家不要错过相关消息。云文档暂时都放在/docs下，有需要再用腾讯文档之类的工具

2:我会创建issue，然后在Projects下的看板中发布（当然也可以在Issues直接看到）。包括但不限于：产品调研；需求分析；具体功能（前后端）；测试；部署；写文档。我会指派issue的负责人，给出截止时间，具体要干什么，如果对issue有疑问直接v我。

3:每次完成任务更新一下看板状态和文档，大家主动维护文档，可以自由添加修改（最好不要删除）云文档。看板状态从TODO：还没做，In Progress：在做了，In Review：做完了还没审，Done：结了；如果进度卡住在看板上注明并联系我，然后找其他组员或者我协助。

4:代码分支：任何人都不要直接在 main 上开发，也不要直接向 main 强制推送代码。main分支是保存核验过的代码的。

开始新任务前：
- 更新本地 main；
- 从最新 main 创建任务分支；
- 在任务分支中开发；
- 完成后发起 Pull Request；
- 评审和自动检查通过后再合并。

推荐分支命名统一为：
- 新功能：feat/Issue编号-简短名称
- Bug 修复：fix/Issue编号-简短名称
- 文档：docs/Issue编号-简短名称
- 技术实验：spike/Issue编号-简短名称
- 重构：refactor/Issue编号-简短名称

commit也建议添加以上前缀

5:PR审阅：每次提交一个PR一定要在本地做好测试再交，自己写好测试程序，然后把测试的详情结果也交上来。开会的时候商量一下谁来审阅PR，审阅PR到底是严格重复测试一遍还是看两眼给过，详细内容留待讨论。发现bug提交成issue并更新看板

6:暂定每周开一次线上短会交流迭代情况，我会做会议纪要留档。具体要做怎么样的观鸟助手还没有清晰的认知，在会上我们要详细讨论。

7:其他：修改别人负责的模块前，先通知相关负责人；工作量明显不平衡时及时联系我；代码、调研、设计、测试、评审、部署和文档都属于项目贡献；不要把敏感信息，比如apikey、密码、.env文件、令牌提交到仓库中。

8:推荐使用wsl开发（Linux最好的发行版），里面可以用code，可以谷歌如何在wsl里面使用梯子和codex，如果在windows里开发做好跨平台。
