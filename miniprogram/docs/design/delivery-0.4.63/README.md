# 0.4.63 源码评阅

这些图片是实际 WXML/WXSS、已有授权素材与受控测试数据的 Chromium 投影；不是 iPhone/微信真机、真实相机识别、真实模型输出或帧率测量。安全区/状态栏采用明确的七种窗口样例。没有使用私人聊天截图或原片。

![首页资料库入口与窄屏](home-board.png)
![两个方向的果冻形变抽样](library-board.png)
![照片恢复与手帐收录](continuity-board.png)
![设置入口、分页及地图说明](workflows-board.png)

[7秒源码动效回放](library-selectors-source-replay.mp4) · [动效说明](motion.json) · [532例审计](browser/audit.json) · [最终收录样式56例](browser/audit-collections-final.json) · [说明弹窗14例](browser/audit-dialogs.json) · [验证记录](verification.json) · [源码哈希清单](source-manifest.json)。

MP4执行实际420 ms弹簧函数与CSS关键帧，保留圆角并快速反向，采集322帧；名录内容保持静止以同时显示两条轨道，无 App Service 收尾定时器。采集帧数不能当作真机FPS。532例覆盖38状态、7种窗口、明暗两主题，实施的审计0失败；最终收录56例替换相应结果。额外14例执行生产「怎么看」处理器并渲染真实主题弹窗，检查标题与边界。滚动后的分页/设置和320px首页已人工检查。

复现先在小程序目录运行 `npm ci`、`npm run setup`、`npm run verify`，外部具备 Playwright/Chromium 后运行 `node scripts/review-delivery-0463.mjs` 和 `node scripts/capture-library-0463.mjs`。可通过 `BIRD_PLAYWRIGHT_MODULE`、`BIRD_CHROMIUM` 或 `BIRD_CHROMIUM_MODULE` 指定 QA 工具；没有增加运行时依赖。当前使用临时 Chromium158.0.8127.0。`BIRD_DELIVERY_HELP=1` 配合源码投影器的 finderDensity 状态可生成生产处理器的说明弹窗。

完整变更、边界和真机批次见[团队交付说明](../../../../docs/client-delivery-0.4.63-20261204.md)。真机流畅度、文件恢复、双账号访问、线上AI、后端部署与Upload仍待验收。

## 合并团队新提交

最终基于 `2a1013fd61fdcd4daf81d3b404a6a309b65c0abd`，保留已合并的0.4.62、鸣声目录/播放和地图样式修正。最终971项私有/973项团队测试通过；[额外42例鸣声控件审计](browser/audit-audio.json)检查可播/播放中/未收录状态，未请求或播放远程声音。

![团队鸣声控件源码投影](audio-board.png)
