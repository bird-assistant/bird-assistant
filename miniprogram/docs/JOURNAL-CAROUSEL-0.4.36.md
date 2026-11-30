# 0.4.36 — 统一手帐卡片、预览加载及分享上限

2026年11月30日（北京时间）。本轮修复手帐轮播、邻页预览、向上分享及固定顶部控件。运行版本0.4.36，继续[团队草稿PR #36](https://github.com/bird-assistant/bird-assistant/pull/36)，不合并团队main或PR #35。

![实际轮播、加载及分享状态](design/visual-0.4.36/carousel-board.png)

所有轮播卡片固定3:4，切换真实3:4／1:1／4:3手帐时不再改变卡片尺寸、间距或透视。封面在一次性副本中重新排成3:4，不直接裁掉标题或拉伸照片；原文档、编辑器、撤销历史、原始媒体和导出保持真实比例。方形／横向分享使用真实整页，不复用封面缓存。新封面缓存只在闲时逐张更新，无需清除数据。

位图加载完成前保留整张轻量排版预览，以纸张、真实文字及照片占位呈现，避免为每张待加载邻页额外解码原始大图。只有匹配当前路径的load事件才移除占位；旧路径的load/error不能覆盖新预览。单张预览无法读取不会阻断其余卡片，队列可在静止时继续；返回编辑器或重新挂载邻页后重置加载状态，取消长按后恢复闲时工作，操作期间暂停。仍只挂载当前及左右邻页三张。

轮播落位把索引及最终姿态一次更新，迟到的尺寸测量不重置当前拖动或覆盖新窗口。侧面明暗改为卡片内部遮罩，保留已确认E透视及透明圆角。

向上分享更明显缩小纸页，最后旋转后的整张纸页限制在实测雾区内；超过阈值继续向上拖不会再升高。离场在雾区内缩小淡出。保留一秒长按／发光、云鸟、上下独立提示、分享完成前隐藏背景、关闭后的淡入上移及既有入桶逻辑。

手帐顶部改为不滚动的view，控件在实际窗口内占位；紧凑窗口的搜索／筛选详情仍进入现有弹层。全局检查区分固定栏和正常可滚动内容，验证栏自身高度及浅／深主题；当前源码未发现其他固定header／toolbar仍使用scroll-view。

- [三种原始比例间的四次实际轮播控制器回放](design/visual-0.4.36/carousel-controller.mp4)
- [长按、向上缩小、硬上限、分享关闭及返回](design/visual-0.4.36/share-controller.mp4)
- [入桶及取消回归](design/visual-0.4.36/delete-controller.mp4)
- [短外屏](design/visual-0.4.36/short-cover.png) · [双屏窗口](design/visual-0.4.36/dual-screen.png) · [三折叠待加载](design/visual-0.4.36/trifold-pending.png)

验证：**639项客户端测试、33 WXML／37 WXSS通过**；8状态×417窗口共3336项轮播／顶部预算检查，既有手帐布局审查核对同一3336项；跨页面固定栏检查每种主题1947项、165个不同状态名。三段真实编译Page手势／计时器回放共327帧。均为虚构数据的源码投影或内存wx适配器，不代表原生微信实机、实际帧率或已分享／删除。后端未变更，未请求模型、发送真实消息、部署或上传体验版。

详细记录见[验证](design/visual-0.4.36/validation.json)与[完整英文实现说明](en/JOURNAL-CAROUSEL-0.4.36.md)。

## 更新已有Windows工程

保留本机写作终端，在另一个PowerShell窗口粘贴；保留AppID、本地设置、手帐和草稿；有本地改动或无法快进时停止。如实际目录不同，仅改Set-Location。

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location 'C:\Workspace\bird-assistant\bird-assistant-miniprogram'
    function Invoke-CheckedGit {
        & git @args
        if ($LASTEXITCODE -ne 0) { throw 'Git stopped; inspect the error before continuing.' }
    }
    $birdChanges = & git status --porcelain
    if ($LASTEXITCODE -ne 0) { throw 'Cannot inspect the working tree.' }
    if ($birdChanges) { throw 'Preserve local changes before upgrading; nothing was reset.' }
    Invoke-CheckedGit fetch origin feat/map-b-round-1
    & git show-ref --verify --quiet refs/heads/feat/map-b-round-1
    if ($LASTEXITCODE -eq 0) {
        Invoke-CheckedGit switch feat/map-b-round-1
    } else {
        Invoke-CheckedGit switch --track -c feat/map-b-round-1 origin/feat/map-b-round-1
    }
    Invoke-CheckedGit merge --ff-only origin/feat/map-b-round-1
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation stopped.' }
    & npm.cmd run setup
    if ($LASTEXITCODE -ne 0) { throw 'Setup stopped.' }
    & npm.cmd run verify
    if ($LASTEXITCODE -ne 0) { throw 'Verification stopped.' }
    & npm.cmd run preflight
    if ($LASTEXITCODE -ne 0) { throw 'Inspect the preflight source/configuration errors.' }
    & node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0) { throw 'Version check stopped.' }
}
```

预期0.4.36／639测试／33 WXML／37 WXSS。随后同一DevTools工程完整Compile、核对启动版本与实际上传包大小，再做手机预览及体验版上传。本轮重点看三种比例反复切换后静止的邻页、编辑返回、长按上划超过阈值后的硬上限、关闭分享后的返回动画、顶部不滚动，以及入桶取消／折叠／后台返回。无需清除存储。

约90%不是停止条件。完成此回归后继续原生／线上联调、实际设备问题、统一快速／等候会话工程及有边界的同步工作。
