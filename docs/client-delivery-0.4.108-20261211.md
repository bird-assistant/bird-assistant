# 0.4.108：优先处理实时取景卡顿

同学反馈已明确为**相机实时取景卡顿**。本轮先处理这条路径；全应用其余页面、子页、拖动、滑块、滚动及条件面板的分区审查继续开放。源码修复和桌面证据不等于真机流畅验收。

| 编号 | 本轮变化 | 验收边界 |
| --- | --- | --- |
| R1107 | 具备接口的设备改用原生异步JPEG导出/二进制读取；本地片段共用同一次编码，一次只处理一个任务，不排队保留RGBA帧 | 源码/测试/适配器通过；微信真机待验 |
| R1108 | 收到匹配帧的明确WebSocket最终结果后，结束旧HTTP上传占位，忽略其迟到回调 | 回执缺失回归通过；部署网络待验 |
| R1109 | 关闭/后台时忽略迟到编码；导出/读取有期限，重复/迟到文件回执清理；停止时记录数值诊断 | 不存画面或凭据，不逐帧写存储；原生资源待验 |
| R1110 | 移除取景线索面板残留的18px背景模糊 |18份解码运动视频源码视图通过；原生合成待验 |
| R1111 | 两张纸张PNG仅重压IDAT流，节省5,951字节，像素/扫描行/附加块不变 |源码各包低于2MiB；实际Upload体积待验 |
| R1113 | 横屏暗色缩放文字与浅底对比过低，改为暗色主题表面及边线 | 修复前后实测对比，真机可读性待验 |
| R1112 | 竖屏快门提示与抬高的识别Tab圆钮重叠，增加28px底部留白 | 修复前12处文字交叠；修复后18视图为零，真机待验 |

在线画面尺寸和JPEG质量.90、本地片段384px/.72策略、原图快门保持原有参数。原生接口出错会明确提示；仅接口不可用时保留同步兼容路径，并在诊断中区分。未修改检测阈值、权重、后端或其他成员功能。

新增20条回归通过；精确保留的旧模块在其中19条失败（不是19个独立缺陷）。完整测试私有2,049/团队2,052；WCC/WCSC私有82/95、团队74/87通过。受控宿主100次启停、30,000次输入回调，最多一个导出任务；100份临时文件全部清理，原生接口路径无同步编码。

真实WebKit Canvas及本地HTTP发送30次上传；4张自制运动视频解码帧和1张有署名的DAVIS野鸭诊断图，各测480/720/1280px。原生接口由Canvas.toBlob及异步文件回调适配，15组新旧JPEG在该浏览器内逐字节相同。回调中位9→2ms，p95约46→34ms；1280px仍有22ms中位开销。样本较小、运行于桌面，不能当成微信真机FPS、温升或型号兼容验收。未改动的后端用15份实际上传JPEG跑45帧FastAPI/WebSocket CPU YOLO，鸟种识别关闭；只证明解码/API兼容，不证明野外准确率或已部署延迟。报告内0.4.98是旧评测脚本元数据，本轮客户端是0.4.108。

132份生产Page动作/源码状态，另有18份真实H.264解码运动画面视图；覆盖明暗、正常/短屏/横屏及面板、缩放、快速/等候、恢复和后台变化。最初动作检查漏掉了Tab遮挡，独立截图审查后新增实际文字Range与圆钮相交检查。不要把状态数量当成整个识别区或全应用审美合格。

后续顺序：拿现有队友视频对照取景卡顿 → 剩余共享弹窗/选择器/随手记 → 手帐 → 讨论/消息/群聊 → 地图/资料库/行程 → 剩余识别/音频/复核 → 个人/备份/同步/维护。每区分别记录视觉、正常/边界、失败/中断、压力、性能及真机证据。R1048仍为PARTIAL/真机开放；R1095/R1106、原48项及全部历史编号保留。下一R1114。

[精确检查](../miniprogram/docs/VERIFICATION-0.4.108.json) · [源码视图及证据](../miniprogram/docs/design/review-0.4.108/README.md) · [交付回执](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.108.json)。团队PR67已由团队合并，本轮从其合并提交829013e建立独立跟进分支`fix/client-delivery-0.4.108-20261211`；新PR和CI见回执。未执行本轮合并、部署或体验版Upload。

## 已准备的源码检查命令

在已有团队仓库内执行；遇本机修改停止，保留AppID、私有配置、原件和备份。不会Upload。

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $birdRoot = git rev-parse --show-toplevel
    if ($LASTEXITCODE -ne 0) { throw '请先进入现有团队仓库。' }
    Set-Location $birdRoot
    if (@(git status --porcelain).Count -gt 0) { throw '存在本机修改；请保留，不要reset或clean。' }
    git fetch https://github.com/NoctisBaguette/bird-assistant.git fix/client-delivery-0.4.108-20261211
    if ($LASTEXITCODE -ne 0) { throw '获取源码失败。' }
    git switch --detach FETCH_HEAD
    if ($LASTEXITCODE -ne 0) { throw '切换源码失败。' }
    Set-Location (Join-Path $birdRoot 'miniprogram')
    $birdVersion = node -p "require('./package.json').version"
    if ($LASTEXITCODE -ne 0 -or $birdVersion -ne '0.4.108') { throw '版本应为0.4.108。' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw '依赖安装失败。' }
    foreach ($birdTask in @('setup','verify','preflight')) {
        npm run $birdTask
        if ($LASTEXITCODE -ne 0) { throw "$birdTask 失败。" }
    }
    Write-Host '0.4.108源码检查完成；保留原AppID/原件，尚未Compile真机验收或Upload。'
}
```

成功条件：0.4.108、setup/verify/preflight通过且原件/本机配置保留。下一组真机观察只聚焦：现有视频对应的取景停顿，画面识别开关、本地片段、面板开合、缩放、快门，编码/上传期间关闭/后台/重开，以及明暗/短屏/横屏间距。记录冻结SHA、手机/系统/微信/基础库和停止时诊断；不要宣称全应用或FPS验收已完成。
