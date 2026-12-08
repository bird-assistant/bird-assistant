# 0.4.94：创作／媒体／原件流程的层次与可核验副本

先改善三条密集流程：手帐助手、媒体工作台、原件成组备份；保留原有绿色、纸张、配色与既有光栅图标，加入克制渐变、半透明层次、细高光与阴影。未宣称全应用抛光完成，其余功能队列继续。

助手的所选范围／写作目标／前后文按需展开，增加有界本机纸页缩略图，先看页面预览再逐项核对。展开只改变呈现，不自动授权或请求模型；文字授权、发送前核对、事实复核、取消与一批一次Undo保留。本机构图改为紧凑方案，并可展开独立正文或未通过原因。缩略图限24元素与40,000个序列化JS字符，复杂手绘留在画布。

媒体按原件／服务副本／发送分层，每份素材可展开管理与副本，展开态随原件路径而非排序位置；保留受众、隐私、准备、发送确认、待回执与撤回语义。成组备份入口独立可见。

原件页分「备份／恢复／本机副本」。新增直接「校验与查看」：重新核对账号／服务、目录归属／seal／大小／使用保留，逐字节校验媒体，再次核对账号及目录后展示预览。不恢复、不改文件、不上传，也不表示外部副本已保存或永远不再变化。恢复与分享仍各自重验；没有格式升级或后台迁移。覆盖损坏、被替换／移除、发送保留、双身份、取消／隐藏及迟到完成。

触感只请求轻反馈，450ms限频，不支持则静默、不降级为更强震动。只使用克制CSS层次，不依赖原生模糊或每帧桥接；减少动画另测。真机触摸／键盘／触感／FPS、真实模型、托管、合并与Upload仍分别待验。

本轮R929–R944，下项R945；原48项及全部R历史保留。[完整英文队列](https://github.com/NoctisBaguette/bird-assistant-miniprogram/blob/main/docs/NEXT-STEPS.md)与[精确源码／当前CI](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.94.json)。尚未请求本地测试，主分支只README／根docs。

## 原Windows工程命令（选定本地检查点后）

先独立导出核验render-check手帐／原件，保留原AppID／配置／数据。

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
    $birdRelease = 'release/experience-0.4.94-20261208'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.94') { throw 'Expected 0.4.94; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.94 ready: open the ORIGINAL project, full Compile, then run the focused native checks.' -ForegroundColor Green
}
```

成功：0.4.94且setup／verify／preflight通过，再完整Compile与实际包分析；准备不等于已执行。下一批真机：三条更新流程、损坏与恢复、取消／使用保留、Undo、双主题窄窗／键盘／触感，再五Tab及外部备份／双账号／提供方。
