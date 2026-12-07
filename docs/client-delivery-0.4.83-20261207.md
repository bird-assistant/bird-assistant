# 0.4.83 整本网页阅读与权限闭环

本轮在 0.4.82 团队载体上继续实现，保留团队编辑器、分段字体与远程纸张差异。当前审阅仍为 [PR #57](https://github.com/bird-assistant/bird-assistant/pull/57)，新源码别名 `fix/client-delivery-0.4.83-20261207` 与原载体同头。源码发布、PR 合并、服务部署、真机验收和体验 Upload 分别记录；本轮没有执行后三者。

## 实现

- 真实业务服务提供 `/reading/book_…` H5：全部支持的页面、原图/裁剪/背景/纸纹/绘画/装饰、文字、可主动播放的音视频与整本配乐；目录/搜索/翻页/缩放/键盘/书签/当前页可访问文字。仅用户主动开启才在浏览器保存页码与书签，按书/版本/阅读账号隔离，不存正文或通用凭据。
- 同一读者从小程序核对本书/账号/版本，确认自己网页的 5 分钟短码；浏览器只有 HttpOnly、按书隔离、最长 30 分钟 Cookie。重试返回真实剩余时间，不延长旧会话。目录、媒体 Range 和流片段都继续检查原私信/群聊授权、加入时间、拉黑、审核及撤回。
- 小程序内公开不等于互联网公开。作者须单独同意网页公开并完成人工整本/媒体审核，绑定当前社区审核修订与 SHA256。撤回/重审使原网页批准失效；已有定向授权分别保留。作者允许保存副本时才可下载原 `.birdjournal`；无法收回已看到/截图/获准保存的内容。
- 在线列表和在线阅读页新增网页入口，新 journal 分包页管理复制链接、短码、当前账号的本书网页会话与作者网页公开。使用共用主题弹窗；确认后重新检查账号/版本/权限，隐藏和旧回调不能继续采用结果。授权撤回后仍能结束自己旧的本书会话。
- 浏览器断网/撤回/隐藏时停止媒体并清除画布、书名、搜索、反馈草稿和下载链接，返回重新检查；不以空白成功代替不支持的格式。复用 35 份已审查项目 PNG，使用合法系统字体并明确形状差异；不分发未授权字体。
- 服务端增加独立审核/举报队列、原件校验下载和 `--audience web` 本地工具；HTTPS 域名默认关闭、规范化默认端口/大小写；Caddy/Nginx 路由及配置工具准备完毕。实际启用见 [WEB-READING](../backend/deploy/course/WEB-READING.md)。未验证实际代理配置/域名部署。
- 同时修复在线列表触控尺寸、公开阅读页多个按钮拥挤；双主题、短横屏、键盘、长标题和按压/减少动态效果逐项复查。

## 验证

私有/团队客户端 **1395/1397** 全部通过；WCC/WCSC **74/84、66/76**；后端全量 **843 通过 / 57 跳过 / 87.79% 覆盖率**，Ruff 通过；最后剩余会话时间修复再通过 31 项网页专项。wheel 中 39 份网页源码/素材均逐字节匹配。实际源码投影每版本 **432 场景**，真实本地 H5 **126 场景 / 11 组操作**，最终失败 0。[画廊与完整初始报告](../miniprogram/docs/design/delivery-0.4.83/README.md)。原生键盘/手势/编解码/FPS、真实 HTTPS 两账号/两设备、真实模型质量仍待验收；本 PR 最终 CI 以实际提交的运行结果为准。

后续优先：可编辑原稿/原媒体同步（版本冲突、离线恢复、账号隔离），论坛/回复/私信多媒体与推送，识别跨帧/音画融合与实测，以及全部既有清单和全程序打磨。H5 源码已经实现，不能再将其与域名部署验收混为“完全未实现”。

## Baguette 原 Windows 项目的后续更新

此段用于已有的私有原项目，不是要求团队复制别人的 AppID 或现在更新。先保留 render-check 原稿/素材的便携备份；有本地改动即停，保留私人配置。团队审阅直接使用本 PR 分支。0.4.83 预期：setup/verify/preflight、完整 Compile，再跑下面合并验收；未要求现在切换或 Upload。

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
    $birdRelease = 'release/experience-0.4.83-20261207'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.83') { throw 'Expected 0.4.83; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.83 ready: open the ORIGINAL project, full Compile, then run the focused native checks.' -ForegroundColor Green
}
```

组合验收：在线列表/阅读页/网页权限页面双主题与长文本；四种确认、短横屏/键盘、换号与后台；作者/有权读者/无权账号/匿名浏览器；私信/群聊/拉黑/退群/原公开撤回/网页撤回/整本撤回；照片/绘画/媒体选段循环/整本配乐/原文件下载；回归笔记浮窗、指南/随手问/目录修复、字体、地图、识别复核及原导出/影片。每个实际服务/真机结果分别留回执。
