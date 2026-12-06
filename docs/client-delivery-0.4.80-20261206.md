# 小程序 0.4.80 — 手帐原稿恢复与本机素材管理

本次补齐实际「手帐」Tab 与编辑器的可恢复移除，并新增「手帐素材与恢复」。原稿仍属于本机共享空间，不追溯绑定当前登录账号。保留团队新版编辑器、远程纸张与分段字体实现；未合并、未部署、未上传体验版。

## 使用与保护

- 入口：「手帐 → 查找与筛选 → 手帐素材与原稿回收站」。四部分：素材与文件、文件回收站、原稿回收站、核对旧文件；实际 Tab 的移除在分包页面用自有主题弹窗确认，可取消后返回。
- 编辑器先保存最新改动；移除前先保留完整页面、配乐、素材路径与实际撤销/重做。普通恢复保留 AI 历史；同编号冲突必须明确恢复为新副本，不覆盖已有原稿。新副本保留文档与编辑历史，历史 AI 建议仍属于原编号。
- 图片与片段独立复制，唯一目标与持久意图，源/副本/源完整校验。超时保留等待；晚回调仅处理本次分配副本。旧复制可核验保留或仅结束等待，原文件与未核验文件不自动删除。
- 已登记的照片、音视频、收到的整本、整本导出与阅读备份可查看/发送/可逆回收/恢复，永久删除另行明确确认。原稿、撤销、恢复、回收站、其他存储引用及阅读/复制/发送中的文件继续保留。
- 旧媒体须有有效原稿来源，旧整本/阅读备份须校验完整内容与内部整本，再明确登记；未知文件保持原样。损坏或未完成目录阻止整理，安全修复尚待后续实现。
- 系统发送仅由真实回调解除持久保留；取消等待、切页或重启不等于发送结束，可明确确认旧发送已结束，不证明收件成功。
- 修复 MP4 空间不足导致部分追加后重试重复字节的问题，并完整校验落盘数据；公共返回按钮扩大至 44px，成功回收不再误报删除失败。

## 验证与后续

私有/团队客户端 **1353 / 1355** 测试通过；WCC/WCSC **69/79、61/71**；源码、TypeScript 与 preflight 通过。Actual-source review: **252 unique cases per variant, zero final failures**, both themes/seven profiles. 团队主包原始源码 **2,093,703 B**，距离 2 MiB 估算余量 **3,449 B**；实际 DevTools 打包仍需验证。此版本未改变后端/云函数；0.4.79 的后端/真实编码 CI 是历史证据，不充当本次新提交结果。

真机批次：实际入口与取消/确认回收、重启/完整历史恢复/同编号副本；原片预览/回收/恢复/明确永久删除，另一原稿/撤销/恢复引用保护；旧文件登记与未知文件保留；空间不足、中断复制、晚回调、跨重启系统发送；随后回归配乐/视频任务/AI/字体。目录修复、H5、同步、笔记 AI/帮助与其他清单继续推进，不能据此宣称全部完成或无错误。

## 原 Windows 项目后续更新

先保存渲染检查项目原稿/媒体的便携备份。以下定位原私有项目，保留 AppID/私人配置与素材；有本地修改即停止。成功条件：0.4.80，setup/verify/preflight、完整 Compile 与上述真机批次；此交付不要求现在切换或 Upload。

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
    $birdRelease = 'release/experience-0.4.80-20261206'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.80') { throw 'Expected 0.4.80; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.80 ready: open the ORIGINAL project, full Compile, then run the focused native checks.' -ForegroundColor Green
}
```

[团队 PR #55](https://github.com/bird-assistant/bird-assistant/pull/55) · [实际源码画面](../miniprogram/docs/design/delivery-0.4.80/README.md) · [上一版本配乐/影片服务说明](client-delivery-0.4.79-20261206.md)
