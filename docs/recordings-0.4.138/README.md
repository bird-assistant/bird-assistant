# 羽迹 0.4.138 · 天鹅逐帧刷新与多机型适配

本版供团队联调。上次华为 Pura 70 Pro+ 的两段录屏对应 0.4.135，原问题和时间点保留在[录屏清单](../recordings-0.4.136/README.md)。0.4.138 尚待微信开发者工具重新扫码和真机验收。请保留本机相册原件、手帐和草稿。

![浅色和深色讨论页刷新效果，下面放大同一时刻的动作](Swans.gif)

浅色页面显示黑天鹅，深色页面显示象牙白天鹅。成鹅低头、抬颈，翅羽、尾部和水纹随之变化。两只幼鹅错开动作。三张帧图各有 12 个姿势，成鹅每 960 毫秒一轮，幼鹅每 640 毫秒一轮。全家从右往左游，左右边缘渐隐。松手即发请求，快速响应时仍播放至少一轮成鹅动作。系统减少动态效果时保留静态组合。动图上半部取自同版本讨论页投影，下半部固定各帧位置便于对照。

[绘制与来源](../../miniprogram/design/refresh-04138/README.md) · [图片检查](artwork.json) · [动图及下图来源](sources.json)

## 布局调整

![团队版实际模板投影](Windows.jpg)

- 手帐选页与删除分开，删除按钮有独立的 44 × 44 像素热区。复测首尾页、选中、拖动与缩放。短屏缩小工具栏留白，保留笔宽、柔边滑杆和 AI 整页预览按钮。
- 带音视频的手帐在宽度至少 320、高度至多 640 的窗口中将播放与导出排成两行，整本 PDF 占末行两格。
- 鸟种对比在 320 像素宽窗口可并排看两种，三种仍可横滑。展开时给分隔线留出空间。
- 发帖附件在宽 320 像素时也可每行三张正方形，宽屏限制网格宽度并居中。随手记标题输入框和单行消息的最小高度调至 44 像素。
- 高度不超过 645 像素时隐藏出行顾问顶图，保留生成建议按钮。测试工具中的选点页使用内置底图和选中点，仍需复测微信原生地图与定位。

[展开布局](Fold.jpg) · [团队版布局与动画记录](measurement-summary.json) · [页面清单](../../miniprogram/scripts/routes-04138.json)

## 验证范围

团队分支通过 2,487 项测试。WCC 编译 76 个 WXML，WCSC 编译 89 个 WXSS，源码预检通过。团队版另在 Chromium 下复测 344 × 606、347 × 758、400 × 882 和 792 × 880 四种逻辑窗口，浅色与深色共 112 个布局状态。刷新检查 2,312 个动画时刻，发帖进场检查 112 个时刻，刷新图案中心最大偏移 0 像素。

[离线质量估算](offline-quality.json) 通过 10/11 项。主包估算 1,565,634 字节，距离 1.5 MiB 余 7,230 字节。图片和音频总量仍超过建议值。[源码统计](package-audit.json)与实际微信上传包的计算口径不同。下一次在开发者工具执行 Code Quality → Rescan，保留主包、跨分包脚本、图片音频和无依赖代码四项结果。

## 真机复测顺序

[窗口尺寸与安全区](../../miniprogram/scripts/windows-04135.json) · [机型清单](../../miniprogram/scripts/phone-targets-04138.json)

截至 2026 年 12 月 20 日。优先华为 Pura 70 Pro+，再检查其他华为、苹果和其余机型。下表为复测目标。同一组机型共用多种模拟窗口，各型号实际微信窗口、安全区、胶囊及键盘高度以真机为准。列表中的厂商链接用于核对近期机型。

| 品牌 | 复测目标 | 窗口编号 | 机型来源 |
|---|---|---|---|
| Huawei Pura | Pura 70 Pro+、Pura 70、Pura 70 Pro、Pura 70 Ultra、Pura 80 系列、Pura 90、Pura 90 Pro、Pura 90 Pro Max | pura, hw-cutout, hw-large, hw-wide | [厂商 1](https://consumer.huawei.com/cn/phones/pura90/specs/) · [厂商 2](https://consumer.huawei.com/cn/phones/pura90-pro-max/specs/) |
| Huawei Mate | Mate 60 系列、Mate 70 系列、Mate 80、Mate 80 Pro、Mate 80 Pro Max、Mate 80 RS、Mate 90、Mate 90 Pro、Mate 90 Pro Max、Mate 90 Pro Max 典藏版、Mate 90 RS | hw-mate, hw-cutout, hw-large, hw-wide | [厂商 1](https://consumer.huawei.com/cn/phones/mate80-pro-max/specs/) · [厂商 2](https://consumer.huawei.com/cn/support/content/zh-cn16119533/) · [厂商 3](https://consumer.huawei.com/cn/phones/mate80-rs-ultimate-design/specs/) |
| Huawei nova | nova 12 系列、nova 13 系列、nova 14 系列、nova 15 系列、nova 16 系列 | hw-compact, hw-nova, hw-cutout | [厂商 1](https://consumer.huawei.com/cn/phones/nova15-pro/specs/) · [厂商 2](https://consumer.huawei.com/cn/phones/nova16/) |
| Huawei Mate X | Mate X5、Mate X6、Mate X7、Mate X8 | hw-nova, hw-open, hw-book | [厂商 1](https://consumer.huawei.com/cn/phones/mate-x7/) · [厂商 2](https://consumer.huawei.com/cn/support/content/zh-cn16124806/) |
| Apple iPhone | iPhone 15 系列、iPhone 16 系列、iPhone 16e、iPhone 17、iPhone Air、iPhone 17 Pro、iPhone 17 Pro Max、iPhone 17e、iPhone 18 Pro、iPhone 18 Pro Max | ios-miniwindow, ios-regular, ios-island, ios-pro, ios-plus, ios-max, ios-tall | [厂商 1](https://www.apple.com/iphone/compare/) · [厂商 2](https://support.apple.com/zh-cn/108044) |
| Apple iPhone Duo | iPhone Duo | ios-cover, ios-open | [厂商 1](https://www.apple.com/iphone/compare/) |
| vivo | vivo X100 系列、vivo X200 系列、vivo X300、vivo X300 Pro、vivo X300s、vivo X300 Ultra、vivo X500 系列、vivo S19、vivo S20 | vivo, vivo-compact, hw-wide | [厂商 1](https://www.vivo.com.cn/vivo/param/x300) · [厂商 2](https://www.vivo.com.cn/vivo/param/x500) |
| iQOO | iQOO 12、iQOO 13、iQOO 15、iQOO 16 | vivo, vivo-compact, oppo-tall | [厂商 1](https://www.vivo.com.cn/vivo/param/iqoo15) · [厂商 2](https://www.vivo.com.cn/vivo/param/iqoo16) |
| OPPO | Find X7 系列、Find X8 系列、Find X9s、Find X9、Find X9 Pro、Find X9s Pro、Find X9 Ultra、Find X10 系列、Reno11 系列、Reno12 系列、Reno13 系列、Reno17 系列 | oppo, oppo-tall, vivo-compact | [厂商 1](https://www.oppo.com/cn/smartphones/series-find-x/find-x9/specs/) · [厂商 2](https://www.oppo.com/cn/smartphones/?tab=series-a) · [厂商 3](https://www.oppo.com/en/smartphones/series-find-x/find-x9s/specs/) |
| OnePlus | OnePlus 12、OnePlus 13、OnePlus 15、OnePlus 16 | oneplus, oppo, oppo-tall | [厂商 1](https://www.oneplus.com/cn/oneplus-16-launch) |
| Xiaomi | Xiaomi 14 系列、Xiaomi 15 系列、Xiaomi 17、Xiaomi 17 Pro、Xiaomi 17 Pro Max、Xiaomi 17 Ultra、Xiaomi 18 系列 | xiaomi, xiaomi-dense, hw-wide | [厂商 1](https://www.mi.com/global/support/faq/details/KA-667490/) · [厂商 2](https://www.mi.com/shop/buy/detail?product_id=10050245) · [厂商 3](https://www.mi.com/shop/buy/detail?product_id=21936) |
| REDMI | REDMI K70 系列、REDMI K80 系列、REDMI K90 系列、REDMI Note 13 系列、REDMI Note 14 系列 | redmi, xiaomi-dense | [厂商 1](https://www.mi.com/shop/buy/detail?product_id=22172) |
| HONOR | HONOR Magic6 系列、HONOR Magic7 系列、HONOR Magic8 系列、HONOR Magic9 系列、HONOR 100 系列、HONOR 200 系列 | honor, hw-nova, hw-wide | [厂商 1](https://www.honor.com/cn/phones/honor-magic-series/) |
| Samsung | Galaxy S23 系列、Galaxy S24 系列、Galaxy S25 系列、Galaxy S26 系列、Galaxy A55、Galaxy Z Fold7 | galaxy, hw-large, hw-open, hw-book | [厂商 1](https://www.samsung.com/ca/smartphones/galaxy-s26/) · [厂商 2](https://www.samsung.com/ca/business/smartphones/galaxy-z/galaxy-z-fold7-sm-f966wzkexac/) |

1. 我的 → 设置与缓存，观察进场、返回闪屏与滚动位置。打开本机文件占用，对照文件分类。保留原始数据。
2. 手帐全页状态下轻点选中、拖动、显式放大、平移、回到全页。再切到末页，复查删除热区、画笔、AI 预览与音视频手帐导出。
3. 讨论页分别轻拉后取消、松手刷新、快速重复、切换页面再返回。检查天鹅两端渐隐、回弹、暗色与卡顿。发帖附三张不同来源的素材并调序。
4. 在输入框弹起键盘、折叠展开、切后台再回前台时检查随手记、会话、相机、地图、分享和本地保存。记录微信版本、系统、窗口、安全区和可复现操作。

本轮没有真机帧率、原生画布手势、微信审核或上线结论。安卓打包另行评估。
