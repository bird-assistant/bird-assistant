# 0.4.93：手帐写作目标与本机排版对比

可选择保留原意润色、精简记录、连贯叙述或中英对照；自定要求仍为默认。额外要求留空时目标提供起始指令，不覆盖已填写文字。每段正文上限120／240／400／600个Unicode码点，含中英、标点、换行；默认保留字体与字号，按标题／正文各自基线核验。目标不自动开启发送文字、参考页或整页AI布局。发送清单、逐项理由／引用和事实核对保留，双语字符检查不代表译文或事实已验证。

新增无需联网／登录／提供方的当前整页排版对比。比较既有照片构图，可明确选独立正文追加下置或左右图文方案；不会静默移动标题或绑定图注。不可用方案说明原因；相同缩略投影不新增无意义修改。原稿对照可查看，选方案只预览，另按应用后才修改，一批一次Undo／Redo。保留文字、字体、纸色、原件和其他页；照片框改变后仍需核对可见取景与手绘遮挡。最多24个可编辑目标，超出保留手动编辑。

字数、字体、目标版本与引用在双方校验。增量能力editorGoalVersion=1；有参考页时还需editorContextVersion=1，原editorAssistanceVersion=1不变。缺少能力时不发目标POST、不悄悄降级。复用既有认证／模型／额度／并发／超时，不增加端点或数据库迁移。后台更新／真实模型质量仍需维护者部署和实际验收；本机对比不依赖部署。

全书指纹、当前页、会话与请求代次保护选择／预览／应用，关闭／后台取消本机准备，原稿保存／撤销路径复用既有实现，退出后清除助手说明与预览。更新使用指南中的入口、授权、离线对比与撤销步骤。保持原配色、卡片、字体与光栅图标，窄窗及横／方形预览单独复核。

新增27项客户端回归与27项后台目标检查。双方受控真实回环HTTP各12场景（12能力GET＋10提案POST），包括鉴权、旧服务拒发／主动退回自定要求、字数／字体拒绝与明确放行、引用、双语、取消、双身份、过期原稿和本机0HTTP。保留.92八场景回归。合成原稿／提供方样本有标记；客户端仅允许两条本机journal路由并拒绝跳转，真实提供方HTTP opener被阻断。

最终完整测试、实际源码投影与当前提交CI数字见验证／回执，不把投影、CPU兼容或结构引用当成真机／GPU推理／模型准确率。未自动合并、部署或Upload，尚未请求本地测试。

本轮R915–R928，下项R929。原48项和所有R历史保留。团队别名`fix/client-delivery-0.4.93-20261208`，PR58沿用.89命名承载分支；主分支只README／根docs，保留67个非文档blob。精确源码与当前CI见[发布回执](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.93.json)。

## 完整待办队列

| 模块 | 源码与下一项 | 仍待验收 |
| --- | --- | --- |
| 新手帮助 | .88已有30篇任务文章与可回放引导；保留。 | 真机测量、键盘、转屏、地图／相机层级、减少动画。 |
| 笔记AI／小鸟 | .82选文问答／引用与取消、.87小鸟预览／应用；保留。 | 真实Qwen质量／费用／账号隔离、手势与FPS。 |
| 原件恢复 | .88分组工作台／相遇原件、独立提取与空目录恢复；保留。 | 真机配额、重启、外部备份与更广管理目录修复；缺失原件不能重造。 |
| 整本H5 | .83整页媒体、配对与独立网页公开审核；源码完成。 | 真实HTTPS路由／资源／撤回及两设备。 |
| 可编辑同步 | .84按本手动原稿／历史／原媒体、冲突／分叉／重试；源码完成。 | 真实业务服务、两设备、原生配额／重启／播放、独立备份。 |
| 论坛／消息 | .85多片段、回复审核、私信／群附件、撤回与回执；保留。 | 真实编解码／域名、两账号／设备、通知权益与投递、群角色产品范围。 |
| Finder／地图 | .91逐条证据／近期网页／专注阅读与就绪检查完成。 | 真实网页质量、稀疏／冲突／旧资料、天气与地点、腾讯暗色样式合法权益。 |
| 识别相遇 | .86四图一音、逐目标关联、独立原评分与绑定；保留。 | 真实标注数据／提供方准确性、延迟、EXIF／框、热量／电池／低端性能。 |
| 更丰富手帐AI | .93可选写作目标／字数字体约束、本机构图／正文并排对比，保留.92上下文／发送核对／逐项理由。 | 真实Qwen／视觉／ASR语义、自由目标解释、冲突事实、原生字体／键盘／保存／Undo。 |
| 手帐媒体 | 已有配乐与MP4任务／恢复；继续真实启用与验收。 | 导入／混音／循环／相册／后台／转交与长时性能。 |
| 字体／管理／票券 | 免费字体／日历偏好已有；等待明确权利、管理范围、票券去向再建。 | 不虚构购买、嵌入许可或产品决定。 |
| 全应用验收 | .89/.90全应用与交互复核保留；本轮写作目标、本机图文排版与帮助页重新核对。 | 真机图形／命中／FPS、OS选择器、非常规用户文档。 |


## 下一轮顺序

1. 继续已有媒体／恢复功能的缺口复核，超出已完成的有界范围时明确范围；保留原件与中断恢复。
2. 获得授权部署入口后记录真实业务／H5／提供方操作；目标需editorGoalVersion=1。验证语义、事实、译文、冲突与目标完成度／干预次数，不由能力字段推断质量。
3. 选原Windows工程的本地检查点：目标／发送／引用／事实核对、本机方案／正文位置／取消／撤销／保存、横方形／短窗键盘、更新指南；再五Tab双主题、原件／备份及双账号设备。
4. 明确字体权利、管理员范围与票券目的地，不虚构授权或购买。下一项R929。

## 原工程命令（选定本地检查点后）

先独立导出并核验render-check手帐／原件，保留原AppID／配置／数据。成功条件：版本0.4.93，setup／verify／preflight通过，再在原工程完整Compile与实际包分析；准备命令不等于已执行。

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
    $birdRelease = 'release/experience-0.4.93-20261208'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.93') { throw 'Expected 0.4.93; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.93 ready: open the ORIGINAL project, full Compile, then run the focused native checks.' -ForegroundColor Green
}
```

48小时与12月7日“约24小时”的说法为历史估计，没有新的精确截止时间依据。
