# 羽迹 0.4.115 · 手帐手势与识别控制

[更新命令与持续集成](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/NEXT-STEPS.md) · [手帐手势](VERIFICATION-0.4.115.jpg) · [变焦对照](COMPARE-0.4.115.jpg) · [讨论与日历](COMMUNITY-0.4.115.jpg) · [测量记录](VERIFICATION-0.4.115.json)

## 交互变更与复测范围

- R1147 手帐压缩圆点上下留白，保留点击范围。云层覆盖标题和工具区，在封面最靠上的一角接触羽化边缘前达到完全显示。请尝试慢速上划、反向拖回和快速松手。
- R1148 长按下划后，删除确认期间保持封面隐藏。取消或失败时原封面淡入，删除成功后从相邻一侧滑入下一本，保留三秒恢复入口。用临时手帐验证末本、空书架和连续恢复。
- R1149 将关闭手势限制在面板标题与把手，列表独立滚动，预览顶部留出 14 像素。分别从书架按钮、长按和编辑器进入，检查触底后背景保持静止。
- R1150 讨论栏与首帖间隔调整为 12 像素。私信筛选使用与讨论栏一致的拉伸和回收时序，恢复日历和签到卡片的半透明效果，单独增强文字对比度。
- R1151 竖屏下将变焦和线索入口并排固定在快门上方。详细面板互斥，展开时保留录音状态。短屏和分栏仍可滚动。检查单倍率、快速变焦、横竖切换与录像。
- R1152 减少重复传送刻度列表和确认回写，快速模式按快门后停止本地候选帧编码并丢弃迟到结果。等候模式保留前后片段，空闲时取消无效计时更新。没有降低原图分辨率或调整识别模型。

## 验证结果与限制

客户端本地 2,201 项测试通过。编译 75 个 WXML 与 88 个 WXSS。12 个逻辑窗口、44 个状态、两套主题共 1,056 次浏览器投影，选定检查均通过。48 组触摸滚动检查覆盖手帐两种分享入口、触底与回滚。四种竖屏尺寸和两套主题下，五种相机状态的快门中心和尺寸保持一致，检查了两侧封面滑入和筛选条动画。图像来自相同设计的示例内容，真实微信手势、帧率、识别效果与设备覆盖仍需验证。

受控测试中，480 次变焦移动的更新负载从 486,376 字节降至 7,334 字节，原生请求仍为 152 次。模拟 60 秒，在第 5 秒拍照时，快速模式本地写入从 60 次降至 5 次。等候模式空闲时仍有 118 次写入，计时更新从 240 次降至 0 次。独立 JPEG 压力测试用 384 × 288 合成像素和项目编码器连续模拟五分钟，19 次触发均选出了前后帧。压缩帧峰值 2,233,404 字节，清空后为零。4 MiB 只限制压缩回放数据，整机内存、相机缓冲、工作线程开销、功耗和温度需另测。iOS 关闭实时识别并休眠时只提供拍照后采样。

主包原始文件为 2,029,897 字节，图片音频合计 2,548,037 字节。继续检查微信开发者工具的主包大小、跨分包工具、媒体和未依赖文件。保留团队已有资源差异及 iOS 取景回退。本轮仅更新客户端候选，未合并、上传或部署。

## 复现

先完成安装与验证。在客户端目录下用 Bash 执行以下命令。测试环境需 Playwright 1.62.1、Chromium 与本地测试字体。可用 CHROMIUM 指定浏览器路径。camera-work 脚本可接收已编译的 0.4.114 工程路径以对比基线。

```bash
set -eu
export BIRD_LAYOUT_PROFILES="$PWD/docs/testing/windows-04115.json"
export BIRD_LAYOUT_STATES="$(node -p "require(process.env.BIRD_LAYOUT_PROFILES).states.join(',')")"
export BIRD_LAYOUT_CAMERA_PHOTO="$(node -p "require('url').pathToFileURL('miniprogram/assets/samples/live-scene.png').href")"
export BIRD_LAYOUT_ALERTS=unread BIRD_LAYOUT_CAPSULE=1 BIRD_LAYOUT_FONTS_READY=1 BIRD_LAYOUT_ROUTE_MANIFEST=1
export BIRD_LAYOUT_FONT_DIR="$PWD/.test-output/window-fonts"
for theme in light dark
do
  export BIRD_LAYOUT_THEME="$theme" BIRD_LAYOUT_OUT="$PWD/.test-output/windows-$theme"
  node scripts/review-phone-layouts.mjs --delivery-0498
  PROBE_PAGES=3 TOUCH_PROBE=1 node docs/testing/window-04115.cjs "$BIRD_LAYOUT_OUT"
done
node docs/testing/swipes-04115.cjs .test-output/windows-light .test-output/windows-dark
node docs/testing/motion-04115.cjs .test-output/windows-light .test-output/windows-dark
node scripts/camera-work-04115.cjs
node docs/testing/replay-04115.cjs
node scripts/package-audit-04113.cjs
```
