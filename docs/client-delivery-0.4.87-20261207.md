# 0.4.87：小鸟与日历外观偏好

新增柳莺／翠鸟／长尾山雀三款插画、预览后应用／取消、默认安静及可选短暂轻动。浮窗开关独立且默认关闭；示意预览不读取或创建真实笔记。恢复位置与大小前先保存正在编辑的文字，失败即停止。展开浮窗也显示较小的所选小鸟，保留原生／WXS拖动路径。

日历支持自动、只用内置、固定许可照片；内置／固定不发起新图库请求，照片保留实际拍摄日期、署名和许可。偏好仅在本机保存，同设备其他账号共用，不自动跨设备同步或授予AI／位置／录音／通知权限。新页面与重资源位于personal分包。24张既有PNG无损压缩，每版本节省8540字节，像素／透明／尺寸／元数据保持。

新增22项行为测试；私有1470／团队1472通过，WCC/WCSC78/88与70/80。30状态×双主题×9窗口共540例／版本；精确结果见[验证记录](../miniprogram/docs/VERIFICATION-0.4.87.json)及[源码图集](../miniprogram/docs/design/delivery-0.4.87/README.md)。后台运行代码保留.86，当前提交CI须另查发布回执；旧同步53／媒体68／图声19请求与901项后台测试继续由CI运行。受控推理不代表真实准确率。

保留.86图声对照、.85多媒体、.84可编辑原稿同步、.83整本网页阅读。PR57承载分支仍为fix/client-delivery-0.4.82-20261207，新增.87别名；双端wip/appearance-0.4.87-20261207作为真实父提交。保留队友主线、编辑器／字体／远程纸张、AppID及全部原件；不得将候选运行代码覆盖旧main。真实服务启用、两设备、权限／配额／重启、模型质量、合并和体验Upload均未完成。

下一批F做全站联合检查并准备一次有价值的真机检查点；目前暂不要求本地下载。付费字体嵌入权、管理员范围和票券去向仍待明确，不虚构购买或权限。原始48项及R系列历史保留，新增R813–R830，下一个R831。

稍后联合验收时使用既有团队项目目录（先独立备份配置与原件，遇修改停止）：

```powershell
& {
    $ErrorActionPreference = 'Stop'
    Set-Location 'C:\Workspace\bird-assistant\bird-assistant\miniprogram'
    $birdDirty = git status --porcelain
    if ($LASTEXITCODE -ne 0 -or $birdDirty) { throw 'Stop: preserve local edits before changing branches.' }
    $birdOrigin = git remote get-url origin
    if ($LASTEXITCODE -ne 0 -or $birdOrigin -notmatch 'NoctisBaguette/bird-assistant(?:\.git)?$') { throw 'Stop: expected the owned team fork as origin.' }
    git fetch origin fix/client-delivery-0.4.87-20261207
    if ($LASTEXITCODE -ne 0) { throw 'Fetch failed.' }
    git switch --create review-0.4.87 --track origin/fix/client-delivery-0.4.87-20261207
    if ($LASTEXITCODE -ne 0) { throw 'Branch switch failed; preserve the existing branch.' }
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.87') { throw 'Expected 0.4.87.' }
    node scripts/setup.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Setup failed.' }
    npm ci --ignore-scripts
    if ($LASTEXITCODE -ne 0) { throw 'Dependency setup failed.' }
    npm run verify
    if ($LASTEXITCODE -ne 0) { throw 'Verification failed.' }
    node scripts/release-preflight.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Preflight failed.' }
    Write-Host '0.4.87 ready for full Compile and the focused native batch; no Upload inferred.'
}
```

验收顺序：三款小鸟／双主题／左右及自由停靠／展开缩放／安静与减少动态；取消／应用／后台／重开；未显式开启前保持关闭；找回位置前保留文字，模拟配额失败；日历三模式、跨月日期／署名及离线；再联合.86图声、.85媒体、.84两设备同步、.83H5、手帐原件／导出／修复、地图、引导、键盘与低端性能。图声报告不自动纳入旧全量备份，原件需另存并核对。

## 新增追踪记录

- **R813：源码已实现并有自动证据。**独立外观页面及「我的／随手记」入口；示意文字不读取或创建真实笔记。涉及真机的结论仍待验收。
- **R814：源码已实现并有自动证据。**保留柳莺，新增翠鸟与长尾山雀原生透明插画；核对43px显示并交付来源及复现说明。涉及真机的结论仍待验收。
- **R815：源码已实现并有自动证据。**封闭插画列表、逐字节核对缓存、暂存／合并／时限与迟到写入清理。涉及真机的结论仍待验收。
- **R816：源码已实现并有自动证据。**选样式不会开启浮窗；原有独立本机开关仍默认关闭。涉及真机的结论仍待验收。
- **R817：源码已实现并有自动证据。**默认安静；可选1.2秒单次轻动，无空闲定时器或音效，减少动态效果及拖动时关闭。涉及真机的结论仍待验收。
- **R818：源码已实现并有自动证据。**保留原生／WXS拖动及四分之一边界停靠；120帧回归保持一次桥接、逐帧零布局／存储。涉及真机的结论仍待验收。
- **R819：源码已实现并有自动证据。**选定小鸟用于收起与更小的展开状态；左右、自由放置及示意展开均已检查。涉及真机的结论仍待验收。
- **R820：源码已实现并有自动证据。**恢复位置与大小前先保存文字，保留笔记身份、正文及显式开关状态。涉及真机的结论仍待验收。
- **R821：源码已实现并有自动证据。**文字或偏好保存未获确认时如实报错并保留原件；位置落盘失败继续可见。涉及真机的结论仍待验收。
- **R822：源码已实现并有自动证据。**版本与页面生命周期拦截过期／后台确认；取消时保留未应用预览。涉及真机的结论仍待验收。
- **R823：源码已实现并有自动证据。**日历自动／内置／固定三种模式；内置／固定不发起新图库请求并忽略过期响应。涉及真机的结论仍待验收。
- **R824：源码已实现并有自动证据。**固定照片限既有许可图库，保留真实拍摄日期和署名，不变为观察记录。涉及真机的结论仍待验收。
- **R825：源码已实现并有自动证据。**应用前必须已显示所选插画及确切固定照片；缺失素材保留重试／回退。涉及真机的结论仍待验收。
- **R826：源码已实现并有自动证据。**29篇可检索任务说明连接实际入口；不虚构付费字体、管理范围或票券去向。涉及真机的结论仍待验收。
- **R827：源码已实现并有自动证据。**24张既有PNG无损压缩，每版节省8540字节，像素、透明、尺寸及元数据保留。涉及真机的结论仍待验收。
- **R828：源码已实现并有自动证据。**新增重资源及页面放入personal分包；2MiB上限及私有／团队差异保留。涉及真机的结论仍待验收。
- **R829：源码已实现并有自动证据。**新增22项行为回归、双端全量测试及双主题九窗口源码视觉检查；仍区别于真机。涉及真机的结论仍待验收。
- **R830：源码已实现并有自动证据。**保留双端WIP至最终提交祖先链、范围及SHA／模式核对、精确提交CI和GitHub接续；合并／部署／上传仍未执行。涉及真机的结论仍待验收。
