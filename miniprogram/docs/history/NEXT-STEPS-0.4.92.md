# 0.4.92：手帐已选上下文与逐项建议依据

「调整页面」可明确选择最多3页文字摘录（每页前1200个Unicode码点，截断有提示），并填写本次补充说明（最多1000码点）。默认不选参考页、不发补充说明；原图、音视频、原文件、隐藏照片笔记／位置元数据及未选页面不自动发送。摘录文字本身可能包含用户填写的地点或日期，界面会提醒。

新流程先「核对发送范围」，展示本次要求、页面／元素设置、授权文字及已选上下文；尚未联网，再明确确认发送。参考页仅作只读上下文，不授权改写未选文字／其他页。文字改写与整页布局仍分别选择。退出助手后补充说明清除，不保存为观察事实。

上下文提案逐项返回理由和引用编号。客户端／服务端核验每项必须有且仅有一份解释，引用只能来自实际发送的要求、所选元素、补充说明或页摘录；界面展开的是捕获输入，引用不代表语义或事实已经核实。用户仍逐项取舍、前后预览、核对文字事实后应用，一批一次Undo／Redo，保留原件、手帐名称及其他页。

能力接口保留editorAssistanceVersion=1，增量声明editorContextVersion=1。有上下文使用version2；无上下文保持version1。旧服务不接收上下文POST，不悄悄降级。复用身份、文字模型、写作额度／并发，版本2输出上限4000token。全书指纹、当前页、账号会话及请求代次保护发送／结果／预览／应用；取消等待不等于承诺取消已开始的提供方作业或返还额度。

完整后台952通过／57跳过，覆盖88.05%，新增32项上下文检查。双方编译客户端与真实回环HTTP各8场景（8能力GET＋6提案POST），两受控身份、旧服务不发、鉴权、异常引用、取消、参考页变化、事实核对及一次撤销／重做通过。客户端仅允许两个本机journal路由并拒绝跳转，真实提供方HTTP opener被阻断，模型为合成样本。完整客户端、最终源码渲染数量与当前提交CI见验证／回执，不把投影当真机。

源码复核保留原配色／卡片，扩大助手拖动命中区并为短窗键盘保留完整操作空间。静态预览role=img且控制器不分发播放，不应被审计当作11px播放按钮；审计按真实语义纠正。按压验证是即时CSS状态，未测原生动画FPS。未合并、部署、调用真实提供方或Upload，尚未请求本地测试。

本轮R901–R914，下项R915；原48项／所有R历史保留。团队别名`fix/client-delivery-0.4.92-20261208`；PR58继续现有.89命名承载分支。主分支只更新README／根docs，67个非文档blob保持。源码与当前CI的精确SHA见[发布回执](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.92.json)。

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
| 更丰富手帐AI | .92已选页摘录／说明、发送核对、逐项理由／引用与一批撤销；继续目标／排版引导。 | 真实Qwen／视觉／ASR、冲突事实、目标完成度、原生键盘／保存／Undo。 |
| 手帐媒体 | 已有配乐与MP4任务／恢复；继续真实启用与验收。 | 导入／混音／循环／相册／后台／转交与长时性能。 |
| 字体／管理／票券 | 免费字体／日历偏好已有；等待明确权利、管理范围、票券去向再建。 | 不虚构购买、嵌入许可或产品决定。 |
| 全应用验收 | .89/.90全应用与交互复核保留；本轮Finder与样式重新核对。 | 真机图形／命中／FPS、OS选择器、非常规用户文档。 |

下一顺序：继续更丰富手帐目标／排版引导和媒体／恢复源码复核（.92有界上下文已实现）；获得已授权部署访问后记录真实启用与提供方操作；选择原工程真机检查点；明确付费字体／管理员／票券决定。48小时及12月7日约剩24小时均为历史估计，没有精确的新截止时刻。

## 下一轮顺序

1. 继续Q01–Q04/R44的目标／排版引导及现有媒体／恢复复核；.92有界上下文已实现，不等于全部AI完成。
2. 获得已授权部署入口后更新业务/H5，先能力检查再记录真实操作与提供方质量；editorContextVersion必须为1。
3. 选择原Windows工程的本地检查点，检查上下文／发送／引用／事实核对／Undo／键盘、五Tab双主题、原件／媒体／备份与双账号设备。
4. 明确字体权利、管理员范围与票券目的地，不虚构授权或购买。下一项R915。

## 原工程更新命令（选定本地检查点后）

切换开发者工具项目前，先独立导出render-check手帐／原件并核验可读；保留AppID／配置／数据。成功条件：版本0.4.92，setup／verify／preflight通过，然后在原工程完整Compile和实际包分析。准备命令不等于已执行。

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
    $birdRelease = 'release/experience-0.4.92-20261208'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.92') { throw 'Expected 0.4.92; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.92 ready: open the ORIGINAL project, full Compile, then run the focused native checks.' -ForegroundColor Green
}
```

用户48小时及12月7日“约24小时”的说法是历史；没有新的精确剩余时限依据。
