# 0.4.106 后续工作

优先继续R1095跨页面视觉一致性与短窗口变化内容；随后按原计划验收真机相机、实际部署/供应商、稀疏跟踪、噪声鸟鸣、导入视频识别及逐设备/上传包。原始48项及全部历史编号保留。下一编号R1096。

本轮不要求用户现在更新或测试。若选定本机检查，保留原AppID与数据及render-check可携备份，使用以下原项目命令：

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
    $birdRelease = 'release/experience-0.4.106-20261211-verified'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.106') { throw 'Expected 0.4.106; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.106 source checkpoint: full Compile and selected native checks remain; no Upload performed.' -ForegroundColor Green
}
```

成功条件：0.4.106、setup/verify/preflight通过，AppID不变。下一批真机检查：聊天添加/关闭、原件切换/关闭/旋转、长作品名、外观/状态选中、地图来源链接、明暗按压与真实导出/分享。此命令不执行Upload。
