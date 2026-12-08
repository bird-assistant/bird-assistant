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

# 0.4.89：全应用视觉与交互源码检查点

本轮按要求先完成参考图、实际源码渲染及交互回归，再准备本地验收。覆盖35个可见界面、33个组件；每变体／主题654个完整状态，64状态×10种窗口×双主题及滚动复查，共4368次检查（阶段之间有重复，不是4368个独立产品状态）。源码投影不是真机截图或真实识别结果。

已修复笔记开关／置顶／更多按钮、消息区域高度、图鉴44像素行距与高亮／弹性／滚动联动、问答选项、手帐页序按钮与圆形翻页、裁切／调色／元数据／语音／照片等旧模块的触控区。媒体首图及选中图声证据提前展示；云地点副本确认采用单飞、版本／页面生命周期／本机内容复核，后台清空私有名称。短窗编辑器保留120像素画布与检查区并滚动；原稿／收到的阅读器保留240像素书页并滚动。极短浮窗优先显示正文，标题进入头部，原文／标题／自动保存继续保留。

同时修复检查工具的组件样式泄漏、图集裁切、错误重叠宽度、缺失fixture、静态“弹性”样本和文本表达式切分。这些是QA修正，不计为产品功能。实际420ms CSS双轴12采样、开关滑块容纳、按压反馈及减少动态效果均有证据。199个被引用图片URL已解码。原始小目标／重叠标记保留，宽拖动条、按比例书页内容、透视侧封面和分层卡片按钮为明确复核项；不是将原始标记直接写成0。

私有1523／团队1525项完整测试通过，新增13项回归；WCC/WCSC分别79/89及71/81。后台未修改：.88的901／57／87.97%、HTTP53／68／19、14个受控决策及CPU94仅作为相同后台树的既有证据，不冒充.89新跑结果。本次前端／文档范围应核对新PR当前提交的客户端CI；后台工作流路径过滤可能不触发。

团队原始主包2097035/2097152字节，未抬高门禁，开发者工具真实上传体积仍待检查。双方字体、编辑器差异、AppID／私有配置、原媒体、历史和未跟踪复查输出均保留。源码修复／检查与真机、服务启用、模型质量、合并、部署、体验Upload分开记录。

PR57已于.88合入上游main28fb090aba866d04436de598fde311c7f6f3be43；该树与本轮团队基线相同。不要改写已合并PR的历史。本轮使用新分支fix/client-delivery-0.4.89-20261207和新评审PR，精确提交、CI与范围回读以[主分支回执](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.89.json)为准。

[源码图集](design/visual-0.4.89/README.md) · [检查数据](VERIFICATION-0.4.89.json)。原48项及全部R历史保留，本轮R852–R873，下项R874。继续真实服务／提供方及Finder-AI余项，真机跨分包字体／地图／相机／音视频／权限／配额／重启／键盘／浮窗与两账号两设备核验仍待进行；付费字体权利、管理员范围和票券去向未明确，不虚构决定。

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
