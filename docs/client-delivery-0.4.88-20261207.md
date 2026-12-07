# 0.4.88：原件成组备份与联合检查点

新增.birdoriginals流式成组导出、逐项SHA256、独立Python校验／提取及同账号／服务／类型恢复。媒体工作台仅向空草稿恢复为新的讨论草稿，不携带收件人／回复目标／待发送状态；相遇导入为未绑定的历史报告，保留当前草稿与模型原始尺度。重复导入保留之后的编辑／发送状态，可补回缺失的精确原件。原件仍可能携带EXIF，仅发送给可信目的地。

成组备份有跨取消／重启的发送保留；旧相遇原件／报告发送也纳入持久保护，媒体单文件发送复用既有文件目录。迟到回调不再结束新的选择操作。旧备份标签明确只覆盖手帐／笔记／地点；新增真实入口及第30篇任务说明。独立提取须用新目录，先完整校验再写出，不覆盖已有文件。

本地私有1510／团队1512测试通过；WCC/WCSC79/89与71/81。真实JPEG／WAV／H264往返5份原件字节一致，8个损坏包在提取前拒绝。45状态×双主题×9窗口＝810源码投影／版本；修复投影路由回退及绑定入口缺失的检查盲点。地图投影不是真实腾讯底图。当前提交三项CI、SHA／模式回读及范围证明以最终规范回执为准。后台运行代码未变，原HTTP同步53／媒体68／图声19、14受控策略、插画校验和CPU依赖继续回归；真实模型质量另验。

保留.83整本H5、.84原稿同步、.85媒体消息、.86图声对照、.87外观与日历偏好。继续G实测修复与H真实部署／提供方证据；真机／跨设备／配额／重启／EXIF／另存、审核合并、生产部署和体验Upload未执行。独立成组恢复不代表全量自动云同步或任意损坏目录修复；付费字体权利、管理员范围和票券去向仍待产品决定。

[PR57](https://github.com/bird-assistant/bird-assistant/pull/57) · [格式实现](../miniprogram/docs/IMPLEMENTATION-0.4.88.md) · [视觉复查](../miniprogram/docs/VISUAL-INTERACTION-REVIEW-0.4.88.md) · [图集](../miniprogram/docs/design/delivery-0.4.88/README.md) · [完整指标](../miniprogram/docs/VERIFICATION-0.4.88.json)。原48项及全部R历史保留；本轮R831–R851，下一项R852。[上一版完整计划](../miniprogram/docs/history/NEXT-STEPS-0.4.87.md)。

分支：PR承载仍为fix/client-delivery-0.4.82-20261207，别名fix/client-delivery-0.4.88-20261207。第二WIP55de09e1b8898c715c069dcaa067d2253dd09e11为最终祖先，保留.87冻结版本。owned fork main仅README／根docs，67个旧非文档blob保持；不得把旧main当作最新运行版本。队友字体／编辑器／纸张／AppID／本机配置及全部原件保持。

## 原Windows项目更新命令——仅在明确安排真机检查点时执行

先独立备份本机手帐与原始媒体，保留AppID／私有配置；有本机改动即停止，不reset／clean。本段命令已准备，不构成已Compile／上传或现在请求本地测试。

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location 'C:\Workspace\bird-assistant\bird-assistant\miniprogram'
    $birdDirty = git status --porcelain
    if ($LASTEXITCODE -ne 0 -or $birdDirty) { throw 'Stop: preserve local edits before changing branches.' }
    $birdOrigin = git remote get-url origin
    if ($LASTEXITCODE -ne 0 -or $birdOrigin -notmatch 'NoctisBaguette/bird-assistant(?:\.git)?$') { throw 'Stop: expected the owned team fork as origin.' }
    git fetch origin fix/client-delivery-0.4.88-20261207
    if ($LASTEXITCODE -ne 0) { throw 'Fetch failed.' }
    git switch --create review-0.4.88 --track origin/fix/client-delivery-0.4.88-20261207
    if ($LASTEXITCODE -ne 0) { throw 'Branch switch failed; preserve the existing branch.' }
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.88') { throw 'Expected 0.4.88.' }
    node scripts/setup.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Setup failed.' }
    npm ci --ignore-scripts
    if ($LASTEXITCODE -ne 0) { throw 'Dependency setup failed.' }
    npm run verify
    if ($LASTEXITCODE -ne 0) { throw 'Verification failed.' }
    node scripts/release-preflight.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Preflight failed.' }
    Write-Host '0.4.88 ready for full Compile and the focused native batch; no Upload inferred.'
}
```

成功条件：版本0.4.88、setup／verify／preflight通过，原AppID仍有效；进入原项目Compile，不直接Upload。真机重点：成组导出→外部保存→独立校验／提取→同账号恢复、重复／取消／重启、跨分包require.async、照片视频解码、大文件配额、迟到选择／发送回调及显式保留核对；再看五Tab、浮窗／日历、图声目标／EXIF、两账号消息／审核／撤回、两设备同步冲突和整本H5权限撤回。所有原件先外存核对后才能清数据。

## 本轮问题记录

- **R831：源码与自动证据。**多份媒体草稿、已选相遇线索／报告的原件成组备份，接入既有工作台与本机备份入口。真机验收单列。
- **R832：源码与自动证据。**封闭版本元数据不含凭据、发送目的地／回执、推断绑定、定位或拍摄会话；原媒体字节仍可能带EXIF。真机验收单列。
- **R833：源码与自动证据。**256KiB流式读写、元数据封印及逐原件SHA256；拒绝截断、尾随字节、重复／非原版JSON及等长损坏。真机验收单列。
- **R834：源码与自动证据。**提交前实时账号核对及账号／服务／类型隔离；账号、服务、生命周期与源变更拦截旧操作。真机验收单列。
- **R835：源码与自动证据。**复核原生图片／视频信息及项目／大小／时长边界；备份恢复不上传、不推断或自动播放。真机验收单列。
- **R836：源码与自动证据。**媒体恢复要求当前草稿为空，建立无收件人／回复目标／已准备媒体／预览／待发送状态的新讨论草稿。真机验收单列。
- **R837：源码与自动证据。**持久导入封印使重复恢复幂等，保留后续编辑／发送状态并补齐缺失的精确副本；保存回执不确定时保留原件。真机验收单列。
- **R838：源码与自动证据。**相遇导入建立未绑定历史报告，保留原始分数尺度，不覆盖当前草稿或冒充新推断。真机验收单列。
- **R839：源码与自动证据。**报告索引写入中断后使用相同导入编号重试；20份索引已满时不静默移除旧报告。真机验收单列。
- **R840：源码与自动证据。**暂存原件复制后独立哈希；部分失败／取消／时限／迟到回调仅清理自有暂存，不删除提交状态不确定的原件。真机验收单列。
- **R841：源码与自动证据。**成组导出发送保留跨取消和重启有效；缺失系统回调不代表外部送达。真机验收单列。
- **R842：源码与自动证据。**显式核对仅解除精确自有发送记录；移除备份副本前核对身份，保留草稿、报告与原始媒体。真机验收单列。
- **R843：源码与自动证据。**旧相遇原件／报告发送新增持久保留，孤立清理与报告移除遵守保留状态，损坏标记时停止清理。真机验收单列。
- **R844：源码与自动证据。**旧媒体原件发送接入既有保护目录；两工作台迟到原生回调不再清除新选择器或忙碌状态。真机验收单列。
- **R845：源码与自动证据。**主题确认、停止／重试、后台清空私密展示及取消时保留预览；提交成功后预览刷新失败不误报恢复失败。真机验收单列。
- **R846：源码与自动证据。**独立Python标准库校验器、可选Pillow／ffprobe解码及仅新目录提取，已有文件不覆盖。真机验收单列。
- **R847：源码与自动证据。**真实JPEG／WAV／H264往返恢复5份原件字节一致；8个损坏包在提取前失败，已有输出保持。真机验收单列。
- **R848：源码与自动证据。**源码投影复查校验真实路由与处理函数绑定入口，修复旧路由回退和绑定属性被移除造成的检查盲点。真机验收单列。
- **R849：源码与自动证据。**30篇任务说明包含成组恢复及真实入口；旧手帐／笔记／地点备份标签明确实际覆盖范围。真机验收单列。
- **R850：源码与自动证据。**新增40项回归、两变体全量测试／原生编译器／包限制及45状态联合复查；当前提交CI及回读写入最终规范回执。真机验收单列。

R851：首轮CI发现独立Ruff默认88与后台100行宽配置不同，现显式采用后台pyproject修正，最终回执记录修正后当前提交CI。
