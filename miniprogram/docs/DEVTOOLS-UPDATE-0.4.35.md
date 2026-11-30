# 0.4.35 — DevTools 更新及体验版联调

2026年11月30日（北京时间）。运行版本仍为 **0.4.35**，本次补充发布检查工具、Windows更新命令及联调证据。约90%仅为视觉打磨估计，后续继续修复视觉、边距及兼容问题。

团队代码已通过[草稿PR #36](https://github.com/bird-assistant/bird-assistant/pull/36)共享，**尚未合并团队main**；个人运行分支仍为 `feat/map-b-round-1`。团队main及未合并的PR #35保持现状。

## 更新已有Windows工程

在另一个PowerShell窗口粘贴以下完整命令。保持本机写作终端运行，使用已有工程路径；已有AppID、私有设置、手帐、草稿和原始文件不改写。工作区有改动或分支无法快进时会停止。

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

预期 **0.4.35 / 627项客户端测试 / 33份WXML及37份WXSS编译通过**。如实际目录不同，仅修改 `Set-Location`。完成后在同一微信开发者工具工程完整Compile，核对启动版本、真实AppID、request/upload/socket合法域名，使用工具的代码／包分析确认实际上传大小。手机预览通过后按原有流程上传体验版；本命令不执行上传或清缓存。

## 只读检查与线上契约

`npm.cmd run preflight`只读取版本、工程根目录／类型、AppID是否已配置、有效域名检查设置、路由数及原始源码体积，不输出AppID、密钥或私有配置内容，也不改写文件。它不替代 `verify`。

```powershell
npm.cmd run preflight -- --remote
```

可选远端检查仅发出三个无凭据GET：视觉就绪、社区能力、手帐能力。不会登录、调用模型、转写、发消息、上传媒体或更改服务器。401／403表示还需正常鉴权验收；404单独表示该入口路由不可用；网络失败仅表示当前机器未能验证，不能据此判定服务器宕机。

退出码0表示未发现源码错误或公开能力阻断，仍需原生／鉴权验收；1表示本地源码／配置错误；2表示可选公开能力检查受阻。远端检查未放入更新脚本，以免线上版本不匹配阻止本地编译。

| 检查 | 本轮证据 |
| --- | --- |
| 客户端 | 627测试、33 WXML／37 WXSS通过；运行及视觉源码未改变，旧窗口矩阵为既有基线 |
| 原始目录体积 | main 2,252,869字节；field 568,281字节；尚未经过原生TS编译、压缩及packOptions，**不是实际上传包大小** |
| 10:58北京时间视觉就绪 | HTTP200，ready |
| 同时社区能力 | HTTP200，但缺少 `dailyCheckIn`、`groupMessagePreview`、`groupAvatars` |
| 同时手帐能力 | 公开入口HTTP404 |
| 仍待验收 | 实际DevTools上传体积、手机交互／折叠、正常鉴权能力与明确选择的一次实际操作 |

已提交的业务服务包含上述新契约。下一步由运行环境核对实际业务版本及代理路由；公开响应本身不能证明具体是哪一层导致差异，也不表示整个服务不可用或千问密钥错误。[写作维护说明](https://github.com/NoctisBaguette/bird-assistant/blob/feat/journal-visual-0.4.27/backend/deploy/course/JOURNAL-WRITING.md)提供预期路径。无需在客户端放置供应商密钥或把密钥贴到聊天。

手机重点检查输入增长及键盘间距、语音左右取消／发送、设置内滚动隔离、方形裁切导出、夜间对比度及后台／窗口变化后草稿。双屏采用合适的半屏／半屏布局，三折叠采用现有三分之一／三分之二或三栏层级；保留一次手帐分享／删除取消回归。继续打磨发现的问题，并按[拍摄会话方案](en/CAPTURE-SESSION-PLAN-0.4.32.md)推进会话／拍摄身份与取消、调度和证据对齐。

消息、群聊、论坛及应用内转发当前使用HTTPS业务服务，手机千问写作／转写也通过业务服务。本机18200仅为另一个DevTools联调运行环境。CloudBase地点副本仍关闭，并非消息自动后备；完整手帐／媒体跨端同步仍待明确所有权与验证。

[本轮只读检查记录](design/visual-0.4.35/release-preflight-validation.json)中AppID状态指本工作区占位配置，不代表用户本机。未部署、合并、发真实消息、请求模型或上传体验版。
