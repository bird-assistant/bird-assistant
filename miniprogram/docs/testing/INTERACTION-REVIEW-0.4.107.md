# 全应用交互审查队列

# 0.4.107：按功能区推进交互审查

本轮修复媒体播放器、两种媒体草稿、原件恢复入口、随手记拖动/缩放和主题弹窗的已复现问题。全应用审查仍在继续，不代表全部交互或真机验收通过。

- 清点40条注册路由、74个模板、1,836个交互定义、2,132个事件绑定；包含条件子页、重复列表、原生滚动/媒体控件及组件返回/关闭等事件。数量是待审队列，不是通过数。
- 播放器拒绝旧音频/视频事件、后台或卸载后的播放；同步播放失败、停止抛错时仍释放上下文。视频节点按会话更新，真机需继续观察恢复播放及闪烁。
- 媒体工作台及旧媒体帖按素材路径校验移动/移除，连续点击不会删到下一份附件；后台表单、存储恢复、随手记等入口不再接收排队操作。原件保留。
- 工作台卡片明确留白，长文件名保留末尾及扩展名；音频/播放/暂停复用已交付的透明栅格图标。
- 第二根手指、视图重置、后台中断会取消随手记拖动/缩放；旧弹窗按钮或输入不能作用到下一弹窗。
- 新增64条断言，修复前分阶段复现47条失败断言（不等于47个独立缺陷）；私有2,029条/团队2,032条测试通过。模板编译私有82/95、团队74/87通过。
- 真实本地HTTP/SQLite与生产客户端完成116次请求、三个测试账号、48并发公开附件清单读取；覆盖帖子/回复/私信/群聊、回执丢失重试、离群/屏蔽/撤回及原件逐字节核验。自制JPEG、6秒立体声WAV、4秒运动H.264/AAC用于流程及完整解码，未调用外部模型，不作为识鸟精度证据。
- 1,000次输入的数据量2,326,500→17,893字节，附件重绘1,000→0；1,000次播放切换的2,000个虚拟上下文全部释放。600,000次WXS移动事件仅1,200次起止桥接调用，逐帧桥接为零。以上为宿主/虚拟环境证据，不是微信真机FPS或温升验收。
- 22状态×3逻辑窗口×2主题共132份当前源码投影；每个窗口单独执行生产控制器的布局方法，初版默认高度问题记为H1105，不冒充产品修复。

[交互定义及状态数据](testing/interaction-review-0.4.107.csv) · [精确检查](VERIFICATION-0.4.107.json) · [源码截图](design/review-0.4.107/README.md) · [源码/PR/CI回执](PUBLICATION-0.4.107.json)。

后续顺序：完成共享控件/随手记 → 手帐编辑/阅读/导出 → 讨论/消息/群聊 → 地图/资料库/行程 → 识别 → 个人页/备份/同步/维护。每区分别审视觉、正常/边界、失败/中断、压力、性能、真机，不用通过测试总数替代交互质量判断。R1095/R1106及既有真机、部署、模型、导入视频识别任务继续开放。原48项及所有历史编号保留，下一编号R1107。

已通过自有fork将源码交付现有PR67，未合并、未部署、未上传体验版。上游PR标题更新曾被自动审批拒绝，本轮不重试；以本交付页和提交SHA为准。保留AppID、本机原件及其他成员代码。


## 模板清单

| 模板 | 交互定义 | 状态 |
| --- | ---: | --- |
| `calendar-art/index` | 0 | 待逐状态验收 |
| `components/app-header/index` | 2 | 待逐状态验收 |
| `components/art-icon/index` | 0 | 待逐状态验收 |
| `components/avatar-crop/index` | 9 | 待逐状态验收 |
| `components/bird-crop/index` | 0 | 待逐状态验收 |
| `components/book-link/index` | 1 | 待逐状态验收 |
| `components/chat-dictation/index` | 6 | 待逐状态验收 |
| `components/choice-sheet/index` | 7 | 待逐状态验收 |
| `components/color-picker/index` | 14 | 待逐状态验收 |
| `components/date-calendar/index` | 13 | 待逐状态验收 |
| `components/field-map/index` | 44 | 待逐状态验收 |
| `components/field-overlay/index` | 21 | 待逐状态验收 |
| `components/group-avatar/index` | 0 | 待逐状态验收 |
| `components/guide-card/index` | 15 | 待逐状态验收 |
| `components/journal-background/index` | 0 | 待逐状态验收 |
| `components/journal-ink/index` | 1 | 待逐状态验收 |
| `components/map-inspector/index` | 12 | 待逐状态验收 |
| `components/photo-card/index` | 4 | 待逐状态验收 |
| `components/photo-editor/index` | 2 | 待逐状态验收 |
| `components/profile-avatar/index` | 0 | 待逐状态验收 |
| `components/profile-cover/index` | 2 | 待逐状态验收 |
| `components/profile-works/index` | 1 | 待逐状态验收 |
| `components/species-search/index` | 8 | 待逐状态验收 |
| `components/speech-note/index` | 6 | 待逐状态验收 |
| `components/time-sheet/index` | 8 | 待逐状态验收 |
| `components/walkthrough-overlay/index` | 12 | 待逐状态验收 |
| `custom-tab-bar/index` | 1 | 待逐状态验收 |
| `encounter/repair/index` | 13 | 待逐状态验收 |
| `encounter/review/index` | 31 | 待逐状态验收 |
| `field/backup/index` | 14 | 待逐状态验收 |
| `field/capture-recovery/index` | 8 | 待逐状态验收 |
| `field/cloud-vault/index` | 5 | 待逐状态验收 |
| `field/compare/index` | 7 | 待逐状态验收 |
| `field/components/bird-finder/index` | 30 | 待逐状态验收 |
| `field/components/finder-insight/index` | 22 | 待逐状态验收 |
| `field/components/post-clip-player/index` | 5 | 待逐状态验收 |
| `field/daily-quiz/index` | 5 | 待逐状态验收 |
| `field/help/index` | 15 | 待逐状态验收 |
| `field/hub/index` | 156 | 待逐状态验收 |
| `field/media-studio/index` | 28 | 待逐状态验收 |
| `field/nearby/index` | 4 | 待逐状态验收 |
| `field/note-ai/index` | 14 | 待逐状态验收 |
| `field/notes/index` | 47 | 待逐状态验收 |
| `field/picker/index` | 6 | 待逐状态验收 |
| `field/post-clip/index` | 57 | 待逐状态验收 |
| `field/social/index` | 154 | 待逐状态验收 |
| `field/studio/index` | 23 | 待逐状态验收 |
| `field/trip/index` | 2 | 待逐状态验收 |
| `journal/assistant/index` | 41 | 待逐状态验收 |
| `journal/collection/index` | 13 | 待逐状态验收 |
| `journal/discussion/index` | 21 | 待逐状态验收 |
| `journal/editor/index` | 271 | 待逐状态验收 |
| `journal/library-backup/index` | 14 | 待逐状态验收 |
| `journal/media-player/index` | 7 | 待逐状态验收 |
| `journal/mixer/index` | 20 | 待逐状态验收 |
| `journal/movie-panel/index` | 13 | 待逐状态验收 |
| `journal/network/index` | 27 | 待逐状态验收 |
| `journal/page-view/index` | 2 | 待逐状态验收 |
| `journal/reader/index` | 15 | 待逐状态验收 |
| `journal/received/index` | 50 | 待逐状态验收 |
| `journal/repair/index` | 9 | 待逐状态验收 |
| `journal/shared/index` | 8 | 待逐状态验收 |
| `journal/storage/index` | 31 | 待逐状态验收 |
| `journal/sync/index` | 17 | 待逐状态验收 |
| `journal/web/index` | 10 | 待逐状态验收 |
| `maintenance/forum/index` | 11 | 待逐状态验收 |
| `pages/community/index` | 74 | 待逐状态验收 |
| `pages/home/index` | 27 | 待逐状态验收 |
| `pages/identify/index` | 107 | 待逐状态验收 |
| `pages/journal/index` | 50 | 待逐状态验收 |
| `pages/profile/index` | 75 | 待逐状态验收 |
| `paper-art-a/index` | 0 | 待逐状态验收 |
| `paper-art-b/index` | 0 | 待逐状态验收 |
| `paper-art-c/index` | 0 | 待逐状态验收 |
| `personal/appearance/index` | 17 | 待逐状态验收 |
| `portable/transfer/index` | 18 | 待逐状态验收 |
| `travel/trip/index` | 53 | 待逐状态验收 |
| `typography/index` | 0 | 待逐状态验收 |
| `typography-brush/index` | 0 | 待逐状态验收 |
| `typography-cursive/index` | 0 | 待逐状态验收 |
| `typography-hand/index` | 0 | 待逐状态验收 |
| `typography-running/index` | 0 | 待逐状态验收 |
