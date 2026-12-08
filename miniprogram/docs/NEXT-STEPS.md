# 0.4.91：找鸟逐条依据、近期网页与专注阅读

沿用现有小程序的配色、卡片、字体与光栅图标。AI线索新增「综合资料／近30天网页」；近期模式只使用提供方文档支持的turbo＋freshness:30，旧服务明确提示不支持，不悄悄退回不限期查询。网页时间不等于目击时间；响应须匹配请求时效，切换条件使旧查询与旧定位采用失效。

每个候选最多3条依据，区分一般生境、季节、本地记录及公共通行。每条只关联本次目标／该地点明确支持的鸟种，并引用检索工具实际返回且属于该地点的来源。逐鸟显示「已引用／未提供」，不把一般生境变成本地出现证明。引用核验是结构归属检查，并未验证网页语义或模型判断。发布日期继续显示未提供；检索完成时间独立显示，缓存沿用原时间。同页片段、域名大小写和默认端口重复合并计数；不同网页也不代表独立证据或概率。

「读线索／回地图」提供专注阅读，返回保留中心、鸟种、日期时刻、网页时效与原结果；点击已定位地点回到地图。AI筛选不再展示不影响AI查询的历史记录日期。实际源码渲染发现暗色返回文字不清晰，已指定主题文字色；短窗阅读、滚动及按压反馈单独复核。

新增8项固定域名、只读GET的部署就绪检查：视觉、写作／ASR、Finder、整本H5、可编辑原稿同步、媒体工作台、手帐影片与相遇范围。区分需要认证、旧合同、未配置、无效响应、过大响应和网络／跳转失败；不输出凭据、账号或上游原文。能力兼容不代表端到端成功。本执行器公开探测8项均不可达，真实托管启用仍待验证，不能据此断言生产服务故障。

24份可读WXSS作者稿放在包外，固定版本工具生成运行样式。原位保留带引号及晚出现的import；禁止颜色／零单位改写及规则合并，新增非空白token／引号内容与顺序保护。原始包门禁未提高，不压缩美术／字体、不改AppID／配置／用户原件；真实上传体积仍需开发者工具。

完整私有1583／团队1585客户端检查，新增32项；WCC/WCSC79/89及71/81。新后台920通过／57跳过，覆盖88.01%，新增19项Finder检查；Ruff／格式／依赖及mock CPU smoke／严格GPU拒绝通过。双方实际编译客户端API／控制器／解析器与真实回环HTTP通过：每变体8次客户端请求＋16次能力GET，两账号、时效／缓存隔离、原检索回执及6项现代业务合同。模型与天气是受控样本，不是真实提供方质量。当前精确源码、样式比较／渲染数量及当前PR CI以[发布回执](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.91.json)和[验证数据](https://github.com/NoctisBaguette/bird-assistant/blob/fix/client-delivery-0.4.91-20261208/miniprogram/docs/VERIFICATION-0.4.91.json)为准。

本轮R887–R900，下项R901。原48项和所有历史保留。团队版本别名`fix/client-delivery-0.4.91-20261208`；现有[PR58](https://github.com/bird-assistant/bird-assistant/pull/58)仍由.89命名的承载分支推进，.90及更早别名／冻结发布保持不变。主分支只更新README／根docs，源码通过评审分支交付；不自动合并、部署或Upload。

[实际源码图集](https://github.com/NoctisBaguette/bird-assistant/blob/fix/client-delivery-0.4.91-20261208/miniprogram/docs/design/finder-0.4.91/README.md) · [逐项交付](https://github.com/NoctisBaguette/bird-assistant/blob/fix/client-delivery-0.4.91-20261208/miniprogram/docs/DELIVERY-0.4.91.md) · [后台合同／运行](https://github.com/NoctisBaguette/bird-assistant/blob/fix/client-delivery-0.4.91-20261208/backend/docs/FINDER-EVIDENCE-0.4.91.md)。源码验证、真机、真实模型、托管、合并、体验上传分别记录，尚未请求本地测试。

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
| 更丰富手帐AI | 已有分范围提案、前后对照与Undo；继续上下文／提案源码与复核。 | 真实文字／视觉／ASR、中英混合、旧响应、真机Undo／配额。 |
| 手帐媒体 | 已有配乐与MP4任务／恢复；继续真实启用与验收。 | 导入／混音／循环／相册／后台／转交与长时性能。 |
| 字体／管理／票券 | 免费字体／日历偏好已有；等待明确权利、管理范围、票券去向再建。 | 不虚构购买、嵌入许可或产品决定。 |
| 全应用验收 | .89/.90全应用与交互复核保留；本轮Finder与样式重新核对。 | 真机图形／命中／FPS、OS选择器、非常规用户文档。 |

下一顺序：继续更丰富手帐AI上下文／提案和媒体／恢复源码复核；获得已授权部署访问后记录真实启用与提供方操作；选择原工程真机检查点；明确付费字体／管理员／票券决定。48小时及12月7日约剩24小时均为历史估计，没有精确的新截止时刻。

## 原Windows工程命令（选择本地检查点后执行）

先确认render-check手帐／原件已有独立可读备份，保留现有AppID／本机数据。尚未请求执行，下列命令不代表已Compile或Upload。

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
    $birdRelease = 'release/experience-0.4.91-20261208'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.91') { throw 'Expected 0.4.91; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.91 ready: open the ORIGINAL project, full Compile, then run the focused native checks.' -ForegroundColor Green
}
```

成功条件：0.4.91，setup／verify／preflight通过，原真实AppID保留；再在原工程完整Compile及检查实际上传包。下一真机批次：五Tab／双主题，Finder时效／阅读／返回／定位／复制，短窗／键盘，笔记滑动拖动吸附／自动保存，字体与媒体／导出／备份，两账号两设备与真实服务提供方。
