# 鸟种鸣声资料（0.4.127+ 多来源）

鸟种资料页在「收藏」左侧提供鸣声按钮：有授权录音时可直接播放/暂停。同一鸟种在多个数据库都有录音时，按钮下方会显示「选择播放源」，可切换 Xeno-canto／iNaturalist 等来源；没有可靠来源时显示「暂未收录」，不会用其他鸟种或合成音替代。

## 数据来源与覆盖

| 来源 | 说明 | 许可 |
| --- | --- | --- |
| [Xeno-canto](https://xeno-canto.org/)（旧主录音来自 Wikimedia Commons 镜像；新增来源经 GBIF Xeno-canto 数据集 `b1047888-ae52-4179-9dd5-5448ea342a24`） | 按学名匹配，保留录音者、许可与来源页 | 以文件页标注的 CC 许可为准 |
| [iNaturalist](https://www.inaturalist.org/)（经 GBIF iNaturalist 数据集 `50c9509d-22c7-4a22-a47d-8c48425ef4a7`） | 研究级观察录音；保留录音者、许可与来源页 | CC0 / CC BY / CC BY-SA / CC BY-NC / CC BY-NC-SA 等 |
| [GBIF](https://www.gbif.org/) | 旧版目录中未能细分来源的 11 条主录音保留原标签 | CC 许可 |

- 目录按 `guide_gallery.json` 收录的公开鸟种生成，键为 AviList/Avibase 的 `species_id`。
- 覆盖 **792 / 798 种**（另 6 种无授权录音，显示「暂未收录」）；共 **1,431 段**录音。
  - **630 种**可在多个数据库间选择播放源：621 种提供 Xeno-canto 与 iNaturalist，9 种另保留 GBIF 旧主录音（共 3 个来源）；其余 162 种仅有单一来源。
  - 每个数据库保留 1 段（优先 MP3/M4A，其次 WAV），每个物种最多提供 3 个不同来源的播放选项。
  - 原 0.4.127 的 792 条主录音保持为第一段，新增来源作为 `GUIDE_AUDIO_EXTRA` 追加，确保既有目录与署名不变。
- 只保留 `https` 直链和可确认的 CC/CC0 许可；无法确认来源或许可的条目不写入，界面显示「暂未收录」。
- 仅在线播放原始录音，不做剪辑或再分发；带 ND 的录音按原样播放并保留署名。
- 生成结果：[guide-audio-catalog.ts](../miniprogram/field/services/guide-audio-catalog.ts)（`GUIDE_AUDIO` 主录音 + `GUIDE_AUDIO_EXTRA` 备选录音）。

## 重新生成

```bash
cd miniprogram
npm run build:audio
```

脚本读取 `backend/config/catalog/avilist_v2026_cn.csv` 与 `guide_gallery.json`，按 GBIF 分类学键分别查询 Xeno-canto 与 iNaturalist 数据集，并为每个来源选择 1 段录音。请遵守接口访问频率限制；脚本已内置退避等待与有限并发。离线 JSON 也可通过 `node scripts/build-guide-audio.mjs --input-json <json> --out <ts>` 重新压缩，输入条目可以是单条录音对象或录音数组。

## 界面与交互

- 有录音：按钮显示「鸣声」→「播放中」，再次点击暂停/继续；离开页面、切后台或进入其他页面会停止播放。
- 进度行显示「已收录 N 段 · 当前时间 / 总时长」。
- `N > 1` 时显示「选择播放源」胶囊按钮；同一数据库多于一段时以 `Xeno-canto 1`／`Xeno-canto 2` 区分。点击其他来源会立即切换到该录音并播放；再次点击当前来源则暂停/继续。
- 来源行随当前选中录音更新为「鸣声 · 来源 · 录音者 · 许可」，点击可复制来源页地址，便于核对许可。
- 无录音：按钮显示「暂未收录」，点击提示「该鸟种暂未收录鸣声」。
- 浅色/深色主题均使用主题变量；选中来源胶囊与播放态在深色主题使用浅绿强调色与深色文字。

## 生产域名

小程序正式版需要把以下音频域名加入「downloadFile 合法域名」（InnerAudioContext 同样受合法域名校验）：

- `https://upload.wikimedia.org`
- `https://xeno-canto.org`
- `https://static.inaturalist.org`

本地开发者工具未配置域名时，可在项目设置中临时关闭「校验合法域名」，仅用于本机验收。
