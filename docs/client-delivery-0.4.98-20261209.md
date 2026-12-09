# 客户端 0.4.98 — 核心字体、识别视觉与AI稳定核验

本轮修复手帐混合字形、旧封面缓存沿用、编辑/阅读字体归属、取景框及标签、重复状态文案、变焦点击区域与写作桥接超时。保留原稿、素材、原AppID/配置，以及私仓内置字体/团队远程字体差异。

私仓1,838、团队1,840项测试通过（各新增25）；本地后端1,033通过、3跳过，覆盖率90.57%；聚焦AI/移动视觉134通过。WCC81/73、WCSC93/85。源码/CI/冻结分支/评审的准确状态见主分支 `docs/PUBLICATION-0.4.98.json`，不据此宣称真机或供应商已验收。

真实许可照片回放：68次客户端编码，其中34对JPEG字节一致；34组本地实际CPU检测案例、102帧API/WebSocket。鸟种分类明确关闭。4组远目标漏检、5组额外检测均保留，不能将小样本当作通用准确率。还可从MP4按时间戳提取画面；本轮短片是明确标注的受控照片平移，不冒充自然鸟类视频。

当前编码器与0.4.60一致（仅末尾换行）；本机片段质量过滤前已转发原始帧，源码没有本机“是否有鸟”的模型门槛。截图对应提交及队友本地修改未知，队友暂未定位后端原因，本轮没有盲目回滚识别或其他开发。

视觉覆盖16个状态、8个逻辑窗口、双主题/双版本/两引擎，1,024次源投影执行，附最后HUD聚焦复查。**并非零标记**：R1011保留327x327超小折叠窗口的三种问题状态；小的侧手帐投影、原稿照片区域保留原设计尺寸。R978真机、R979实际打包/上传分析及真实线上AI仍开放。既有48项与全部R历史不删除。

目标：12月11日前开发就绪，13日前比赛提交，具体时刻未知，预留约一天半真机/修补/录屏。发现/规划→采集→人工复核→观察→可编辑手帐→按权限分享交流，是展示主线；恢复/备份是支撑能力，暂缓非必要扩展。课程评分和证据映射见 [核心就绪计划](core-readiness-0.4.98.md)。另一个Agent/UML作业暂不开始。

本次不要求用户本机测试，不执行合并、部署或体验版上传。该分支保留尚未合并的0.4.96/0.4.97真实提交祖先；旧冻结分支及评审保留。

## 可复现检查

在团队仓库根目录：

```powershell
$ErrorActionPreference = 'Stop'
Set-Location (git rev-parse --show-toplevel)
if (git status --porcelain) { throw '请先保存已有本地修改；本命令不清理工作区。' }
git fetch https://github.com/NoctisBaguette/bird-assistant.git fix/client-delivery-0.4.98-20261209
if ($LASTEXITCODE -ne 0) { throw 'fetch failed' }
git switch -c review-client-0.4.98 FETCH_HEAD
if ($LASTEXITCODE -ne 0) { throw 'switch failed; do not overwrite an existing branch' }
Set-Location miniprogram
if ((Get-Content package.json | ConvertFrom-Json).version -ne '0.4.98') { throw 'Expected 0.4.98' }
npm ci --ignore-scripts
if ($LASTEXITCODE -ne 0) { throw 'install failed' }
npm run verify
if ($LASTEXITCODE -ne 0) { throw 'verification failed' }
```

仅在后续选定本机检查点时使用；保留自己的AppID/配置/素材。下一批先验收冷/热字体、取景开合/变焦/暂停、真实AI预览/应用/撤销，再做iPhone/Pura及特殊设备。评审发布不等于合并、上线或Upload。
