# 0.4.107：按功能区推进交互审查

本轮修复媒体播放器、两种媒体草稿、原件恢复入口、随手记拖动/缩放和主题弹窗的已复现问题。全应用审查仍在继续，不代表全部交互或真机验收通过。

- 清点40条注册路由、74个模板、1,836个交互定义、2,132个事件绑定；包含条件子页、重复列表、原生滚动/媒体控件及组件返回/关闭等事件。数量是待审队列，不是通过数。
- 播放器拒绝旧音频/视频事件、后台或卸载后的播放；同步播放失败、停止抛错时仍释放上下文。视频节点按会话更新，真机需继续观察恢复播放及闪烁。
- 媒体工作台及旧媒体帖按素材路径校验移动/移除，连续点击不会删到下一份附件；后台表单、存储恢复、随手记等入口不再接收排队操作。原件保留。
- 工作台卡片明确留白，长文件名保留末尾及扩展名；音频/播放/暂停复用已交付的透明栅格图标。
- 第二根手指、视图重置、后台中断会取消随手记拖动/缩放；旧弹窗按钮或输入不能作用到下一弹窗。
- 新增64条断言，修复前分阶段复现47条失败断言（不等于47个独立缺陷）；私有2,029条/团队2,032条测试通过。模板编译私有82/95、团队74/87通过。
- 真实本地HTTP/SQLite与生产客户端完成116次请求、三个测试账号、48并发公开附件清单读取；覆盖帖子/回复/私信/群聊、回执丢失重试、离群/屏蔽/撤回及原件逐字节核验。自制JPEG、6秒立体声WAV、4秒运动H.264/AAC用于流程及完整解码，未调用外部模型，不作为识鸟精度证据。
- 1,000次输入的数据量2,326,500→17,893字节，附件重绘1,000→0；1,000次播放切换的2,000个虚拟上下文全部释放。600,000次WXS移动事件仅1,200次起止桥接调用，逐帧桥接为零。以上为宿主/虚拟环境证据，不是微信真机FPS或温升验收。
- 22状态×3逻辑窗口×2主题共132份当前源码投影；每个窗口单独执行生产控制器的布局方法，初版默认高度问题记为H1105，不冒充产品修复。

[交互定义及状态数据](testing/interaction-review-0.4.107.csv) · [精确检查](VERIFICATION-0.4.107.json) · [源码截图](design/review-0.4.107/README.md) · [源码/PR/CI回执](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.107.json)。

后续顺序：完成共享控件/随手记 → 手帐编辑/阅读/导出 → 讨论/消息/群聊 → 地图/资料库/行程 → 识别 → 个人页/备份/同步/维护。每区分别审视觉、正常/边界、失败/中断、压力、性能、真机，不用通过测试总数替代交互质量判断。R1095/R1106及既有真机、部署、模型、导入视频识别任务继续开放。原48项及所有历史编号保留，下一编号R1107。

已通过自有fork将源码交付现有PR67，未合并、未部署、未上传体验版。上游PR标题更新曾被自动审批拒绝，本轮不重试；以本交付页和提交SHA为准。保留AppID、本机原件及其他成员代码。

## 原工程检查点（仅在选定本地验收时执行，不会Upload）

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
    $birdRelease = 'release/experience-0.4.107-20261211-verified'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.107') { throw 'Expected 0.4.107; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.107 source checkpoint: full Compile and selected native checks remain; no Upload performed.' -ForegroundColor Green
}
```

成功条件：版本0.4.107，setup/verify/preflight通过，原AppID保留。下一真机批次：快速播放切换/滑动进度、选择/分享中断、两种草稿重复移除/排序、恢复页键盘及滚动、随手记第二指/取消/缩放/后台、连续主题弹窗、亮暗色及按压。
