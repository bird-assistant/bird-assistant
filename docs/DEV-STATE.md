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


## 历史状态（保留原文）

# 0.4.89：全应用视觉与交互源码检查点

本轮按要求先完成参考图、实际源码渲染及交互回归，再准备本地验收。覆盖35个可见界面、33个组件；每变体／主题654个完整状态，64状态×10种窗口×双主题及滚动复查，共4368次检查（阶段之间有重复，不是4368个独立产品状态）。源码投影不是真机截图或真实识别结果。

已修复笔记开关／置顶／更多按钮、消息区域高度、图鉴44像素行距与高亮／弹性／滚动联动、问答选项、手帐页序按钮与圆形翻页、裁切／调色／元数据／语音／照片等旧模块的触控区。媒体首图及选中图声证据提前展示；云地点副本确认采用单飞、版本／页面生命周期／本机内容复核，后台清空私有名称。短窗编辑器保留120像素画布与检查区并滚动；原稿／收到的阅读器保留240像素书页并滚动。极短浮窗优先显示正文，标题进入头部，原文／标题／自动保存继续保留。

同时修复检查工具的组件样式泄漏、图集裁切、错误重叠宽度、缺失fixture、静态“弹性”样本和文本表达式切分。这些是QA修正，不计为产品功能。实际420ms CSS双轴12采样、开关滑块容纳、按压反馈及减少动态效果均有证据。199个被引用图片URL已解码。原始小目标／重叠标记保留，宽拖动条、按比例书页内容、透视侧封面和分层卡片按钮为明确复核项；不是将原始标记直接写成0。

私有1523／团队1525项完整测试通过，新增13项回归；WCC/WCSC分别79/89及71/81。后台未修改：.88的901／57／87.97%、HTTP53／68／19、14个受控决策及CPU94仅作为相同后台树的既有证据，不冒充.89新跑结果。本次前端／文档范围应核对新PR当前提交的客户端CI；后台工作流路径过滤可能不触发。

团队原始主包2097035/2097152字节，未抬高门禁，开发者工具真实上传体积仍待检查。双方字体、编辑器差异、AppID／私有配置、原媒体、历史和未跟踪复查输出均保留。源码修复／检查与真机、服务启用、模型质量、合并、部署、体验Upload分开记录。

PR57已于.88合入上游main28fb090aba866d04436de598fde311c7f6f3be43；该树与本轮团队基线相同。不要改写已合并PR的历史。本轮使用新分支fix/client-delivery-0.4.89-20261207和新评审PR，精确提交、CI与范围回读以[主分支回执](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.89.json)为准。

[源码图集](https://github.com/NoctisBaguette/bird-assistant/blob/fix/client-delivery-0.4.89-20261207/miniprogram/docs/design/visual-0.4.89/README.md) · [检查数据](https://github.com/NoctisBaguette/bird-assistant/blob/fix/client-delivery-0.4.89-20261207/miniprogram/docs/VERIFICATION-0.4.89.json)。原48项及全部R历史保留，本轮R852–R873，下项R874。继续真实服务／提供方及Finder-AI余项，真机跨分包字体／地图／相机／音视频／权限／配额／重启／键盘／浮窗与两账号两设备核验仍待进行；付费字体权利、管理员范围和票券去向未明确，不虚构决定。

## 原Windows工程命令（仅在选择本地检查点后执行）

以下为现有原工程路径。先核对render-check的手帐／原件已有独立可读备份；保留原AppID／本机数据。尚未请求用户运行，也不代表已经Compile或Upload。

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
    $birdRelease = 'release/experience-0.4.89-20261207'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.89') { throw 'Expected 0.4.89; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.89 ready: open the ORIGINAL project, full Compile, then run the focused native checks.' -ForegroundColor Green
}
```

成功条件：0.4.89、setup/verify/preflight通过、原真实AppID保留。随后在原工程完整Compile并检查真实上传分包；下一组为双主题／短窗／键盘、44像素控件、浮窗四分之一越界停靠与左下角缩放、手帐字体／音视频／备份导出、两账号与真实服务权限。仅源码检查不等于这些验收已完成。

## 前次状态留档

> **当前.89优先任务：先做全站视觉质量，再请求本地测试。**[双方工作快照](https://github.com/NoctisBaguette/bird-assistant/tree/wip/whole-app-visual-0.4.89-20261207)：私有46路由（35界面／2跳转／9素材加载）、团队38路由与33组件明确盘点；新选点／云端备份fixture核对实际路由。首批按钮／问答／云端确认修正及1517／1519全量测试通过，完整视觉／参考图／交互分辨仍进行中。.88仍为最新已验证发布，旧810例不能代表全站视觉验收，尚未请求本地测试。

> 约24小时剩余的[完整进度报告](PROGRESS-HALFWAY-0.4.88.md)：本轮原件成组恢复／持久发送保护／联合源码复查已交付；真实服务与真机验证仍缺，继续未完成Finder／AI开发并为核心修复和交付留时间。当前源码仍0.4.88；这次仅更正文档，不新增运行版本。

# 0.4.88 当前开发与验收状态

源码已发布及逐路径SHA／模式回读：6d597d832e80f0796e3b6c8c6251ac9c5e724b27；PR57承载分支仍为.82，别名fix/client-delivery-0.4.88-20261207。成组原媒体备份／恢复、独立校验提取、重复恢复保留后续编辑、持久系统发送保护及过期回调隔离已实现。媒体恢复仅空草稿／新讨论；相遇新增未绑定历史报告，当前草稿不覆盖。原媒体EXIF保留。

[PR57](https://github.com/bird-assistant/bird-assistant/pull/57) · [完整中文接续及原Windows项目命令](https://github.com/NoctisBaguette/bird-assistant/blob/6d597d832e80f0796e3b6c8c6251ac9c5e724b27/miniprogram/docs/NEXT-STEPS.md) · [中文交付](client-delivery-0.4.88-20261207.md) · [源码图集](https://github.com/NoctisBaguette/bird-assistant/blob/6d597d832e80f0796e3b6c8c6251ac9c5e724b27/miniprogram/docs/design/delivery-0.4.88/README.md) · [精确回执](PUBLICATION-0.4.88.json)。

修正后当前提交三项CI全部成功，精确合并检查提交28fb090aba866d04436de598fde311c7f6f3be43：客户端1512，后台901通过／57跳过／87.97%覆盖，真实CPU94；同步53／媒体68／图声19 HTTP、14受控策略、插画校验及独立5原件／8损坏提取全部通过。首轮CI的Ruff默认88与后台100行宽配置差异已显式修正，回执保留原因。私有1510本地通过；WCC/WCSC71/81与79/89，45状态×双主题×9窗口＝810源码投影／变体，最终0标记。投影工具校验真实路由和绑定入口，不是真机／真实腾讯底图／提供方质量证据。主包2094595B，2MiB门禁不变。

此main仅README与根docs，保留67个旧非文档blob；不能把旧main当作最新运行代码。保留队友编辑器／字体／纸张／AppID／配置及全部原件。.83整本H5、.84原稿同步、.85媒体消息、.86图声对照与.87外观保持。成组本机恢复不代表全量自动云同步或任意损坏目录修复。

继续G实测修复与H真实部署／提供方证据。真机跨包API／选择器／解码／配额／重启／EXIF／外存、两账号／两设备、真实模型／性能与模板权益、审核合并、生产激活及体验Upload未验收。命令已准备，尚未请求本地测试。付费字体权利、管理范围和票券去向未定；原48与全部R历史保留，本轮R831–R851，下项R852。

<details><summary>上一版与中途接续记录</summary>

> **0.4.88/F 开发中：**多份媒体与相遇原件成组备份／恢复。团队WIP `cdbb9d9fcb6acdf94941f1b928d9b33c7699cc3d`；[接续检查点](https://github.com/NoctisBaguette/bird-assistant/blob/wip/originals-checkpoint-0.4.88-20261207/miniprogram/docs/WIP-0.4.88.md)。新增14项／定向49项回归已通过，扩展测试、独立真实媒体核对、双端全量／视觉／预算和最终CI／发布尚待完成。.87仍为已验证发布版，暂缓用户本地更新。

# 0.4.87 当前开发与验收状态

源码已发布并逐路径SHA／模式回读：`9b0935a9828a82306238365357a6665aaf89da35`；别名`fix/client-delivery-0.4.87-20261207`，PR57承载分支仍为.82。新增三款小鸟、预览／应用／取消、默认安静及单次轻动、独立默认关闭开关、先保存再恢复位置／大小，以及自动／内置／固定许可日历影像。原件与账号权限保留。

[PR57](https://github.com/bird-assistant/bird-assistant/pull/57) · [完整中文接续／原项目命令](https://github.com/NoctisBaguette/bird-assistant/blob/9b0935a9828a82306238365357a6665aaf89da35/miniprogram/docs/NEXT-STEPS.md) · [中文交付](client-delivery-0.4.87-20261207.md) · [源码图集](https://github.com/NoctisBaguette/bird-assistant/blob/9b0935a9828a82306238365357a6665aaf89da35/miniprogram/docs/design/delivery-0.4.87/README.md) · [精确回执](PUBLICATION-0.4.87.json)。

当前PR精确合并检查提交`5d72306f782c4289c7b12ceefc6f3ec938ffa62f`三项CI全部通过：客户端1472，后台901通过／57跳过、87.97%覆盖；同步53／媒体68／图声19请求及14个受控策略案例、插画像素核对和真实CPU依赖成功。私有变体1470本地通过；WCC/WCSC70/80与78/88；双主题九窗口540例／版本、0最终标记。24张PNG无损压缩各节省8540B，主包2094470B低于不变2MiB门禁；源码投影不是微信真机。

此main仅更新README与根docs，保留旧运行代码的67个非文档blob，不能把main当作.87运行代码。保留队友编辑器、字体、远程纸张、AppID、本机配置及全部原件。现有.83整本H5、.84原稿同步、.85多媒体、.86图声对照均保留；真实部署、两设备／权限／配额／重启／EXIF／另存、真实模型质量／耗电发热、审核合并和体验Upload未执行。图声报告不自动纳入旧全量备份，原件需独立另存核对。

继续F全站联合检查，再安排一次有价值的真机检查点；目前暂缓用户本地下载。付费字体嵌入权、管理范围、票券去向未明确，不虚构购买或权限。原48项及全部R历史保留，本轮R813–R830，下一项R831。

<details><summary>上一版状态记录</summary>

# 当前开发状态 — 0.4.86

**发布已核对：** 源码 `1943612e467f7f96a46527b9c35c8b926a1cb287`；三项当前头CI全部通过（客户端1450，后端901／57，覆盖87.97%，同步／媒体／图声HTTP53／68／19）。[精确发布回执](PUBLICATION-0.4.86.json)。main仅文档更新，源码在PR57与其承载分支。


[PR57](https://github.com/bird-assistant/bird-assistant/pull/57) · [本轮交付与后续命令](client-delivery-0.4.86-20261207.md) · [图声服务与验收](https://github.com/NoctisBaguette/bird-assistant/blob/1943612e467f7f96a46527b9c35c8b926a1cb287/backend/deploy/course/ENCOUNTER-EVIDENCE.md)。

D批新增四照片／一录音的逐帧对照、明确目标关联、原始评分、去重／分类冲突、绑定传输及本机原件／报告恢复与清理。声音增加移动会话验证、目录来源及部署路由。0.4.85多媒体、0.4.84原稿同步、0.4.83整本网页阅读继续保留。精确源码、测试、模式回读及当前头CI以本轮发布回执为准。

下一批E：有明确需求和资产权利的其余伴侣／设置／美术／产品工作；随后F联合真机检查。历史队列继续保留，未验证真机或真实识别不能写成已完成。业务／照片／视觉／声音真实服务、域名、签名密钥与模型部署、两个真实设备、外部另存／配额／权限／重启、真实识别准确率／延迟／耗电／发热、团队审核合并和体验Upload仍待独立回执。当前不要求用户更新本地。


</details>


</details>
