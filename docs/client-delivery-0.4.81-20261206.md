# 小程序 0.4.81 — 双主题画面与交互复核

本轮重点修复新手帐流程及共用弹窗的视觉/交互问题，同时回归旧识别、笔记与论坛导入。保留团队新版编辑器、远程纸张与分段字体实现；未合并、未部署、未上传体验版。

## 修改

- 配乐、音视频、影片与原片预览改用真实导航/胶囊与底部安全区，横屏状态栏为 0 不再回退为 24px。
- 自有主题确认弹窗按标题、实际按钮与内容测量滚动区；长文字/多选项可滚到末尾，标题和操作仍可见，底部安全区明确保留。
- 重命名避免系统自动顶起与手工定位冲突，支持键盘「完成」提交最新输入；很短横屏通过键盘完成确认。旧尺寸/键盘回调不能重排新弹窗，页面隐藏会清除旧键盘占位。
- 共用关闭、导航和受影响的媒体/确认控件为 44px 点击区域，原图标居中；保留随手记专用拖动/缩放逻辑。
- 配乐/影片/手帐 AI 的禁用状态在组件内明确实现，深色选项箭头与输入占位文字有主题颜色。
- 弹层/遮罩短入场与明确按压反馈，减少动态效果时关闭位移/过渡；关闭仍立即停止播放或取消当前等待，不引入延迟关闭竞态。
- 素材管理限制同一时刻一份确认，避免快速点按排队；取消后返回刷新目录。媒体返回按钮改为真实目的地，介绍更简洁。
- 仅将编辑器背景弹窗的样式从主包移入其分包，保留原有导入/覆盖顺序；整理等价导航样式，未覆盖团队编辑器/字体代码。

## 验证与剩余

私有/团队客户端 **1362 / 1364** 测试通过；WCC/WCSC **69/79、61/71**，源码/TypeScript/preflight 通过。每个版本 **756 个完整页面 + 162 个组件隔离场景，双主题/九种窗口，最终失败 0**，包含按压/减少动态效果及可追溯复查。

团队主包原始源码 **2,096,877 B**，距离 2 MiB 估算仅 **275 B**；实际 DevTools 打包仍需独立验证，后续主包增长必须先做受测的拆分。后端/云函数代码未变，最终新提交 CI 另行核对。

真机批次：双主题、长确认/选项末端、键盘完成/收起/横竖屏、连续点按、按压与减少动态效果；实际视频与自有弹窗叠放、后台/恢复、随手记拖动/缩放、原片复制/发送保留与历史回归。目录修复、H5、同步、AI/帮助/论坛等继续保留，不能据此宣称全部完成或无错误。

## 原 Windows 项目后续更新

先保留渲染检查项目原稿/素材的便携备份。以下定位原私有项目；有本地修改即停止，保留 AppID/私人配置与素材。成功条件为 0.4.81、setup/verify/preflight、完整 Compile 及上述真机批次；此交付不要求现在切换或 Upload。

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
    $birdRelease = 'release/experience-0.4.81-20261206'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.81') { throw 'Expected 0.4.81; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.81 ready: open the ORIGINAL project, full Compile, then run the focused native checks.' -ForegroundColor Green
}
```

[团队 PR #55](https://github.com/bird-assistant/bird-assistant/pull/55) · [实际源码画面](../miniprogram/docs/design/delivery-0.4.81/README.md) · [上一版原稿恢复说明](client-delivery-0.4.80-20261206.md)
