# 0.4.89：全应用视觉与交互源码检查点

本轮按要求先完成参考图、实际源码渲染及交互回归，再准备本地验收。覆盖35个可见界面、33个组件；每变体／主题654个完整状态，64状态×10种窗口×双主题及滚动复查，共4368次检查（阶段之间有重复，不是4368个独立产品状态）。源码投影不是真机截图或真实识别结果。

已修复笔记开关／置顶／更多按钮、消息区域高度、图鉴44像素行距与高亮／弹性／滚动联动、问答选项、手帐页序按钮与圆形翻页、裁切／调色／元数据／语音／照片等旧模块的触控区。媒体首图及选中图声证据提前展示；云地点副本确认采用单飞、版本／页面生命周期／本机内容复核，后台清空私有名称。短窗编辑器保留120像素画布与检查区并滚动；原稿／收到的阅读器保留240像素书页并滚动。极短浮窗优先显示正文，标题进入头部，原文／标题／自动保存继续保留。

同时修复检查工具的组件样式泄漏、图集裁切、错误重叠宽度、缺失fixture、静态“弹性”样本和文本表达式切分。这些是QA修正，不计为产品功能。实际420ms CSS双轴12采样、开关滑块容纳、按压反馈及减少动态效果均有证据。199个被引用图片URL已解码。原始小目标／重叠标记保留，宽拖动条、按比例书页内容、透视侧封面和分层卡片按钮为明确复核项；不是将原始标记直接写成0。

私有1523／团队1525项完整测试通过，新增13项回归；WCC/WCSC分别79/89及71/81。后台未修改：.88的901／57／87.97%、HTTP53／68／19、14个受控决策及CPU94仅作为相同后台树的既有证据，不冒充.89新跑结果。本次前端／文档范围应核对新PR当前提交的客户端CI；后台工作流路径过滤可能不触发。

团队原始主包2097035/2097152字节，未抬高门禁，开发者工具真实上传体积仍待检查。双方字体、编辑器差异、AppID／私有配置、原媒体、历史和未跟踪复查输出均保留。源码修复／检查与真机、服务启用、模型质量、合并、部署、体验Upload分开记录。

PR57已于.88合入上游main28fb090aba866d04436de598fde311c7f6f3be43；该树与本轮团队基线相同。不要改写已合并PR的历史。本轮使用新分支fix/client-delivery-0.4.89-20261207和新评审PR，精确提交、CI与范围回读以[主分支回执](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.89.json)为准。

[源码图集](https://github.com/NoctisBaguette/bird-assistant/blob/fix/client-delivery-0.4.89-20261207/miniprogram/docs/design/visual-0.4.89/README.md) · [检查数据](https://github.com/NoctisBaguette/bird-assistant/blob/fix/client-delivery-0.4.89-20261207/miniprogram/docs/VERIFICATION-0.4.89.json)。原48项及全部R历史保留，本轮R852–R873，下项R874。继续真实服务／提供方及Finder-AI余项，真机跨分包字体／地图／相机／音视频／权限／配额／重启／键盘／浮窗与两账号两设备核验仍待进行；付费字体权利、管理员范围和票券去向未明确，不虚构决定。

## 原Windows工程命令（仅在选择本地检查点后执行）

以下为现有原工程路径。先核对render-check的手帐／原件已有独立可读备份；保留原AppID／本机数据。尚未请求用户运行，也不代表已经Compile或Upload。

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
    $birdRelease = 'release/experience-0.4.89-20261207'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.89') { throw 'Expected 0.4.89; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.89 ready: open the ORIGINAL project, full Compile, then run the focused native checks.' -ForegroundColor Green
}
```

成功条件：0.4.89、setup/verify/preflight通过、原真实AppID保留。随后在原工程完整Compile并检查真实上传分包；下一组为双主题／短窗／键盘、44像素控件、浮窗四分之一越界停靠与左下角缩放、手帐字体／音视频／备份导出、两账号与真实服务权限。仅源码检查不等于这些验收已完成。

## 界面覆盖

| 源码视图 | 单主题完整状态数 |
|---|---:|
| `components/field-map/index` | 40 |
| `encounter/review/index` | 25 |
| `field/backup/index` | 6 |
| `field/capture-recovery/index` | 4 |
| `field/cloud-vault/index` | 6 |
| `field/compare/index` | 1 |
| `field/daily-quiz/index` | 1 |
| `field/help/index` | 13 |
| `field/hub/index` | 29 |
| `field/media-studio/index` | 23 |
| `field/note-ai/index` | 10 |
| `field/notes/index` | 27 |
| `field/picker/index` | 4 |
| `field/post-clip/index` | 83 |
| `field/social/index` | 42 |
| `field/studio/index` | 1 |
| `field/trip/index` | 1 |
| `journal/collection/index` | 4 |
| `journal/discussion/index` | 18 |
| `journal/editor/index` | 33 |
| `journal/library-backup/index` | 13 |
| `journal/network/index` | 24 |
| `journal/reader/index` | 24 |
| `journal/received/index` | 35 |
| `journal/repair/index` | 8 |
| `journal/shared/index` | 4 |
| `journal/storage/index` | 26 |
| `journal/sync/index` | 19 |
| `journal/web/index` | 18 |
| `pages/community/index` | 18 |
| `pages/identify/index` | 8 |
| `pages/journal/index` | 9 |
| `pages/profile/index` | 24 |
| `personal/appearance/index` | 20 |
| `portable/transfer/index` | 21 |
| `travel/trip/index` | 12 |

完整阶段与原始标记见图集内coverage.json和audit-summary.json。
