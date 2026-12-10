# 客户端 0.4.99 — 识别稳定性与动态高度控件

本轮优先识别，暂缓大范围美化/适配扩展。识别结果、详情、帮助或变焦开合后，按真实内容重新测量工具区与快门区；取消嵌套详情滚动和任意高度上限，只保留一个有界纵向滚动视口，快门独立显示。圆角半透明框包住滚动视口，增加明确“详情/收起”操作；短横屏帮助入口恢复。

当前检测目标优先于旧的丢失预测，重叠的冗余丢失预测不重复覆盖画面，原始轨迹仍保留。没有将候选强行改为确认，也没有隐藏真实丢失。

真实 Ultralytics 8.4.0 CPU 复现：每帧均存在、置信度 0.26 的静止目标，旧适配器仍在第 2–6 帧变成丢失。原设定使用 IoU 0.30 的几何门槛，却又乘置信度，使 IoU × confidence 达不到 0.30。本轮只关闭该额外 confidence fusion，保留检测门槛、权重和框；补测静止/运动、真实丢失、恢复、到期、低分拒绝及既有隔离行为。

**队友现状：**约回滚到 0.4.45 的后端后，识别能力恢复，前端仍是新版。准确部署提交/模型/权重未知。本轮未部署，未替换该有效回滚。请仅按下方隔离补丁流程检查，不要整仓覆盖后端。

核验：私仓 1845、团队 1848 项测试通过；本地后端 1038 通过、3 跳过，覆盖率 90.64%。WCC/WCSC 私仓 81/93、团队 73/85，源码/语法/样式一致性检查通过。六个逻辑窗口、双主题、双版本的 288 个真实 Page 动作状态、2736 次控件可达性检查通过；WebKit 26.5 源投影不代替真机。另复查 13 路由、120 个静态状态，保留侧卡/拖条小尺寸和笔记按钮叠层标记，不宣称全站零问题。

52 次生产客户端 Canvas 编码、104 帧本地 HTTP/WebSocket 真模型回放；52 对前后 JPEG 一致。受控输入下保留的丢失预测 12 → 0，正样本每组八帧均有检测，空白对照不变。鸟种分类关闭；只有三张许可照片的受控平移，不是自然鸟类运动或通用准确率。额外头/身体检测、远小目标、真实线上服务和真机仍待核验。

保留上游 6d12a1f 的鸟声/压缩六文件原字节、0.4.98 最终证据、真实提交祖先、原稿/素材/AppID/配置/许可及字体差异。R1012–R1018；R978/R979/R1011 仍开放，下一项 R1019。12 月 11 日开发就绪、13 日比赛提交，时刻未知。未发起合并、上线、体验版上传或新的用户本机测试。

[核验 JSON](VERIFICATION-0.4.99.json) · [源码截图](design/identification-0.4.99/README.md) · [准确发布回执](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.99.json)。

## 单独检查跟踪补丁，保留有效回滚

先记录并核对正在使用的后端 SHA、模型与权重；这里不猜测实际部署。`docs/patches/0.4.99-bytetrack-iou.patch` 只涉及 `backend/src/bird_vision/tracking.py` 的匹配参数，不包含整仓回滚。已在保留的旧源码上通过 apply-check，实际应用产物与本轮源码逐字节一致。工作区需保留已有改动；若补丁不匹配，停止并按实际版本人工核对，勿强制覆盖。

```bash
git status --short
git rev-parse HEAD
git apply --check docs/patches/0.4.99-bytetrack-iou.patch
```

本轮未在队友服务上执行 `git apply` 或重启。确认版本匹配后可在独立评审分支应用并运行 tracking 测试及相同原图/视频对照，再决定上线。

## 后续选定本机检查点时的评审命令

在团队仓库根目录执行，保留自己的 AppID/配置和素材；本次不要求用户现在运行。

```powershell
$ErrorActionPreference = 'Stop'
Set-Location (git rev-parse --show-toplevel)
if (git status --porcelain) { throw '请先保存已有本地修改；不清理工作区。' }
git fetch https://github.com/NoctisBaguette/bird-assistant.git fix/client-delivery-0.4.99-20261209
if ($LASTEXITCODE -ne 0) { throw 'fetch failed' }
git switch -c review-client-0.4.99 FETCH_HEAD
if ($LASTEXITCODE -ne 0) { throw 'switch failed; keep any existing branch' }
Set-Location miniprogram
if ((Get-Content package.json | ConvertFrom-Json).version -ne '0.4.99') { throw 'Expected 0.4.99' }
npm ci --ignore-scripts
if ($LASTEXITCODE -ne 0) { throw 'install failed' }
npm run verify
if ($LASTEXITCODE -ne 0) { throw 'verification failed' }
```

后续真机重点：长目标列表/详情/帮助开合、上滑至停止而快门始终可用、变焦手势/声音切换、真实帧到达及丢失/恢复，再查字体和 AI 预览/应用/撤销。真机检查不由浏览器结果替代。
