# 0.4.98 核心验证

> **2026-12-18 · 0.4.127 多来源鸣声：** 客户端 `npm run verify` **2,381 项通过**；WCC 75 WXML / WCSC 88 WXSS 编译通过。开发工具模拟器实测：红翅绿鸠可在 iNaturalist（26.6s）与 Xeno-canto（36.6s）之间切换播放；水鹨三个来源（GBIF / Xeno-canto / iNaturalist，m4a 45.8s）均可选择播放；暂停/继续、浅色/深色主题、无录音「暂未收录」均正常，Console 无错误。目录覆盖 792/798 种，共 1,431 段录音（630 种含跨数据库来源），详见 [GUIDE-AUDIO](docs/GUIDE-AUDIO.md)。

请查团队根目录 `docs/client-delivery-0.4.98-20261209.md`、`docs/VERIFICATION-0.4.98.json` 及视觉证据。字体/识别/AI优先；R1011、R978/R979及真实线上供应商仍开放。本轮不要求用户本机测试。

> **0.4.97当前验证：**私有1,813／团队1,815项客户端测试通过，WCC/WCSC81/93与73/85。[当前验证](../docs/VERIFICATION-0.4.97.json)／[实际源码与参考](../docs/design/recovery-0.4.97/README.md)。下方旧计数保留为历史。真机、真实业务／模型启用仍待验；不表示已请求本地测试。最终提交CI以根docs发布回执为准。

独立目录恢复检查：安装项目依赖后运行`node scripts/check-forum-directory-recovery.mjs`，另需Python、FFmpeg与ffprobe。脚本编译当前服务，运行三个全新进程，并独立核验哈希与媒体解码；使用受控适配器，不代表真机或外部送达验收。原运行／检查命令保留如下。

> 0.4.91：私有1583／团队1585完整客户端检查，新后台920通过／57跳过／88.01%。见[验证](docs/VERIFICATION-0.4.91.json)、[源码复核](docs/VISUAL-INTERACTION-REVIEW-0.4.91.md)及[当前队列](docs/NEXT-STEPS.md)。真机／提供方／托管／合并／Upload分别待验；下面旧快照保留为历史。

2026-12-07 · 0.4.83：客户端 1397 全通过，WCC/WCSC 66/76；后端 843/57、87.79%，最终 CI 见 PR 当前提交。源码投影每版本432场景，真实本地浏览器126场景，最终失败0。[本轮交付](../docs/client-delivery-0.4.83-20261207.md)。未声称真机/已部署网站/真实模型通过。

---

2026-12-04 · 0.4.61 鸟种鸣声：792/807 种有授权录音（Xeno-canto 587、iNaturalist 194、GBIF 11），其余 15 种显示「暂未收录」。`npm run verify` 923 项通过（新增 4 项），WXML 46 / WXSS 56 编译通过；开发者工具浅色/深色实测播放（iNaturalist 26.6 秒、Xeno-canto 43.8 秒），控制台无错误。数据来源与生产域名见 [GUIDE-AUDIO](docs/GUIDE-AUDIO.md)。

---

2026-11-27 · 0.4.13: `npm run verify` 307通过、零失败／跳过；原生Compile、真机和托管服务待验。见[本轮证据](docs/EXPERIENCE-0.4.13.md)。

---

# 本轮验证 / Verification

2026-11-25 · 当前0.4.6：客户端176通过；[本轮验收顺序与边界](docs/ACCEPTANCE-0.4.6.md)。只读ready不等于实际识别通过，新业务排序/出行仍待部署。

2026-11-25 · **当前0.4.5**：[原生交互与照片手帐](docs/NATIVE-AND-QWEN-0.4.5.md) / [English](docs/en/NATIVE-AND-QWEN-0.4.5.md)。按最新反馈修复关闭图标、抽屉透明底条与搜索边界；首次点击使用稳定 marker ID 并立即打开记录。照片翻面显示参数，交流集中在原讨论，来源地名中文化，导入可见卡片与独立识别、姓名头像，以及 Qwen 出行要点卡与照片生成手帐入口已实现。客户端162通过；本地后端468通过/55跳过，85.36%，Ruff通过。实际识别及发帖/回复为P0待验收；音频网络provider、真实照片Qwen、后端部署与个人页验收未被单元测试替代。下文旧检查点均为历史记录。

2026-11-25 · **0.4.3（历史）**：[地图、论坛与相机交互](docs/NATIVE-INTERACTION-0.4.3.md) / [English](docs/en/NATIVE-INTERACTION-0.4.3.md)。单记录圆点到近景才转针；缩放连续刷新、加载中可点标记；较小的浮动列表拖动时收缩并随视野更新，底部渐隐并保留原生署名。论坛加入飞鸟刷新、自有更多工具面板和拍摄信息卡；识别恢复半透明线索页签、上下滑动开合刻度与3.5倍快捷点，保留实际模型链。`npm run verify`140通过。手帐稳定后继续迭代；Qwen、真实发帖/回复与个人页评阅留到后续。后端与依赖未改，真机/SDK问题仍待验收。以下旧检查点保留历史含义。

2026-11-25 · **0.4.2**: [地图记忆、动态搜索与论坛回复](docs/FORUM-AND-SEARCH-0.4.2.md) / [English](docs/en/FORUM-AND-SEARCH-0.4.2.md)。客户端132通过；本地后端469通过/51跳过、覆盖率86.60%。原生设备、共享服务部署与真实Qwen仍待验收。以下旧版说明保留历史含义。

2026-11-24 · **0.4.1**: [地图首页与图片自由变形](docs/MAP-AND-PHOTO-0.4.1.md). 已同步团队 d59be67；客户端114项通过，合并后端461项通过/51项跳过。真实Qwen、Issue23完整观察卡和真机验收仍待完成。下文保留各版本的历史交接说明，以本段及新版说明为当前状态。

2026-11-24 · **0.4.0**: [手帐恢复、版式与Qwen业务接入](docs/JOURNAL-0.4.0.md) / [English](docs/en/JOURNAL-0.4.0.md). 本轮保留c6571c2的视觉/地图/社区接入；完整Issue23观察卡、真实Qwen部署及媒体/真机验收仍待完成。

2026-11-24续：Windows原输出102通过/0失败，但含未清理计时器/不完整wx模拟导致的诊断。现测试页卸载并等待保存完成；失败注入用例捕获/断言预期日志，生产日志保留。本工作区verify102通过且无operation-failed诊断，未据此宣称Windows修订版或原生验收。

以下为历史验证记录。

日期：2026-11-18（Asia/Shanghai）；客户端版本0.2.9。

## 已执行

环境：Linux 6.18.57 x86_64；Node.js 24.22.3；npm 11.9.0；TypeScript 6.0.3；微信API类型5.2.3。

| 检查 | 本轮结果 | 证据边界 |
| --- | --- | --- |
| 导出完整性 | 112个源文件（含46个PNG）逐文件Git blob哈希核对 | 原生运行源/测试/锁定依赖保持源检查点字节；忽略规则另加gallery |
| 资源 | 46个PNG解码/完整性检查，并人工查看资源总览 | 所有资源均为图标/示例插画，不是本轮原生布局或相机测试 |
| 依赖 | npm ci --ignore-scripts成功 | 只有锁定的TypeScript和微信类型开发依赖 |
| 本机配置 | npm run setup成功 | 生成touristappid模板；真实项目配置未提交 |
| 源码/结构 | npm run check通过 | 路由、配置、资源存在、事件处理器、标签平衡及运行时语法 |
| 类型 | npm run typecheck通过 | 使用固定CLI的Node16选项；旧DevTools读取的配置保持兼容 |
| 自动测试 | npm test：73通过、0失败、0跳过 | 纯函数、存储/媒体失败路径、模拟wx控制器、合同测试；不是设备E2E/识别准确率 |
| 发布内容检查 | 无本机配置、环境文件、依赖目录或生成JS；资源和源文件哈希核对 | 测试中的AppID形状值为固定合成夹具，不是项目身份 |

完整入口为 `npm run verify`；本轮直接使用真实恢复的资源文件运行，没有图片存在性替代器。npm提示的新版本/代理配置警告不是测试失败。

## 待验证

本环境未运行微信开发者工具或手机，不宣称本轮微信编译、相机/麦克风、选择器、真实文件跨重启、Canvas、安全区、合法域名、登录、云端和模型已经验收。请按照[接入说明](docs/INTEGRATION-STATUS.md)进行人工走查并附设备、系统/微信/DevTools版本、提交号和实际结果。

新增加的GitHub Actions检查仅覆盖客户端；提交后是否运行成功以PR显示为准。已有后端workflow不在本PR内修复；工作流未启动或平台账户问题不能推断为代码错误。

## English

The exported checkpoint passes source checks, type checking and all 73 automated tests on Node 24.22.3/Linux. All 46 packaged PNGs were restored and validated, and source hashes were checked. npm run verify used the actual files. Tests mainly use pure functions and mocked wx controllers; no native WeChat/phone, live service or model-accuracy acceptance is claimed. Follow the integration checklist and record device/version/commit evidence before marking the client ready.
