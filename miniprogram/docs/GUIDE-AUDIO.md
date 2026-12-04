# 鸟种鸣声资料（0.4.61+）

鸟种资料页在「收藏」左侧新增鸣声按钮：有授权录音时可直接播放/暂停，并显示录音者与许可；没有可靠来源时显示「暂未收录」，不会用其他鸟种或合成音替代。

## 数据来源与覆盖

| 来源 | 说明 | 许可 |
| --- | --- | --- |
| [Xeno-canto](https://xeno-canto.org/)（经 Wikimedia Commons `Category:Xeno-canto` 镜像） | 优先使用；按学名匹配，保留 Commons 文件页、录音者与许可 | 以文件页标注的 CC 许可为准 |
| [GBIF](https://www.gbif.org/)（聚合 Xeno-canto 与 iNaturalist 录音） | Commons 无可用文件时，按 GBIF 分类学键查询 `mediaType=Sound`；保留录音者与来源页 | CC0 / CC BY / CC BY-SA / CC BY-NC / CC BY-NC-SA / CC BY-ND / CC BY-NC-ND |

- 目录按 `guide_gallery.json` 收录的公开鸟种生成，键为 AviList/Avibase 的 `species_id`。
- 只保留 `https` 直链和可确认的 CC/CC0 许可；无法确认来源或许可的条目不写入，界面显示「暂未收录」。
- 仅在线播放原始录音，不做剪辑或再分发；带 ND 的录音按原样播放并保留署名。
- 非微信可播放格式不采用；优先 MP3/M4A，其次 WAV。
- 生成结果：[guide-audio-catalog.ts](../miniprogram/field/services/guide-audio-catalog.ts)。

## 重新生成

```bash
cd miniprogram
npm run build:audio
```

脚本读取 `backend/config/catalog/avilist_v2026_cn.csv` 与 `guide_gallery.json`，查询 Wikimedia Commons 与 GBIF。请遵守两个站点的访问频率限制；脚本已内置退避等待与有限并发。

## 生产域名

小程序正式版需要把以下音频域名加入「downloadFile 合法域名」（InnerAudioContext 同样受合法域名校验）：

- `https://upload.wikimedia.org`
- `https://xeno-canto.org`
- `https://static.inaturalist.org`

本地开发者工具未配置域名时，可在项目设置中临时关闭「校验合法域名」，仅用于本机验收。

## 验收要点

- 有录音：按钮显示「鸣声」→「播放中」，再次点击停止；离开页面、切后台或进入其他页面会停止播放。
- 无录音：按钮显示「暂未收录」，点击提示「该鸟种暂未收录鸣声」。
- 浅色/深色主题均使用主题变量；播放态在深色主题使用浅绿强调色与深色文字。
- 鸣声来源行可点击复制来源页地址，便于核对许可。
