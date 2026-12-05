# 0.4.76：存储分类与预览清理修复

2026 年 12 月 6 日。从 0.4.75 `8940eb7873a86aa5d0fae59d5510e1c07d7bdb3f` 继续，保留团队较新的手帐编辑器、远程纸笺实现、字体和既有功能。

- 既有「我的 → 设置与缓存 → 本机文件占用」增加 8 类只读汇总：原稿／本机素材、收到的整本／阅读资料、备份／整本文件、成品／画布、手帐缩略图、公开参考／展示缓存、讨论素材回收站、其他／未归类。明确这是整台设备的小程序文件，也包括其他账号；不发送文件名／路径到页面，不把分类当成删除权限。
- 去重两个原生统计来源；无效条目／尺寸／路径、大小冲突、部分失败或超过范围均标为部分统计。最多处理 20,000 项，每 128 项让出执行；刷新先移除旧合计，离开设置／换页后不写入旧结果。两源均不可读显示错误。
- 手动预览清理、配额自动回收和普通缩略图替换共用引用保护：两个原稿快照、主／扩展校验、未完成 `.pending`、原生存储、JSON 恢复、Undo／Redo 都计入。旧快照不能被新快照隐藏。损坏／超范围／未写完／变化时保留文件；删除前重新核对引用。
- 生成文件采用引用计数，某个使用者释放不会取消其他使用者的保留；缩略图复制期间保留目标。讨论整理先扫描引用、再核对确认绑定的完整字节，随后立即重验引用；拒绝扫描期间的同尺寸变化，移除哈希最后一块后的定时让出窗口。
- 将仅由手帐分包使用的预设、收录与分享链接服务移入该分包；保留团队自己的远程纸笺服务、编辑器和字体实现。主包原始源码 2,093,998 B，比之前少 1,134 B，距 2 MiB 仍仅 3,154 B；必须实际 DevTools 打包，不能当作上传大小。

验证：客户端 **私有 1,258／团队 1,260**，新增 **23** 例（含子例）；WCC/WCSC **65/75、57/67**，源码／TypeScript／双预检通过。双版本各 **266** 个不重复明暗源码案例，最终实现审计失败零。真实本机文件检查确认分类字节合计，且只清理可再生成预览／画布；旧快照引用的原件、备份、收到的书和未知文件 SHA-256 均保持，未完成保护写入会暂停清理。wx 为受控适配，不能替代真机。

[实际源码画廊及审计](design/delivery-0.4.76/README.md) · [团队 PR #55／精确 head 与 CI](https://github.com/bird-assistant/bird-assistant/pull/55)。当前载体 `fix/client-delivery-0.4.68-20261205`，本修订别名 `fix/client-delivery-0.4.76-20261206`。后端、云函数、依赖版本、身份／私有配置和已有生产图片／字体不改；保留独立团队审核，maintainer edits/access to secrets 关闭。

在现有团队仓库的 `miniprogram` 文件夹内，且 `origin` 是团队上游时，可使用以下 PowerShell 更新。保留 AppID／私有配置与原件；若有本地修改则停止，不 reset／clean。预期 0.4.76，verify 通过 1,260 例，再完整 Compile。下一批真机验收：设置分类／刷新／失败／取消，旧快照与 pending 清理保护，缩略图重新生成，再回归讨论混合素材／回收／恢复。

```powershell
& {
    $ErrorActionPreference = 'Stop'
    function Bird-Git {
        & git @args
        if ($LASTEXITCODE -ne 0) { throw 'Git failed; retain local files and inspect the error.' }
    }
    $birdRepoRoot = Bird-Git rev-parse --show-toplevel
    if (@(Bird-Git status --porcelain).Count -gt 0) { throw 'Local edits exist; keep them.' }
    Bird-Git fetch https://github.com/NoctisBaguette/bird-assistant.git fix/client-delivery-0.4.76-20261206
    git show-ref --verify --quiet refs/heads/review/client-0.4.76
    if ($LASTEXITCODE -eq 0) { Bird-Git switch review/client-0.4.76 }
    elseif ($LASTEXITCODE -eq 1) { Bird-Git switch -c review/client-0.4.76 FETCH_HEAD }
    else { throw 'Could not inspect the review branch.' }
    Bird-Git merge --ff-only FETCH_HEAD
    Set-Location (Join-Path $birdRepoRoot 'miniprogram')
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.76') { throw 'Expected 0.4.76.' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
    foreach ($birdTask in @('setup', 'verify', 'preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask failed." }
    }
    Write-Host '0.4.76 checks passed. Full DevTools Compile and native acceptance remain.'
}
```

更广的手帐／阅读原件归属与可逆整理、旧散文件接管仍未实现；这里只读统计。原生文件／配额／重启／系统发送、编解码、键盘／安全区、双账号、FPS／冻结和实际打包仍待验收。未合并、部署／启用、生产审核／回填或体验 Upload。媒体服务仍默认关闭。全程序指南针／聚光教程留待讨论；资料库仍在「我的工具／讨论」，不增加首页／Tab 入口。所有原 48 项和历史 R 记录保留。
