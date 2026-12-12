# 0.4.110：取景原始帧与Windows检查

同学称最新体验仍卡、Gemini改版更流畅；具体版本/补丁未提供，未比较或合并。Windows日志确认0.4.109切换及配置保留，但停在styles:check，不代表Compile/Upload完成。

R1125：CRLF复现相同44处过期标记；仅读取/比较时统一换行，真实CSS编辑仍报错且不重写文件。R1126：识别关闭时本地片段仍接收连续RGBA；实际识别页改为取样间隙停止原生帧监听。R1127：单监听器、迟到错误/重复回执、4秒期限、拍照/录像阻塞及关闭清理。H1128：真实Git克隆夹具持久设置autocrlf。

请求取样频率：本地快速约1Hz/等候2Hz/快门后5Hz，在线取帧约4Hz；不等于真机预览FPS。保留在线尺寸/.90、本地384px/.72、原图快门、片段窗口、模型/阈值、后端和美术。未反复挂载/暂停相机组件，未加实验Worker/API。在线轮询可能增加约250ms调度等待，反复启停的机型成本仍待验。停止诊断paced/maxGapMs包含主动取样间隔，不能当预览FPS。

断线前21条新增断言、完整私有2,106/团队2,109及WCC/WCSC82/95和74/87通过。较早19条旧版对照15失败/4通过，不是15个独立缺陷；最终21条旧版重跑日志未恢复。工作区重启后从GitHub保留代码，按确切交付提交重新跑Linux/Windows CI，并在verify内加入100轮受控采集压力；恢复的适配器用已有自制16px JPEG。源码增加3,099B，团队原始主包预计2,096,463B；实际Upload体积/真机流畅和温升开放。

[确切源码/CI回执](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.110.json) · [草稿PR69](https://github.com/bird-assistant/bird-assistant/pull/69)。本轮加fix/client-delivery-0.4.110-20261212别名，PR69原分支继续跟进；原0.4.109冻结保留。AppID/配置、原件、队友代码/后端、原48项/历史保留。R1048及全应用其余审查开放；下一R1129。暂定12月12日13:00北京时间截止，关键真机检查通过后尽早给队友体验版；未代为合并、部署或Upload。

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $birdRoot = git rev-parse --show-toplevel
    if ($LASTEXITCODE -ne 0) { throw '先进入现有团队仓库。' }
    Set-Location $birdRoot
    if (@(git status --porcelain).Count -gt 0) { throw '保留本机修改，不要reset/clean。' }
    git fetch https://github.com/NoctisBaguette/bird-assistant.git fix/client-delivery-0.4.110-20261212
    if ($LASTEXITCODE -ne 0) { throw '获取源码失败。' }
    git switch --detach FETCH_HEAD
    if ($LASTEXITCODE -ne 0) { throw '切换失败。' }
    Set-Location (Join-Path $birdRoot 'miniprogram')
    if ((node -p "require('./package.json').version") -ne '0.4.110' -or $LASTEXITCODE -ne 0) { throw '应为0.4.110。' }
    npm ci
    if ($LASTEXITCODE -ne 0) { throw '安装失败。' }
    foreach ($birdTask in @('setup','verify','preflight')) { npm run $birdTask; if ($LASTEXITCODE -ne 0) { throw "$birdTask 失败。" } }
    Write-Host '源码检查完成；保留AppID/原件，继续Compile及关键真机检查；尚未Upload。'
}
```

成功条件：0.4.110及setup/verify/preflight通过、原配置/原件保留。下一批先平移取景识别关/开，快门/片段/长按录像和关闭/后台重开，留意取样错误并记录版本及停止诊断；再核对自有图音视频导入播放、观察/手帐保存重开、小副本恢复。通过后Upload0.4.110并设置体验版本，记录实际结果。
