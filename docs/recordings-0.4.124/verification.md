# 验证依据与未决项

[12 段总览](README.md) · [验证方法与待办](verification.md) · [手帐装饰实图](artwork.md)

**核查对象**　[团队候选 aaf3ea9](https://github.com/NoctisBaguette/bird-assistant/tree/aaf3ea93f176fe031b0dac2afe02d94eb15ef789) 对比 [0.4.123 基线 23f81b5](https://github.com/NoctisBaguette/bird-assistant/tree/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0)。以下数字来自团队目录，不与其他发行包混算。结果记录于 2026 年 12 月 17 日。

## 已经验证了什么

| 检查 | 结果 | 证据边界 |
|---|---|---|
| 小程序完整自动检查 | 2,312 项通过，失败、取消、跳过均为 0。样式、路由、资源、类型、模板检查通过 | Node.js 24.24.0。WCC 76 份 WXML，WCSC 89 份 WXSS。仍要在微信开发者工具完整编译 |
| 本版专项用例 | 10 个 `*04124.test.cjs` 文件，单独复跑 76 项全部通过 | 包含在 2,312 项中。用例与 R 编号是多对多关系 |
| 后端完整回归 | 1,000 项通过，67 项跳过，本次覆盖率 87.14% | Python 3.12.16。跳过项单列，覆盖率只描述运行到的代码 |
| 后端重点回归 | 34 项通过，含同时间戳分页、网页装饰兼容与出行顾问 | 属于完整套件的子集。[后端分页用例](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/backend/tests/test_message_cursor.py#L7) · [网页图案用例](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/backend/tests/test_book_web.py#L538) · [出行超时用例](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/backend/tests/test_trip_harness.py#L129) · [原始依据用例](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/backend/tests/test_trip_harness.py#L429) |
| 找鸟本地 HTTP | 2 个测试账号，8 次客户端请求、16 次只读能力查询，0 次失败，3 次模拟提供方调用 | [本机联调脚本](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/backend/scripts/test_finder_http.py)使用临时数据库和受控结果。未调用外部模型。[联调用例日志](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/tests/helpers/finder-http-0491.cjs#L19)沿用固定的 0.4.91 标记，实际被测源码见上方提交 |
| 相机与 JPEG | 100 个启动停止循环，300 次启动、300 次停止，停止后保留 0 字节和 0 个活跃监听。8 组 JPEG 输出字节相同，最多并行 1 帧 | 受控回调与主机工作线程，只验证调度、释放与编码一致性。参见 [R1215](03.md#r1215) |
| 视觉结果 | [24 款图案 × 10 种纸面](artwork.md)。客户端和网页在同一浏览器内分别绘制十张网格，各张最大通道差值为 0 | 当前候选另有[明暗及窄屏检查记录](../client-review-0.4.124.md)。受控页面无法替代原生地图层、相机、手机输入法和系统分享 |
| 源码预检 | 40 条路由，主包原始源码 2,042,514 字节，手帐分包 2,027,470 字节 | 本地测试工程使用游客配置，CloudBase 备份关闭。实际上传包大小、AppID、合法域名和登录服务均待核实 |

**专项用例导航**　[相机计时和素材回执](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/tests/camera-controls-04124.test.cjs) · [地图、双图与编辑](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/tests/field-revision-04124.test.cjs) · [找鸟对照与消息分页](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/tests/finder-and-chat-04124.test.cjs) · [装饰、比例与文本输入](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/tests/journal-family-04124.test.cjs) · [预览和区域证据](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/tests/map-continuation-04124.test.cjs) · [选图、封面与候选](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/tests/picker-and-compare-04124.test.cjs) · [拍摄、目标、录音与动效](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/tests/pura-revision-04124.test.cjs) · [失败、隐私、键盘和小窗](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/tests/review-followup-04124.test.cjs) · [分享、输入与来源](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/tests/share-and-composer-04124.test.cjs) · [出行咨询会话](https://github.com/NoctisBaguette/bird-assistant/blob/aaf3ea93f176fe031b0dac2afe02d94eb15ef789/miniprogram/tests/trip-continuity-04124.test.cjs)

## 如何独立复跑

以下命令在新的空闲目录中用 Bash 执行。先固定到这次检查的源码提交，避免直接运行后来已经更新的分支。客户端要求 Node.js ≥ 22.18。后端部分使用独立测试环境及项目测试依赖。不会上传微信版本或调用真实模型。

```bash
set -e
git clone --single-branch --branch fix/client-delivery-0.4.109-20261212 https://github.com/NoctisBaguette/bird-assistant.git bird-review-04124
cd bird-review-04124
git switch --detach aaf3ea93f176fe031b0dac2afe02d94eb15ef789
git log -1 --oneline
git diff --shortstat 23f81b50ed0bfefdba95ff1783e5b1db6c430ac0 HEAD
cd miniprogram
node -p "require('./package.json').version"
npm ci --ignore-scripts
npm run setup
npm run verify
npm run preflight
node --test --test-reporter=tap tests/*04124.test.cjs
```

版本应显示 `0.4.124`。完整客户端和专项检查均应没有失败。继续在同一个终端运行后端检查，保留上一步生成的客户端测试构建。

```bash
cd ../backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -e '.[test]'
export PYTHONPATH=src
python -m pytest -q -o addopts= tests/test_message_cursor.py tests/test_book_web.py::test_all_journal_ornaments_have_readable_files_and_preserve_geometry tests/test_trip_harness.py
python scripts/test_finder_http.py --client-root ../miniprogram
python -m pytest
```

如依赖或操作系统不同，请保留实际的通过、跳过和失败项以及运行环境，避免把已有结果当作新机器的运行结果。

## 走查文档发布后的两项回归

运行文件仍与 `aaf3ea9` 相同。下列更改只涉及自动检查和文档，不能据此关闭实机问题。

| 发现位置 | 原因 | 修改与复核 |
|---|---|---|
| [图像校验](https://github.com/bird-assistant/bird-assistant/actions/runs/49906937525/job/153809213109) | 旧校验使用早期压缩文件的摘要检查新的无损重压结果，也没有区分主包图标与手帐分包 | [保留 56 个旧文件并分组核对](../../miniprogram/docs/design/review-0.4.124/README.md)。后续 GitHub 作业通过该步骤，8 个故意损坏的本地副本均被拒绝 |
| [媒体回归](https://github.com/bird-assistant/bird-assistant/actions/runs/49908601614/job/153815230323) | 后端测试 1,000 项通过，67 项跳过，覆盖率 87.13%。随后的 HTTP 场景要求出现旧措辞「已变化」，实际按操作阶段返回了 409 和账号核对提示 | [R1283](10.md#r1283) 改为核对请求方法、目标、刷新前后的账号、原发送者、409 冲突、提示及原件。3 个测试账号、68 次测试传输，未出现非预期失败，所有原件字节一致 |

上文命令复现的是早先的源码候选。若要复跑这两项增补，请在包含本节的 PR 版本中，从仓库根目录使用已安装后端测试依赖的 Python 环境和已安装客户端依赖的 Node.js 环境。

```bash
python miniprogram/scripts/verify_appearance_art.py
node miniprogram/scripts/media-studio-http.mjs
```

后一项依赖 FFmpeg 与 FFprobe，使用本地测试服务和合成媒体。较早作业的错误日志保留作为定位依据，当前结果以 [PR 的最新检查](https://github.com/bird-assistant/bird-assistant/pull/69/checks) 为准。

## 下一轮华为实机复测

先用华为 Pura 70 Pro+ 做一次连续录屏。按 A–E 标注复现时间，录屏里的操作编号与旧版 01–12 段分别计数。首轮覆盖代表路径，不能据此关闭未执行的条目。已存在的异常观察、手帐、讨论草稿和随手记只读保留。测试使用副本、合成文字和授权测试账号，系统分享可在确认发送前退出。

| 路线 | 对应原段 | 重点操作和观察 |
|---|---|---|
| A　手帐与装饰 | [05](05.md) / [06](06.md) / [07](07.md) | 分两批选图 → 换成 4∶3 纸上故事 → 调整取景 → 在第 2 页试三组装饰、贴边缩放和文字连删 → 换深纸 → 保存、重开、切到第 2 页分享预览并取消 |
| B　识别与媒体 | [03](03.md) / [04](04.md) | 同一路径平移相机 → 开启实时识别 → 目标出入画 → 取样和快门分别复核 → 双目标切换 → 求鉴定草稿退出 → 检查视频停止及录音。涉及话筒时另记系统录屏是否占用麦克风 |
| C　地图与出行 | [01](01.md) / [02](02.md) | 列表定位后连续搜索 → 远近两次准星 → 五个长鸟名 → 拖图后显式换中心 → 分布图和公开对照 → 切换候选色块 → 出行咨询看地图再返回 |
| D　动效与浮窗 | [08](08.md) / [10](10.md) / [11](11.md) / [12](12.md) | 多组标签慢切和快速反向 → 观察边缘 → 明暗主题与减弱动态 → 新建随手记 → 缩放、键盘、吸附、减号、重开。补看恢复说明和备份复选框 |
| E　讨论与消息 | [09](09.md) / [10](10.md) | 观察慢加载 → 中文组词与草稿恢复 → 私信和群聊卡片列表滚至末行 → 长按话筒后取消 → 载入更早记录，核对锚点。测试数据之外不发送消息 |

图鉴参考图、鸣声和授权信息要按第 08 段补测。备份完整性需要在隔离安装中完成导出、导入和恢复。华为首轮稳定后，再用 iPhone 和其他安卓设备复查键盘、相机、地图、权限、分享、前后台和安全区域。

## 仍有明确缺口的 27 项

先列 5 项需要实机或线上依据的问题，再列 22 项部分调整。其余 86 项的设备验收条件仍在各段的「复测」栏。录屏里未覆盖的步骤保留待验。

| 原段与编号 | 进展 | 主题 | 下一条有效证据 |
|---|---|---|---|
| [01 · R1191](01.md#r1191) | 待实机或线上核验 | 近一周显示零条 | 固定中心、边界、时区和采样时间，逐来源比对已入库、满足公开条件且日期在窗口内的行与界面总数。 |
| [01 · R1192](01.md#r1192) | 待实机或线上核验 | 深色底图及原生地点选择器 | 记录有样式和无样式时的底图，再单独进入「地点」并返回。分别标注应用和微信绘制的区域。 |
| [03 · R1215](03.md#r1215) | 待实机或线上核验 | 取景有时不流畅 | 固定场景、光线和移动路径，比较仅预览、开取样、开实时、拍摄中四段。分别记预览跳动、回包间隔和快门响应，再换机复测。 |
| [06 · R1256](06.md#r1256) | 待实机或线上核验 | 移动文字时缩放圆点和视口变化 | 移动并缩放文字，连续撤销与重做两轮。对照图层边框、手柄、画布缩放及页面滚动偏移分别判断。 |
| [06 · R1261](06.md#r1261) | 待实机或线上核验 | 阅读页底部与分享末项的触达 | 从书架与编辑器各进一次分享，滚到底并选第 2 页。检查原图、放大、平移和返回，停在发送前。 |
| [01 · R1193](01.md#r1193) | 部分调整 | 数量已到，预览仍在等 | 快速移到两片区域，分别记下数量、首图和标记出现时间。模拟一次失败，不能显示上一区域记录。 |
| [02 · R1194](02.md#r1194) | 部分调整 | 找鸟两次返回服务错误 | 在获准的测试环境分别让能力查询和搜索失败，记录阶段及状态码。保留目标和中心，公开对照仍可操作。 |
| [02 · R1200](02.md#r1200) | 部分调整 | 多种目标需要同一区域逐鸟比较 | 用三鸟样例切换优先和全覆盖，再试单鸟、稀疏和受保护数据。无资料时说明缺口，不外推精确位置或遇见率。 |
| [02 · R1205](02.md#r1205) | 部分调整 | 展开停靠点后可能指向另一只鸟 | 点第二站的不同鸟，再展开长说明并看小时预报。不能跳站，短说明不出现空操作，天气与记录依据分开。 |
| [03 · R1207](03.md#r1207) | 部分调整 | 已显示模型，候选区却空白 | 检测到一只鸟后保留该帧，首次进入和退出重进都应看到相同目标及候选，无需再请求才能显示已有结果。 |
| [03 · R1209](03.md#r1209) | 部分调整 | 取景副本被当作快门原图 | 同景留下四种来源，比较复核、重开与导出时的尺寸和标注。有条件时在隔离样本上比对快门原始字节。 |
| [03 · R1210](03.md#r1210) | 部分调整 | 丢弃取样后错误保证原图已保存 | 分别在未拍照、成功、写入中断后丢弃取样。对照回执和实际可读文件，重复重试不得多存。 |
| [03 · R1214](03.md#r1214) | 部分调整 | 目标靠边时标签消失或框越界 | 把目标移过四边及展开面板，移出再移回。确认框受限、预测可辨，恢复后身份正确。 |
| [04 · R1225](04.md#r1225) | 部分调整 | 较早的待鉴定观察在三处没有照片 | 保留该观察，不再反复导出或覆盖。用可丢弃副本分别测试完好、缺失和解码失败。核对提示与 R1243 的相册回执相互独立。 |
| [04 · R1228](04.md#r1228) | 部分调整 | 重识别时旧分数可能挂到新结果下 | 用双鸟副本重识别，对照新结果、快门线索、手工选择、回执、鸟种册和草稿。调换目标顺序，旧分数必须可追溯。 |
| [04 · R1233](04.md#r1233) | 部分调整 | 单张导入指令与控件不符 | 同一张照片先单独导入，再分批添加。核对可见控件、移出范围、等待和完成结果，不应提示点不存在的操作。 |
| [04 · R1234](04.md#r1234) | 部分调整 | 不同模型的数字不可直接比较 | 在同一照片切两只鸟，核对模型名和原分值。不要把 0.44 显示成 44% 的鉴定正确率，也不自动采用。 |
| [04 · R1235](04.md#r1235) | 部分调整 | 候选缩略图的形状和边缘 | 用宽、竖和靠边目标图轮流切换。框尺寸一致，鸟体不拉伸，打开大图仍能检查原始边界。 |
| [04 · R1237](04.md#r1237) | 部分调整 | 中英文鸟名与测量含义 | 从中英文入口核对 ID、测量单位、署名和区域精度。不得捏造取值区间或推算私有地点。 |
| [04 · R1238](04.md#r1238) | 部分调整 | 时间滚轮末项和长表单操作 | 分别滚至第一项和最后一项，收起键盘，快速切日期再确认。所见值与保存值一致，末尾操作可触达。 |
| [04 · R1241](04.md#r1241) | 部分调整 | 个人页统计和重复图标 | 逐个点三项统计核对明细，用只有自定义名称的记录交叉检查。观察常用菜单能否通过图标区分。 |
| [05 · R1244](05.md#r1244) | 部分调整 | 空白观察仍能点加号 | 只读查看已有条目，另用不可读副本验证加号不可用。恢复可读后重试，其他已选照片顺序不变。 |
| [05 · R1248](05.md#r1248) | 部分调整 | 来源栏和编辑工具切换生硬 | 先慢切观察、示例和相册，再快切编辑工具。中断后高亮与内容一致，不影响样式预览。 |
| [06 · R1252](06.md#r1252) | 部分调整 | 编辑工具挤到画布提示上 | 连续滚到各组末尾再换页签，检查提示、当前工具和操作区都可见，滚面板不误动画布。 |
| [07 · R1267](07.md#r1267) | 部分调整 | 阅读箭头偏心和字体就绪 | 冷开第 1 页后快速翻至第 2 页，再打开原图缩放平移。比较加载前后字体、箭头和返回位置。 |
| [08 · R1272](08.md#r1272) | 部分调整 | 中贼鸥参考图长时间等待后失败 | 在慢响应下取消、换种、重试。分别记录加载、错误和成功状态，核对授权来源，不能显示上一种的图片。 |
| [10 · R1283](10.md#r1283) | 部分调整 | 可发送附件和已发列表都失败 | 在授权测试会话分别验证未配置、无权限、超时和成功。核对出错阶段及重试路径，不公开消息内容。 |

## 配套发布依赖

1. **消息历史**　客户端与私信、群聊接口共同支持复合游标和 `hasMore`。联调时核对成员可见范围、入群时间、屏蔽状态及实际滚动位置。
2. **手帐分享**　先同步网页阅读器、图案文件和服务端校验。使用副本验证新旧稿、无网重试、冷启动、笔迹与字体，再检查分享接收端。
3. **找鸟与出行**　核对已部署的区县、生境、能力检查、网页请求和规划返回字段。配置、账号、限流、外部来源及数据新鲜度分别核验。真实账号和接口凭据不写入仓库。
4. **原件与备份**　原图诊断不修改文件。不能用清缓存、删观察或覆盖手帐来验证恢复。恢复测试使用隔离存储中的已知清单。
5. **交付状态**　开发者工具完整编译、包体分析、预览、体验版上传、合并与后端部署各自提供凭据。当前记录只覆盖已注明的源码、受控验证和原版走查。

## 后续记录格式

后续复测沿用原编号。一项可有多条不同平台结果。没有执行的步骤保留「未测」，偶发失败记录复现次数和总次数，提交只含脱敏信息。

| 编号 | 版本及提交 | 设备、系统、微信与基础库 | 主题及输入条件 | 复测段和时间 | 操作与期望 | 实际结果和次数 | 结论及后续 |
|---|---|---|---|---|---|---|---|
| 待填写 | — | — | — | — | — | — | 未测 |

[返回总览](README.md) · [团队 PR #69](https://github.com/bird-assistant/bird-assistant/pull/69)
