# 0.4.84 可编辑原稿与原媒体私有同步

本轮完成逐本手动原稿同步源码，保留上一轮整本网页阅读、指南、随手问与文件修复。当前团队审阅为 [PR #57](https://github.com/bird-assistant/bird-assistant/pull/57)，本轮分支 fix/client-delivery-0.4.84-20261207；保留团队编辑器、分段字体、远程纸张与私人配置差异。源码发布、合并、部署、真机与体验 Upload 分别记录。

支持完整可编辑页面、撤销／重做历史、绘画与引用原媒体；明确单本范围，不上传其他手帐/笔记/文件夹/收藏地点。独立私有修订表与真实认证路由，分块校验/重试，原子版本冲突、独立云端副本、当前及前一版、删除标记。账号/服务/页面生命周期校验，错账号续期拒绝写入。双槽耐久任务记录能核对丢失的上传/本机恢复回执；默认取回独立副本，仅在关联原稿内容/历史/原件未变时更新。写入失败、取消或冲突保留本机原件。

新增手帐分包同步页、列表/已保存编辑器入口、共用主题确认和第 26 篇使用指南。复用已审查图标，原主包/分包 2 MiB 门槛保持。详见 [服务更新与实际验收](../backend/deploy/course/EDITABLE-SYNC.md) 和 [源码画面](../miniprogram/docs/design/delivery-0.4.84/README.md)。

本机客户端私有/团队 **1413/1415** 测试通过，WCC/WCSC **75/85、67/77**；后端 **861 通过 / 57 跳过 / 87.89%**，Ruff 通过。真实 HTTP 合同每版本 **53 请求 / 0 失败**，两个受控账号/设备、四份逐字节相同的可解码照片/音视频/撤销历史原件，覆盖断网、丢失回执、写满重试、冲突与错账号续期。最终源码视觉每版本 468 场景，完整报告见画廊。本 PR 的 CI 会再次执行真实客户端/HTTP 合同，最终以当前头提交检查为准。

后续继续论坛/回复/私信媒体、推送/群集成，再处理识别融合/真实模型评测与全部剩余队列。真实业务服务更新、两台实际手机、文件配额/后台/编解码表现、团队合并和体验 Upload 尚未确认。用户当前仍等待更有用的组合检查点，本页不要求现在更新本机或 Upload。

## 后续原 Windows 项目更新

原项目的安全 PowerShell 更新块统一维护在 Baguette 私有仓库的 docs/NEXT-STEPS.md，预期 0.4.84，冻结分支 release/experience-0.4.84-20261207。团队本次审阅直接使用 PR 分支，不复制其他人的 AppID。先另存 render-check 原稿/素材便携备份；有本地修改即停，保留私人配置。成功条件为 setup / verify / preflight、DevTools 完整 Compile，再按服务说明完成真实两设备批次；没有执行这些步骤不能称已验收或 Upload。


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
    $birdRelease = 'release/experience-0.4.84-20261207'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.84') { throw 'Expected 0.4.84; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.84 ready: open the ORIGINAL project, full Compile, then run the focused native checks.' -ForegroundColor Green
}
```

组合真机批次：先更新实际服务，再核对两设备同账号的多页/历史/原媒体、冲突保留、断网/重启、写满重试、换号/续期、旧版本和删除。本机原稿与外部备份保留；同时补齐 .83 H5 和先前所有尚未验收项目。
