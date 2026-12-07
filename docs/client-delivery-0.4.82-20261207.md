# 小程序 0.4.82 — 使用指南、导览、随手问与目录修复

本轮从已合并 PR #55 的团队 main `f41a9bc76b5d2fbc14f61d9b94304dcad12d6f29` 开始，提交新的独立评审。保留团队新版编辑器、远程纸张与分段字体代码；本轮未部署业务服务、未上传体验版。

## 完整修改

- 「我的 → 我的工具」新增指南针：25 篇可搜索任务说明、8 个分类，覆盖五个 Tab、地图公开/私有精度、识别复核、手帐/收到的整本、笔记、消息与备份/故障恢复，按钮进入实际页面。
- 四组自愿开始/可重看的导览，共 10 步。测量真实控件并高亮；个人页目标在屏外时主动滚入并重新测量，圆角亮区、箭头、上一步/下一步/结束；目标缺失可重试。完成状态按版本记录，只有实际定位的步骤才算完成；不主动索取权限或触发发布。键盘/自有弹窗/浮窗与后台状态会暂停，旧测量回调不能改写新步骤。
- 「随手记 → 随手问」选择最多 3 篇笔记，每篇明确预览前 1600 个字符及标题，主题确认后发送。不会隐含发送位置、关联观察、照片、其他笔记或历史对话。回答核对来源 ID 和逐字原文引用，资料不足明确提示；取消/账号变化/原文变化不能采用旧结果。可另存新笔记或复制，原稿不覆盖；答案到达滚到回答，再问回到问题。
- 新增真实业务接口 `POST /api/v1/journal/note-answers`，能力 `notesAssistanceVersion: 1`；复用手机身份、Qwen 配置、持久化账号写作额度及并发限制。不做网络搜索、不持久化问题/答案。超时/取消时，后台线程结束后才释放并发槽。**必须更新业务服务才能启用**；旧本机独立写作 helper 不保证支持此接口，旧服务在发送节选前明确失败。
- 手帐素材管理新增「检查与修复管理目录」：只读检查已提交/待提交的有效副本，逐份核对原件，先逐字节保留损坏元数据，再双份提交；中断可继续，既有完成记录可作为明确候选。缺失/变化/重名保留记录，原件/未知文件不移动、不删除；活动读写/发送、过期状态、损坏副本或配额失败安全停止。修复的是本机手帐文件目录，不是原件、手帐正文或账号归属；本机修复记录不等于外部备份。
- 修复浅色图标过淡、搜索双边框、短键盘页面空间、导览亮区直角；补齐长标题、选中/禁用/按压/错误/空/等待及减少动态效果。主页与位置选择器的样式地图/普通地图互斥，避免同时创建两个原生地图。
- 四个仅 field 使用的 helper 移到分包，更新导入/测试/检查路径；保留 2 MiB 源码预算门限，未覆盖团队编辑器/字体。

## 验证和边界

私有/团队客户端 1382/1384 测试，WCC/WCSC 73/83、65/75，源码/TypeScript/preflight；后端 812 通过 / 57 跳过 / 87.67% 覆盖率，Ruff 通过；最终 CI 见本 PR 实际结果。每个版本 810 个完整页面场景 + 216 个组件隔离场景，最终失败 0。新增页面与相关旧页面均做双主题/九种窗口实际源码投影复核，包含按压、键盘、滚动末端及错误状态；原始报告及复查保留在[画廊](../miniprogram/docs/design/delivery-0.4.82/README.md)。投影中的问答是受控示例，不是真实模型输出；不是微信真机截图。

仍需实际业务服务启用/Qwen 质量，原生地图/相机叠层、键盘/缩放/动画、修复配额/重启与复制/发送保护；继续 H5、原稿同步、论坛/消息多媒体、识别融合、字体权利、更多伙伴及全程序打磨。不能据此宣称全部完成或无错误。

## 原 Windows 项目后续更新

先保留渲染检查项目原稿/素材的便携备份。有本地修改即停；保留 AppID/私人配置与素材。成功条件：0.4.82、setup/verify/preflight、完整 Compile、下方真机批次；此处准备后续更新，不要求现在切换或 Upload。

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
    $birdRelease = 'release/experience-0.4.82-20261207'
    git show-ref --verify --quiet "refs/heads/$birdRelease"
    if ($LASTEXITCODE -eq 0) {
        Bird-Git switch $birdRelease
    } elseif ($LASTEXITCODE -eq 1) {
        Bird-Git switch --track -c $birdRelease "origin/$birdRelease"
    } else { throw 'Could not inspect the release branch.' }
    Bird-Git merge --ff-only "origin/$birdRelease"
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.82') { throw 'Expected 0.4.82; stop before setup.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed; stop here." }
    }
    node -e "const c=require('./project.config.json');process.exit(/^wx[0-9a-f]{16}$/.test(c.appid||'')?0:1)"
    if ($LASTEXITCODE -ne 0) { throw 'Keep the original configuration; a real AppID is required for Upload.' }
    Write-Host '0.4.82 ready: open the ORIGINAL project, full Compile, then run the focused native checks.' -ForegroundColor Green
}
```

真机批次：双主题指南搜索/文章/返回/键盘；四组导览逐个实际控件/重看/结束/横竖屏；随手问范围、取消、旧服务、账号/原文变化、另存/回原稿；目录损坏选择、配额/中断/重启、原件不变及复制/发送/阅读保留。回归 My tools、笔记浮窗、共用确认、地图/选择器、识别复核与原有手帐 AI/媒体/导出。

[本轮分支](https://github.com/NoctisBaguette/bird-assistant/tree/fix/client-delivery-0.4.82-20261207) · [上一版](client-delivery-0.4.81-20261206.md)
