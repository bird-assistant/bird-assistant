# 小程序 0.4.79 — 整本配乐、叠加播放与真实 MP4 制作

本次补齐整本配乐与真实视频导出流程，并修复播放器样式、暗色底色及取消/恢复竞态。保留团队现有编辑器、远程纸张与分段字体实现；未合并、未部署、未上传体验版。

## 功能与边界

- 编辑器「更多 → 配乐与播放 / 制作整本视频」，本机阅读页提供同名入口；收到的手帐可播放，不能改写配乐或绕过导出权限。
- 明确点按后播放，支持整本配乐音量/循环与三路音频加一路视频；翻页仅保留配乐，后台/离开/其他功能声音/账号变化停止。设置保存、撤销/重做、备份和整本 v3 文件均保留兼容。
- 本机先渲染页面与透明上层，再上传页面图片和必要音视频；不上传原照片、字体文件、可编辑正文或海报。所需原片段可能含拍摄信息，确认页明确说明服务地址与范围。
- 真实 H.264/AAC MP4：最多 8 页/12 片段/120 秒，最长边 720、24 fps、成品 32 MiB；每页至少 5 秒，同页片段同时开始，支持裁剪/静音/循环、视频旋转/透明度及文字/笔迹层级。
- 鉴权任务、进度、取消、最近记录、显式恢复、分段校验下载、本机预览与保存相册。临时输入单独登记，禁止消息授权、公开及收录；取消/过期不删除普通共享或本机原件。每次恢复有独立令牌，旧任务不能覆盖新结果。最多两项全局制作，成品与失败素材按预留时间保留 24 小时，每分钟清理。

## 服务开通

当前默认关闭，旧服务或缺少编码器时展示不可用。审阅并部署本次业务后端，安装含 libx264/AAC 的 FFmpeg 和 FFprobe，再配置：

```dotenv
BIRD_BUSINESS_JOURNAL_MOVIE_ENABLED=true
# 可留空，通过 PATH 查找；与现有论坛片段共用路径配置。
BIRD_BUSINESS_POST_CLIPS_FFMPEG=
BIRD_BUSINESS_POST_CLIPS_FFPROBE=
```

该开关独立于论坛片段开关。按当前账号检查 `/api/v1/journal/movies/capabilities` 后，用明确选定的非敏感样本走完制作/取消/恢复/保存。不得把源码通过当作线上开通。CI 已加入真实编码器安装与实际像素/音频回归。

## 验证

私有/团队客户端 **1321 / 1323** 测试通过；WCC/WCSC **68/78、60/70**；源码、TypeScript、preflight 通过。业务后端 **782 通过、57 跳过、87.63% 覆盖率**，严格 Ruff 通过。真实编码检查了两页顺序、视频旋转、透明上层、跨页裁剪配乐循环与增益，并检查原文件字节未变。画面源投影矩阵：**252 unique cases per variant, zero final failures**, both themes/seven profiles, actual-source controlled states。团队主包原始源码 **2,093,808 B**，估算余量仅 **3,344 B**，后续功能应继续放在分包。

真机仍需验证：多路声音/视频、裁剪与循环边界、后台/来电/切账号、相册拒绝与重试、退出重进/任务恢复、v3 跨账号传输及长影片/低端机表现。继续保留原件管理、H5、同步、笔记 AI/帮助与论坛等剩余工作；不宣称全部清零或无错误。

## 原 Windows 项目后续更新

运行前确认渲染检查项目中的原稿/素材已有便携备份。以下为原私有项目的冻结源码更新，保留 AppID/私人配置与素材，发现本地修改即停止。成功条件：版本 0.4.79，setup/verify/preflight 和完整 Compile；随后执行上述真机批次。此文档不要求现在切换项目或 Upload。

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
    $birdRelease = 'release/experience-0.4.79-20261206'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.79') { throw 'Expected 0.4.79; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.79 ready: open the ORIGINAL project, full Compile, then run the focused native checks.' -ForegroundColor Green
}
```

[团队 PR #55](https://github.com/bird-assistant/bird-assistant/pull/55) · [实际源码画面](../miniprogram/docs/design/delivery-0.4.79/README.md)
