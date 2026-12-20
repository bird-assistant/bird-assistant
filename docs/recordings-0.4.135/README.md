# 羽迹 0.4.135 多窗口适配与四图手帐复测

本次提交接续 [0.4.134 录屏复盘](../recordings-0.4.134/README.md)。在协作分支保留 [c4e9198](https://github.com/NoctisBaguette/bird-assistant/commit/c4e91989d7ae961a0fdc1a0f9e09bce125c11272) 作为源码回退点，分支名为 `checkpoint/pura-70-pro-plus-0.4.134`。两段真机录屏均早于这两次修改，尚需在华为 Pura 70 Pro+ 验收。当前 [PR #73](https://github.com/bird-assistant/bird-assistant/pull/73) 包含之前的业务服务改动。0.4.135 对后端补充受控接口测试并整理代码格式，业务逻辑沿用 0.4.134。合并、部署、体验版上传和验收分别记录。

## 录屏问题和本轮复测

| 片段 | 修改与验收动作 |
|---|---|
| 一 03:18、03:24 | 四图建议被拒。录屏无法判断具体字段。返回格式错误或服务端拒绝后，原稿和选图保留，滚动到失败信息与反馈编号。点“保留所选照片，简化排版重试”后才再次请求。改选或改写要求时清除旧重试状态。全部取消后按钮显示“请先选择照片”并禁用。在 320 像素宽窗口确认四张图同排，全选和取消全选保留 44 像素触区。 |
| 一 03:57、04:48 | 放大并选中元素后，从标题旁的平移按钮拖到两端。检查纸面不会被按钮盖住，选中元素在文档内的位置不变。窗口切换时丢弃旧拖动。切换页面、装饰、画笔，观察笔迹和暗色画布边缘，再撤销、保存、重开。 |
| 一 05:18–08:28 | 对照横版、方形手帐在书架、阅读、分享、导出时的比例和字体。滑动阈值沿用原值。阅读首帧预留媒体播放多出的一行，过期测量结果不得覆盖新窗口。试带音视频和普通两本，检查整本 PDF 的下沿。 |
| 一 08:28 至二 04:23 | 用“阅读”打开收录，用独立删除按钮取消操作。深色下拉讨论，看三只鸟的出场和退场。新建帖子，展开两本手帐，选页后折叠并滚到底，添加按钮应固定。保存草稿后重开，无需发布。 |
| 二 05:25、05:46 | 用实拍图混合手帐页、单独手帐页各测一次。新写正文应保留画面细节和不确定性，避免复述图片编号和手帐页码。确认用户原文未被自动改写。 |
| 补充适配 | 短窗口把咨询记录放在标题旁，起点保留在“更改”旁。缩短题图和间距，保留按钮高度。宽度至少 640 且可用高度至少 270 像素时，手帐编辑改为左右两栏。书架保持独立布局规则。 |

下图上排为 0.4.134，下排为 0.4.135。按列查看四图选择、笔宽和柔边、带媒体的阅读页。393 × 852 窗口的底部安全边界是 818 像素。旧版普通书和含媒体的 PDF 按钮下沿为 833.4 和 885.4 像素，调整后均为 805.4。

![修改前后](journal-comparison-04135.jpg)

## 检查范围

按 2023 年起常见手机的可用窗口组织场景。尺寸是逻辑像素，状态栏、底部手势区、键盘采用测试参数，品牌仅标识复测分组。使用 Chromium 158、Playwright 1.62.1、已编译页面逻辑、源模板、样式和项目字体。地图、相机、键盘、微信胶囊及下拉动效的停帧均为模拟。请用微信核对触摸、输入法、导出、实际帧率和冷启动资源下载。

| 分组 | 窗口 | 浅色和深色合计 |
|---|---|---:|
| 华为 | 320 × 660、360 × 780、384 × 832、400 × 882、432 × 930、690 × 780 | 780 |
| iPhone | 375 × 812、390 × 844、393 × 852、402 × 874、430 × 932、440 × 956 | 780 |
| vivo、OPPO、小米、Redmi、一加、Galaxy | 360 × 800、412 × 915、393 × 873、392 × 851、450 × 1000、384 × 824 | 780 |
| 补充短屏、分屏、折叠屏等 | 18 个额外组合，覆盖宽度 640、674、712、760、792 像素等 | 540 |

18 个常规窗口各测 62 个状态和 3 个滚动终点，另 18 个补充窗口各测 12 个状态和 3 个滚动终点，两种主题共 2,664 个初始画面和 216 个滚动终点。补充检查首次发现 10 个浅色窗口的出行按钮被截断。修正后 2,880 个画面均通过各自检查项。按最小距离统计，生成、柔边、媒体 PDF、出行、重试分别在手势区上方 5.7、6、12.6、22.4、24.3 像素。另模拟 64 个按压状态，核对按压前尺寸、中心命中和图标边界。

[窗口和控件测量](measurements.csv) · [逐帧文件名与 SHA-256](frames.csv) · [对照图来源及校验值](boards.json) · [按压检查](pressed.csv) · [窗口配置](../../miniprogram/scripts/windows-04135.json)

表中留空表示该项未纳入对应场景。仓库保存对照图和记录，完整画面可在本地重跑。

### 华为及折叠屏

第一组对应画笔、受控失败提示、选页列表底部和相机占位图。第二组上排为初始位置，下排为滚动终点。320 × 660 窗口列表在浅色滚动 302 像素，在暗色滚动 303 像素，添加按钮均移动 0 像素。690 × 780 窗口的编辑画布可用区域为 297 × 532。

![华为暗色预览](pura-04135.jpg)
![小屏首屏和滚动终点](compact-04135.jpg)
![折叠屏双栏](unfolded-04135.jpg)

### 其余窗口与地图

![苹果窗口](ios-04135.jpg)
![安卓窗口](android-04135.jpg)
![鸟讯和观察面板的展开与收起](map-04135.jpg)

### WebKit 与动效复核

使用 WebKit 26.5 复核六种苹果手机窗口，浅色、深色各测 62 个初始画面和 3 个滚动终点，共 780 个画面。画笔柔边、整本 PDF、生成整页预览和生成出行建议距离底部手势区的最小间距分别为 6、12.6、16.7 和 25.9 逻辑像素。选书列表滚动到底时添加按钮未移位。空白区域表示模拟键盘占位，仍需在微信真机复测。

[测量表](webkit-measurements.csv) · [逐图摘要](webkit-frames.csv) · [拼图来源](webkit-board.json) · [动效采样](motion.csv)

![文字工具、重试、随手记、地图、选页和识别](webkit-04135.jpg)

另外在 Chromium 四种窗口及 WebKit 一种窗口中按原有动画时序采样，两种主题共 500 个时刻。三只燕子分别向左移动超过 84 逻辑像素，各采样时刻至少有一只可见。发帖内容和操作栏在 260 毫秒内同步进入。开启减少动态效果后，保留一只静止燕子，发帖时不滑入。表内燕子坐标相对飞行区域，发帖控件相对窗口。下拉区域由测试程序模拟，原生下拉手势和流畅程度仍需真机确认。

[打包修订的 Windows 检查](https://github.com/bird-assistant/bird-assistant/actions/runs/50609391277/job/156162051438)实测主包 2,022,227 字节，手帐分包 1,921,752 字节。[后端检查](https://github.com/bird-assistant/bird-assistant/actions/runs/50609391283/job/156162051313)通过 1,060 项，跳过 67 项，覆盖率 87.35%。新增复测工具放在小程序外。原 Chromium 拼图沿用[采集时的脚本](https://github.com/NoctisBaguette/bird-assistant/commit/96fc62be764cd969f0ba589580623c96b93eda2b)摘要。加入本机显示信息复测后，十种窗口中抽检的 240 个画面测量值均与之前相同。

## 本地复现

小程序目录先安装项目依赖，完成编译后再运行投影。浏览器测试另外提供 Node 可解析的 Playwright，必要时用 `BIRD_CHROMIUM` 指向 Chromium。可用 `WINDOWS` 以英文逗号分隔窗口编号分批执行。

```sh
npm run setup
npm run verify
npm run preflight
node scripts/check-journal-geometry.cjs
node scripts/check-journal-storage.cjs
node scripts/review-windows-04135.cjs
WINDOW_SET=stress node scripts/review-windows-04135.cjs
```

团队小程序通过 2,460 项测试。WCC 编译 75 份模板，WCSC 编译 88 份样式。云函数另通过 4 项测试。主包和手帐分包原始文件分别为 2,009,796 和 1,916,582 字节。实际包体以微信开发者工具预览为准，检查网络字体、纸张在首次下载和再次打开时是否一致。

初版主包距离项目上限只余 519 字节，Windows 检出时换行符增长导致超限。下拉刷新中的燕子最大显示为 22 × 24。现用 Sharp 将原有 380 × 416 手帐燕子按比例缩至 88 × 96，采用 96 色索引 PNG，关闭抖动。主包减少 21,301 字节，手帐原图不变。已重绘受影响的 36 个画面并更新摘要。按 CRLF 换行估算，主包 2,022,227 字节，手帐分包 1,921,752 字节，均低于 2,031,616 字节的上限。新增测试检查这两项。日志测试仅对临时根目录解析真实路径，仍拒绝目录联接。纸张校验使用原有凭证逐项核对分包内的文件。

几何检查通过 1,170 页与 2,160 个提案。书架切换 300 次，注入 81 次额度失败，创建并释放 162 个临时文件，同时最多 5 个，最终留存 0。真机从 21 文件 34.49 MiB 增至 28 文件 51.76 MiB。四份原稿、两份帖子草稿附件、一份纸张及日志增长与差额相符。成品仍为 3.69 MiB，手帐缩略图为零。保留原稿与草稿，继续观察有无重复和长时间增长。

在已安装 Playwright 和 WebKit 的环境里用以下命令复测。可以设置 `BIRD_WEBKIT` 指向浏览器程序。命令从小程序项目目录的 POSIX 终端运行。

```sh
BIRD_ENGINE=webkit WINDOWS=ios-miniwindow,ios-regular,ios-island,ios-pro,ios-plus,ios-max node scripts/review-windows-04135.cjs
export BIRD_REVIEW_DIR="$PWD/.test-output/motion" WINDOWS=hw-compact,pura,hw-open,xiaomi
KEEP_HTML=1 SCENES=flock,compose node scripts/review-windows-04135.cjs
node scripts/review-motion-04135.cjs
export BIRD_REVIEW_DIR="$PWD/.test-output/motion-wk" WINDOWS=ios-island BIRD_ENGINE=webkit
KEEP_HTML=1 SCENES=flock,compose node scripts/review-windows-04135.cjs
node scripts/review-motion-04135.cjs
unset BIRD_REVIEW_DIR WINDOWS BIRD_ENGINE
```

### 根据真机显示信息复测

在“我的 → 羽迹指南针 → 显示有问题？”中点“复制适配信息”。如需复现窗口，在开发机剪贴板中放入该报告。完成编译并配置 Playwright 后，在小程序项目目录的 PowerShell 中运行以下命令。

```powershell
Get-Clipboard -Raw | node .\scripts\review-windows-04135.cjs --display-stdin
```

脚本从标准输入读取单份 `bird-display-v1` 报告。仅提取布局数值，用固定目录名 `local-window`，不把设备品牌、型号写入文件。报告没有键盘高度和胶囊坐标，键盘暂按窗口高度的 39% 模拟，实测后可用 `BIRD_IME` 指定。胶囊按顶栏高度推算。本轮用两份模拟报告分别测试 130 个画面，覆盖 12 像素窗口偏移与 107 像素顶栏。尚无本版真机报告，不能据此判定字体缩放、键盘及机型验收通过。

## 业务服务

在后端目录执行下列命令。受控测试 127 项通过，有一条 pytest 依赖弃用警告。另用本地接口跑编译后的小程序，微信登录和模型响应由测试控制。第一次故意返回不属于所选照片的第三个图注编号。原稿保留，用户重试后再次核对四张合成图的编号、颜色和顺序。采用前不改原稿，采用后得到封面及四张对应内页，临时副本剩余零份。

```sh
PYTHONPATH=src python -m pytest -o addopts='' -q tests/test_writing.py tests/test_journal_assist.py tests/test_qwen_contract_04127.py tests/test_integration_04127.py
PYTHONPATH=src python scripts/test_ai_http.py --client-root ../miniprogram
```

公开探测中视觉和社区返回 200，写作和找鸟未登录返回 401。按[现有部署与回退流程](../recordings-0.4.127/README.md#服务器上线与回退)核对服务，保留原配置和上版镜像。登录后检查 `GET /api/v1/journal/capabilities` 的 `writingPolicyVersion` 是否为 7。只用获准上传的测试图复测真实模型。遇到失败，用时间和反馈编号对照后端拒绝阶段，避免转发令牌、照片和正文。

## 图片来源

手帐例图使用 Didgeman、Drsssuresh1961、moonzigg 的 CC0 图片，按界面比例缩放和裁切，详见[图源与许可](../../miniprogram/miniprogram/services/calendar-photo-catalog.ts)。识别界面裁切了 [Julian Herzog 拍摄的喜鹊](https://commons.wikimedia.org/wiki/File:Eurasian_Magpie_Pica_Pica_Brackley_2025_01.jpg)，许可为 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，见[原图记录](../../miniprogram/tests/fixtures/core-0498/README.md)。
