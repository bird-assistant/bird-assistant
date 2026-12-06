# 0.4.77：找鸟候选区域、地点核对与天气详情

首页地图已有 AI 候选与来源，本次补齐一条可用流程：紫色粗网格展示候选公共地点，点选地图标记会展开对应原始候选；无坐标地名可请求腾讯地名匹配，核对后采用，或手动选点，再收藏／带入出行咨询。鸟类资料引用与不确定性始终保留。历史记录分布仍是独立图层，粗网格不是公园／生境边界，也不是遇见概率。

- R662–R663：按检索顺序的区域图层／显隐／共享网格与选中态；保留原始候选索引，解决前一条未定位时点错详情；组件内部滚动，按真实面板测量原生地图 padding；窄屏、短屏与横屏调整。极区只保留点，跨日期线网格不横跨世界，不支持 polygon 时回退圆。
- R664–R665：新增认证 `/api/v1/map/find-birds-place`，先检查目标与保护鸟种；固定腾讯 HTTPS 接口，不跟重定向，3 秒／64 KB／2 并发／账号每分钟 20 次／有界缓存。验证坐标、匹配置信度、名称与来源；每次缓存读取仍检查本次半径。应用主题弹窗确认、系统地图手选、取消／换查询／换账号过期保护。地名定位不证明鸟种出现。
- R666–R667：显示实际预报时刻、发布时间、单位与来源；缺少一小时降水时保留未知，不当作零。完整结果账号与查询内复用 120 秒，刷新可跳过；旧服务未声明能力时保留旧请求形状。
- R668–R670：两套完整验证、后端／编译客户端契约、主题与多尺寸源码复核；保留团队较新的编辑器、远程纸笺与字体。原有剩余功能及已实现流程的打磨继续在队列内。

本地验证：私有 **1,269**／团队 **1,271** 客户端用例；WCC/WCSC **65/75、57/67**；源码、TypeScript、双预检通过。后端 **715 通过／57 跳过／87.43% 覆盖率**，Ruff lint／format 通过。真实 FastAPI 返回的受控服务回执分别输入两套编译客户端，六项契约检查通过；不代表真实腾讯／模型已启用。主包原始源码私有 **2,079,815 B**／团队 **2,090,586 B**，仍需实际 DevTools 打包。

[源码画廊与审计](../miniprogram/docs/design/delivery-0.4.77/README.md) · [团队 PR #55](https://github.com/bird-assistant/bird-assistant/pull/55)。当前载体 `fix/client-delivery-0.4.68-20261205`，本修订别名 `fix/client-delivery-0.4.77-20261206`。保持独立审核；不启用 maintainer edits。新增地名接口复用服务端已有 `BIRD_BUSINESS_TENCENT_MAP_KEY`／可选 `BIRD_BUSINESS_TENCENT_MAP_SECRET`；密钥不进入客户端。未在此提供配置或启用服务。

在现有团队仓库中使用以下 PowerShell。保留 AppID／私有配置与原件；发现本地修改即停止，不 reset／clean。预期 0.4.77，verify 1,271 例，再完整 Compile。下一批真机：未定位条目前后的标记对应、反复点选、网格显隐、天气缺降水、地名核对／取消／手选、半径／账号变化、收藏／出行，再回归手帐、讨论与存储。

```powershell
& {
    $ErrorActionPreference = 'Stop'
    function Bird-Git {
        & git @args
        if ($LASTEXITCODE -ne 0) { throw 'Git failed; retain local files and inspect the error.' }
    }
    $birdRepoRoot = Bird-Git rev-parse --show-toplevel
    if (@(Bird-Git status --porcelain).Count -gt 0) { throw 'Local edits exist; keep them.' }
    Bird-Git fetch https://github.com/NoctisBaguette/bird-assistant.git fix/client-delivery-0.4.77-20261206
    git show-ref --verify --quiet refs/heads/review/client-0.4.77
    if ($LASTEXITCODE -eq 0) { Bird-Git switch review/client-0.4.77 }
    elseif ($LASTEXITCODE -eq 1) { Bird-Git switch -c review/client-0.4.77 FETCH_HEAD }
    else { throw 'Could not inspect the review branch.' }
    Bird-Git merge --ff-only FETCH_HEAD
    Set-Location (Join-Path $birdRepoRoot 'miniprogram')
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.77') { throw 'Expected 0.4.77.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed." }
    }
    Write-Host '0.4.77 checks passed. Full DevTools Compile and native acceptance remain.'
}
```

源码发布不等于合并／部署／真机验收／体验 Upload。本批没有进行这些操作。真实检索与地图配置、原生系统选点／布局／性能、完整生境证据，以及全量剩余清单继续待完成。

最终两套源码各 **238** 个不重复明暗／多尺寸案例通过，失败 **0**；最终完整审计与状态列表随画廊提供。
