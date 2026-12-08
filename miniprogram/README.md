# 0.4.90：沿用现有视觉的交互恢复与布局修复

本轮以现有小程序为视觉基线，保留配色、字体、光栅图标及共用主题组件，不新增设计系统或美术。相遇新旧素材改为明确选择：关闭窗口保留旧稿，纯文字草稿也受保护。工作台／相遇的确认在等待前锁定，重复点击不排队；清空草稿先完整写入，写入失败保留当前文字和素材。旧分析结束不能解除新任务的取消句柄；后台晚到图片不重新显示私有内容，非有限尺寸不参与框坐标。相遇页面隐藏后重置键盘几何，取消原生等待后恢复页面标记；晚到已发清单回调不影响新页面。

笔记滑动后保留操作区，取消／多指／隐藏清空手势。标签原先44像素按钮被28像素横条裁切，现48像素横条容纳完整44像素，文字颜色保持相同。媒体首图说明使用明确类名，长文件名省略，1/3计数保持一行；完整文件名仍在原件清单可读。

完整私有1551／团队1553测试，新增28项行为回归；10项已在真实.89控制器复现失败，修改后通过。WCC/WCSC79/89及71/81。三处修改界面43状态×6窗口×双主题×双变体，加初始／中段／末端滚动共3104次检查（有重复，并非3104个独立产品状态）。0项未分诊问题；每变体／主题364个卡片打开区与其置顶／更多按钮的分层标记保留。24组长文件名／计数几何通过。此前.89全应用35界面／33组件检查保留为历史证据，不冒充本轮重新全量运行。

主包原始私有2086264／团队2097035，门禁2097152未抬高，真实上传体积仍待开发者工具。后台未修改，.88后台901／57／87.97%、CPU94、HTTP53／68／19为同树既有证据；本轮应核对当前PR客户端CI。真机命中／FPS、地图／相机／字体／键盘／文件／音视频、两账号两设备、托管与真实模型／通知、合并及体验Upload仍待验收。尚未请求本地测试。

团队版本别名 `fix/client-delivery-0.4.90-20261208`；开始时PR58开放，使用现有.89命名的评审承载分支，精确.89历史与.90源码提交分别记入[主分支回执](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.90.json)。双方.90源码保留成对WIP祖先。双方字体／编辑器差异、AppID／配置／原件与未跟踪输出保留；本fork主分支仅README／根docs更新。

[实际源码图集](https://github.com/NoctisBaguette/bird-assistant/blob/fix/client-delivery-0.4.90-20261208/miniprogram/docs/design/interaction-0.4.90/README.md) · [验证数据](https://github.com/NoctisBaguette/bird-assistant/blob/fix/client-delivery-0.4.90-20261208/miniprogram/docs/VERIFICATION-0.4.90.json)。原48项及全部历史保留，本轮R874–R886，下项R887。继续托管／真实提供方与Finder-AI余项；付费字体权利、管理员范围、票券去向未明确，不虚构决定。

## 原Windows工程命令（选择本地检查点后执行）

先核对render-check的手帐／原件已有独立可读备份，保留原AppID／本机数据。本次尚未请求用户执行；不代表已经Compile或Upload。

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location 'C:\Workspace\bird-assistant\bird-assistant-miniprogram'
    function Bird-Git {
        & git @args
        if ($LASTEXITCODE -ne 0) { throw 'Git failed; keep this checkout and inspect the error.' }
    }
    if (@(Bird-Git status --porcelain).Count -gt 0) { throw 'Local edits exist. Keep them; do not reset or clean.' }
    Bird-Git fetch origin
    $birdRelease = 'release/experience-0.4.90-20261208'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.90') { throw 'Expected 0.4.90; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.90 ready: open the ORIGINAL project, full Compile, then run the focused native checks.' -ForegroundColor Green
}
```

成功条件：0.4.90、setup/verify/preflight通过、原真实AppID保留。随后原工程完整Compile并测真实上传分包。下一组为五Tab／双主题／短窗／键盘、笔记滑动与浮窗停靠／缩放／自动保存、手帐字体／媒体／导出／备份、真实命中／FPS及两账号两设备权限。


## 历史内容（保留原文）

> **0.4.89源码检查点：**全应用视觉／交互复查、短窗编辑／阅读及过期确认防护；团队1525项回归通过，35可见界面／33组件覆盖。PR57已在.88合并，本轮使用新的.89评审；[精确状态与交接](docs/NEXT-STEPS.md)。源码检查不等于真机、服务启用或体验Upload。

> 最新候选源码 **0.4.88**：成组原件恢复、独立提取及联合复查。[当前状态](docs/NEXT-STEPS.md)。保留.83–.87功能；真机／部署／合并／体验上传单列。

> 最新源码检查点 **0.4.87**：小鸟与日历外观偏好，保留.86图声／.85多媒体／.84原稿同步／.83整本网页阅读。[团队接续说明](docs/NEXT-STEPS.md)。真机／真实服务／合并／体验上传仍待验收，目前暂缓本地下载。

> 当前源码批次 **0.4.86**：逐帧图声线索对照、素材绑定与本机原件／报告保护。[交付／验证边界](../docs/client-delivery-0.4.86-20261207.md)；真实部署、模型质量、真机、合并和Upload分别待验。

> 当前源码批次 **0.4.85**：三份媒体工作台、公开多片段／回复审核、私信群聊附件与撤回回执。 [交付／验证边界](../docs/client-delivery-0.4.85-20261207.md)；部署、真机、推送权益、合并、Upload 分别待验。

> 当前 0.4.84：逐本可编辑原稿与原媒体私有同步，包含冲突副本、重试/丢失回执恢复与账号隔离。[中文交付](../docs/client-delivery-0.4.84-20261207.md) · [当前状态](../docs/DEV-STATE.md)。保留原有团队差异；源码交付不等于真实部署、真机验收或 Upload。

# 0.4.83 整本网页阅读与权限

新增真实 H5 全页/媒体阅读、按书网页确认/会话、独立互联网公开审核与实时撤回；修复在线列表/公开阅读按钮布局。[中文交付与后续命令](../docs/client-delivery-0.4.83-20261207.md) · [实际源码与真实本地浏览器](docs/design/delivery-0.4.83/README.md) · [服务启用](../backend/deploy/course/WEB-READING.md)。1397 项客户端测试；真实域名/真机/Upload 仍需回执。

# 0.4.82 指南、导览、随手问与目录修复

新增 25 篇搜索指南、四组真实控件导览、明确文字范围/引用的随手问及可中断恢复的手帐文件目录修复；同时完成双主题/键盘/按压复核与地图互斥修复。[中文交付与后续更新命令](../docs/client-delivery-0.4.82-20261207.md) · [实际源码画面](docs/design/delivery-0.4.82/README.md)。业务服务启用、真机与其余清单继续验收；未部署/Upload。

# 0.4.81 双主题与交互修复交付

共用确认弹窗、键盘/安全区尺寸、44px 关闭控件、组件禁用状态、快速点按与短入场/按压反馈已修复，并回归新旧相关流程。[中文交付与更新步骤](../docs/client-delivery-0.4.81-20261206.md) · [实际源码画面](docs/design/delivery-0.4.81/README.md)。真机、其余清单、合并/部署与体验上传分别完成。

# 0.4.80 原稿恢复与素材管理交付

实际手帐 Tab/编辑器可恢复移除、完整原稿与编辑历史恢复、素材/整本回收、旧文件核验及跨重启复制/发送保留；并修复 MP4 部分落盘重试问题。[中文交付与更新步骤](../docs/client-delivery-0.4.80-20261206.md) · [实际源码画面](docs/design/delivery-0.4.80/README.md)。真机、目录修复、合并/部署与体验上传分别验收。

# 0.4.79 配乐与视频制作交付

整本配乐、叠加播放、真实 MP4 任务/取消/恢复与相册保存已实现；默认关闭的后端需要匹配代码与实际编码器。保留现有编辑器/远程纸张/字体差异。[中文交付与更新步骤](../docs/client-delivery-0.4.79-20261206.md) · [源码画面](docs/design/delivery-0.4.79/README.md)。源码验证不等于真机验收、合并、部署或体验版上传。

# 羽迹小程序 · 0.4.78 候选修订

手帐千问面板新增可核对的当前页调整：独立范围／文字／整页选择、逐项建议、真实原稿与调整后预览、事实核对和一次撤销／重做。修复四图写作、旧账号结果、构图照片旋转、原稿保存格式及小音视频预览裁断。保留团队编辑器、纸笺与字体。全部剩余功能和既有流程打磨继续推进。

[中文交付与更新命令](../docs/client-delivery-0.4.78-20261206.md) · [实际源码画廊](docs/design/delivery-0.4.78/README.md) · [团队 PR #55](https://github.com/bird-assistant/bird-assistant/pull/55)。源码通过与部署／模型质量／真机／合并／Upload 分别记录。

---

# 先前使用说明与修订记录

> **鸟种鸣声已接入**：资料页「收藏」左侧的鸣声按钮使用 Xeno-canto（Commons 镜像）与 iNaturalist 的授权录音，无可靠来源时显示「暂未收录」。见[数据来源、生成与域名要求](docs/GUIDE-AUDIO.md)。

> **当前客户端：0.4.57 体验候选。** [识别、素材复核、随手记浮窗及验收边界](../docs/client-experience-0.4.57-20261203.md)。877 项客户端测试；53 WXML / 63 WXSS 编译；80 个源代码布局检查。浏览器投影不等于真机验收，尚未上传新的体验版。

> **当前客户端：0.4.56 体验候选。** [本次功能、复现命令及原生待验项目](../docs/client-experience-0.4.56-20261203.md)。团队业务后端保持当前版本；AI 找鸟后端另行提交和部署。

# 当前候选：0.4.38 手帐与地图修复

[本轮截图、动效、原生故障处理与完整 Windows 更新命令](docs/JOURNAL-MAP-0.4.38.md) · [团队草稿 PR #38](https://github.com/bird-assistant/bird-assistant/pull/38)。每日问答改为每日签到内的自愿入口；手帐预览清晰度升级、首末圆点、不透明云雾、等大操作、金色收藏角标、定位准星和具体原生 Promise 空异常路径已修复。672 项客户端测试与模板编译通过，微信完整编译／手机复测仍待验收。

本候选包含团队 main `6afb674` 已合并的个人页／问答、资源与后端工作。下方保留历史记录，其旧版本号和当时的 PR 状态不代表当前状态。个人英文计划：[NEXT-STEPS](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md)。

---

# 当前：0.4.32 个人页、消息与回复工具

2026年11月30日（北京时间）。[本轮源码画板、接口与验收边界](docs/VISUAL-0.4.32.md) · [团队草稿PR #36](https://github.com/bird-assistant/bird-assistant/pull/36)。个人页／主页布置、账号／隐私、私聊群聊及相关工具已做视觉重整；讨论新增附件顺序、回复对话框与真实点赞／发布者置顶，音画同屏复核保留各自证据。回复接口须后续更新业务服务才启用，本轮不部署。

593项客户端测试、63项后端定向测试、模板编译及32,943项源码窗口案例通过，另有相关变更复查。原生键盘、长会话、提醒授权、媒体与折叠验收仍待进行。队友PR #35未合并，其UID／审核／经验与问答契约需后续协调。本轮不合并、不上传体验版、不调用模型。

[快速／等候会话工程计划](docs/CAPTURE-SESSION-PLAN-0.4.32.md)。R199–R211及全部原48项与R系列历史保留在[个人仓库英文计划](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md)。以下保留历史记录。

---

# 当前候选：0.4.31 手帐圆角、颜色与识别复核

[本轮改动与实际预览](docs/VISUAL-0.4.31.md) · [团队草稿PR #36](https://github.com/bird-assistant/bird-assistant/pull/36)。保留已接受的封面透视；修复透明圆角和短外屏操作列，完善颜色/选框、讨论一致性及识别导入至结果的子页。587项客户端测试、模板编译及可用窗口源码检查通过；真机验收与完整识别模式工程仍单独待完成。以下保留旧版记录，不指示回退版本。

---

# 当前候选：0.4.26 地图稳定性与照片详情

[本轮改动与实际预览](docs/MAP-0.4.26.md) · [团队草稿PR #34](https://github.com/bird-assistant/bird-assistant/pull/34)。完整地图、自动/手动收起状态、保留定位倍率、折叠窗口共享详情区和无照片衬底的观察/图鉴详情已提交源码。523项客户端测试、模板编译、28项社区服务测试及13,344项窗口布局检查通过。长会话点击失灵与原生折叠/定位/滚动仍待验收；所选位置公开契约待团队更新业务服务。以下保留旧版记录，不指示回退版本。

---

> 当前[0.4.25顾问首页](docs/MAP-0.4.25.md)已按所选01落地；[概念与折叠导航](docs/MAP-VISUAL-EXPLORATION.md)保留，两种详情及地图侧区后续。

# 当前：0.4.24 地图目的页与手机／折叠适配

2026年11月29日。沿用 `feat/map-b-round-1`，更新[团队PR #34](https://github.com/bird-assistant/bird-assistant/pull/34)。上一轮地图主体方向已获用户确认；本轮新增预览定位与上拖反馈、观察详情／鸟种资料／出行顾问的白绿视觉、手机与折叠窗口适配，版本统一0.4.24。

[新截图、设备／合成窗口标签与待验项](docs/MAP-0.4.24.md) · [英文更新命令](docs/en/MAP-0.4.24.md)。509测试、28 WXML／31 WXSS、874源码布局案例通过；不替代所有真机姿态／微信容器验收。先评审新地图目的页，再进入手帐。以下保留历史，不再指示使用0.4.22标签。

| 编号 | 状态 | 本轮内容 |
| --- | --- | --- |
| R124 | 地图主体已接受，整体视觉仍开放 | 保留悬浮搜索；目的页待反馈，手帐后续 |
| R131 | 源码检查完成，硬件待验 | 手机／封面／展开／分屏及安全区；折叠切换状态保留 |
| R132 | 首轮视觉待反馈 | 观察详情、鸟种资料与顾问；其他地图目的页后续 |
| R133 | 已实现并测试 | 预览独立定位、保留倍率、上拖展开与旧回调保护 |
| R134 | 已实现并测试 | 包、启动与诊断统一0.4.24 |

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

# 羽迹微信小程序 ·0.4.20日期与资料保护候选

[本轮修复、备份操作与复测](docs/CACHE-SAFETY-0.4.20.md) · [English](docs/en/CACHE-SAFETY-0.4.20.md) · [当前英文工作计划](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md)

日期控件统一水平排版，实心绿色地图收藏改白边；收藏／手帐使用校验保护文件，新增含原照片及撤销历史的备份／合并恢复。**全微信数据清除仍需先把备份另存到微信之外；应用内清理不会删除原件。**

458客户端测试通过，24 WXML／26 WXSS编译，240源码布局投影通过；原生Compile／文件交接与真机恢复待验。用户选择继续暂停服务器工作。0.4.18冻结体验版与团队PR#30保持不变；本轮未代上传。原48项与R01–R104保留，新增R105–R108。

---

# 羽迹微信小程序 ·0.4.19社区与随手记候选

已上传0.4.18保留冻结分支，团队PR #30已进入审查；本分支是待原生验收的下一轮候选。

[本轮内容／复测](docs/COMMUNITY-WORKBENCH-0.4.19.md) · [社交与媒体设计](docs/SOCIAL-CLIENT-0.4.19.md) · [可操作的离线设计预览](docs/design/social-controls-0419.html) · [原0.4.18交接](docs/EXPERIENCE-0.4.18-HANDOFF.md)

新增本机随手记、按账号隔离的私信／回复草稿与安全重试、鸟友号／群抽屉、公开帖转发确认、资料库书签与翻页、外部鸟讯图卡／日期、公开图鉴照片缓存及真实成长展示；手帐标题下方祥云鸟影，长按去常驻绿边。

客户端446通过；23 WXML／25 WXSS编译。原生触摸／权限／帧率和双账号联调仍待验收。保留AppID、私有配置、本机数据和Windows助手环境。按最后指示，服务端、凭据、部署与CloudBase保持未变；原48项与R01–R90保留，新增R91–R104。

[English](docs/en/COMMUNITY-WORKBENCH-0.4.19.md) · [当前计划](docs/NEXT-STEPS.md)
