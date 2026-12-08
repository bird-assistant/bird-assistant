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
