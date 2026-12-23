# 羽迹 · 0.4.150 微信开发者工具构建

在仓库的 `miniprogram/` 目录使用 Node 24。日常开发保留 TypeScript 源码和本地图像。真机预览使用下面生成的独立目录，每次选择一个不存在的输出路径。

```sh
npm ci --ignore-scripts
npm run setup
npm run verify
npm run build:wechat -- .test-output/preview
```

1. 先将 `preview/public/ui-…/` 原样复制到业务服务器的 `/srv/bird-journal-assets/v1/` 下。保留旧版本目录和字体。检查 `preview/report.json` 中的 HTTPS 地址能读取图片，并确认业务域名在小程序下载白名单内。
2. 备份微信工程的 `miniprogram/`，用 `preview/miniprogram/` 整目录替换它。保留工程根目录的 AppID 和私有配置。不要把 `compiled/` 和 `public/` 复制进代码包。后续修改和重新构建在仓库源码中进行。
3. 构建检查主包 1.5 MiB、各分包 2 MiB、媒体合计 200 KiB，并校验动态头像、手帐素材和原生模板。实际上传大小由微信工具测量。首次加载头像、封面、贴纸和部分插图需要联网，导航图标、取景示例及纸张缩略图仍在包内。

---

# 羽迹 · 0.4.135 多窗口适配与手帐重试

[录屏复测、样张、测量与部署核对](../docs/recordings-0.4.135/README.md)

保留 0.4.134 源码回退点。小程序本地通过 2,460 项测试，Chromium 检查 36 种窗口的 2,880 个画面，WebKit 另测 6 种窗口的 780 个画面。待开发者工具预览、真机复测与线上策略 7 核验。

---

# 羽迹 · 0.4.134 华为源码回退点

[两段录屏逐项复盘、画面与后端部署说明](../docs/recordings-0.4.134/README.md)

小程序通过 2,453 项测试，后端写作通过 83 项受控测试。待微信预览、真机验收与策略 7 上线。

---

# 羽迹 · 0.4.133 手帐、讨论写作与本机文件

[四段华为录屏逐项复盘、36 张排版样例及服务端复测步骤](../docs/recordings-0.4.133/README.md)

上轮首页底部间距已在华为录屏中确认。团队小程序包通过 2,447 项测试，写作相关后端通过 82 项测试。新版尚待微信预览、真机复测与写作服务部署。

---

# 羽迹 · 0.4.132 首页面板间距

[四态对照、静置写入与真机复测](../docs/recordings-0.4.132/README.md)

0.4.131 已生成微信预览二维码。0.4.132 团队包通过 2,432 项测试，真机复测待完成。

---

# 羽迹 · 0.4.131 微信预览与存储修订

[截图分析、包体对照与复核步骤](../docs/recordings-0.4.131/README.md)

团队包通过 2,428 项测试。微信实际预览、长时间静置与华为真机仍待复核。

---

# 羽迹 · 0.4.130 手帐排版候选版

[一至四图、长文与复测步骤](../docs/recordings-0.4.130/README.md) · [上旧下新对照](../docs/recordings-0.4.130/comparison-130.jpg) · [首轮 12 段录屏与 113 项问题](../docs/recordings-0.4.124/README.md)

新增副标题和分图笔记，按照片数量与比例调整主次和标题位置。团队包通过 2,420 项测试。微信实际包体、真机显示和线上写作仍需验收。

---

# 羽迹 · 0.4.129 候选版评审

[三段录屏逐项复现与复测](../docs/recordings-0.4.129/README.md) · [九种起始排版](../docs/recordings-0.4.129/layouts.jpg) · [整页采用与画笔](../docs/recordings-0.4.129/review.jpg) · [首轮华为 12 段、113 项记录](../docs/recordings-0.4.124/README.md)

书架改用临时封面，文件空间不足时尝试在内存生成小图。同步修正画笔偏移、底部采用整页设计、图文布局、重复跳转和日历目录探测。团队小程序 2,406 项、业务端相关 88 项测试通过。真机存储、消息页切换、实际包体和写作策略 5 部署仍待复核。

# 羽迹 · 0.4.124 候选版评审

**[0.4.123 → 0.4.124 · 华为实机走查与修订对照](../docs/recordings-0.4.124/README.md)**　｜　[全部装饰实图](../docs/recordings-0.4.124/artwork.md) · [验证方法与待办](../docs/recordings-0.4.124/verification.md) · [团队草稿 #69](https://github.com/bird-assistant/bird-assistant/pull/69)

2026 年 12 月 17 日。按原时间线整理 12 段、113 项反馈。86 项已调整源码，22 项部分调整，5 项待实机或线上核验。团队候选 [aaf3ea9](https://github.com/NoctisBaguette/bird-assistant/commit/aaf3ea93f176fe031b0dac2afe02d94eb15ef789) 客户端 2,312 项通过，后端 1,000 项通过、67 项跳过。候选版华为复测、合并、部署及体验版上传仍待完成。

[本轮变更记录](../docs/client-review-0.4.124.md) · [仅看两版源码差异](https://github.com/NoctisBaguette/bird-assistant/compare/23f81b50ed0bfefdba95ff1783e5b1db6c430ac0...aaf3ea93f176fe031b0dac2afe02d94eb15ef789)

以下保留此前各轮的交付说明与项目文档。

---

# 0.4.107：媒体与共享控件交互审查

[当前计划](docs/NEXT-STEPS.md) · [本轮交付](docs/DELIVERY-0.4.107.md) · [源码截图](docs/design/review-0.4.107/README.md) · [准确源码/CI回执](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.107.json)。新增64条断言，团队2,032条测试通过。全应用、真机和部署验收仍有开放项；main只更新文档。

---

# 0.4.106客户端源码检查点

跨页面操作含义、图标、选中态与原件预览已修复。客户端1,968项测试通过；真机、上传包和真实服务验收仍开放。[本轮交付](../docs/client-delivery-0.4.106-20261211.md) · [后续命令](../docs/next-steps-0.4.106.md)。

---

# 0.4.105：素材与AI生命周期复核

6组额外源码修复；团队1,962项客户端测试通过。[交付与边界](../docs/client-delivery-0.4.105-20261211.md) · [截图／视频](../docs/design/review-0.4.105/README.md) · [下一步](../docs/next-steps-0.4.105.md)。真机移动相机与真实部署／供应商、逐设备及导入视频识别仍开放。

---

# 0.4.104源码与复核检查点

独立找出并修复11处额外产品问题；团队1,932项客户端测试通过。[交付](../docs/client-delivery-0.4.104-20261211.md) · [截图／视频](../docs/design/review-0.4.104/README.md) · [下一步](../docs/next-steps-0.4.104.md)。真机移动相机、逐设备兼容及真实部署／识别质量仍开放。无自动合并、部署或Upload。

---

# 0.4.98 客户端核心稳定核验

源代码修订；合并、部署、真机和真实供应商验收分别管理。已保留小目标漏检、额外检测及超小折叠窗口问题。 [当前交接](../docs/core-readiness-0.4.98.md).

# 羽迹客户端 0.4.97

素材管理目录恢复、手帐搜索／删页热区和包体余量检查点；保留整本H5、可编辑原稿同步、媒体、相遇、Finder与五Tab。账号／目录保护、旧目录字节归档与中断继续已实现；不等同真机、真实模型、托管部署或送达验收。

[当前交接](../docs/DEV-STATE.md) · [源码／参考图](../docs/design/recovery-0.4.97/README.md) · [验证](../docs/VERIFICATION-0.4.97.json) · [精确发布／CI](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.97.json)。保留本地AppID／私有配置、原件和字体变体。未请求本地测试，未自动合并或Upload。

[安装、运行与检查命令](TESTING.md)。
