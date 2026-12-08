# 0.4.95：相遇目录恢复与文件管理层次

相遇目录损坏／写入中断时，可明确检查完整的已保存／待提交目录，或找回独立保存但未列出的报告。可选保留有效草稿并补登记报告；「只找回报告」明确不恢复草稿。两份目录再次损坏后，最多核对最近4份已完成修复记录，完整旧目录字节通过校验才提供候选。

选择后逐份核对原件及报告，分别显示缺失／变化。确认前重验账号、服务、目录、报告和原件；先逐字节保存并读回旧目录，再记录精确修复意图、提交双份目录。中断可重启后继续同一操作。原件与报告不移动、不删除；缺失内容不会被补造，未收录文件保留。

待提交报告阻止未引用原件清理，也不会自动变成已保存报告；同名待提交副本不覆盖。目录损坏时可在恢复页独立核对系统发送保留。失败加载不自动把空白草稿写回。历史识别结论没有因此重新确认。

恢复／手帐文件／手帐目录页面沿用原绿色与纸张，加入克制渐变、半透明层次和细边阴影。文件管理按行展开；查看／阅读／恢复与对应警告仍在合适位置，危险操作继续独立确认。已有光栅图标、字体变体、原稿和AppID／配置保留。

本地私有1705／团队1707项客户端检查，新增52项；WCC/WCSC80/90与72/82。双方真实JPEG／WAV、跨进程中断继续、三份旧目录字节及报告由独立Python核验；保留JPEG／WAV／H264成组原件（每方5份，8项损坏拒绝）和19次真实回环HTTP。无真实提供方推理声明。

28状态×6窗口×双主题×双变体：672初始画面，1936次几何观察（含初始，另1264次滚动），672次定点／按压检查与12项减少动画，最终标记0。只覆盖本轮四条变更路由，不表示全应用已抛光；真机触摸、键盘、触感、计时／FPS仍待验。

PR58／0.4.94已合并，上游main为789b806d39dd513116f59e3029e3a364328115d6。本轮使用新的0.4.95分支和PR，精确源码／当前CI／新PR见[发布回执](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.95.json)。自有fork main只README／根docs并保留67个非文档blob；未自动合并本轮、部署或Upload。原始field包余量仍窄，门禁未提高，仍须真实包分析。

本轮R945–R960，下一项R961；原48项与全部R历史保留。继续包余量、论坛／媒体目录修复、其余薄弱页面及功能、真实提供方／托管与原工程真机检查。字体权利、管理员与票券目的地仍需真实决定。尚未请求本地测试。

[设计](RECOVERY-0.4.95-DESIGN.md) · [验证](VERIFICATION-0.4.95.json) · [概念／实际源码](design/recovery-0.4.95/README.md) · [完整英文队列](en/NEXT-STEPS.md)。

## 原Windows工程命令（选定检查点后）

先独立导出、核验render-check手帐／原件；保留原AppID、配置与数据。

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
    $birdRelease = 'release/experience-0.4.95-20261208'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.95') { throw 'Expected 0.4.95; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.95 ready: open the ORIGINAL project, full Compile, then run the focused native checks.' -ForegroundColor Green
}
```

成功：0.4.95且setup／verify／preflight通过，再完整Compile与真实上传包分析。下一批真机：本轮恢复、损坏／变化／使用保留、配额／中断重启与外部备份、文件管理和双主题；准备命令不等于已执行。
