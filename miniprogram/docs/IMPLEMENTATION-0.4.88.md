# 0.4.88 格式与实现

portable独立分包，根包仅新增入口；原生require.async异步加载既有工作台服务。格式：8字节ASCII BIRDOR01、uint32小端JSON字节数、原版紧凑UTF8 JSON、64字节元数据SHA256小写ASCII、依序拼接原媒体；总长76+元数据字节+媒体字节。元数据上限524288字节，256KiB块流式核对。封闭字段／原版JSON拒绝歧义、重复键、尾随／截断与逐媒体损坏。SHA只校验一致性，不是作者签名。

仅携带类型／账号／服务哈希／日期／标题正文／匿名标记和有序媒体（类型／名称／扩展名／大小／SHA／宽高时长／拍摄时间／有限历史候选）。不携带凭据、发送／收件目标、待发／回执／已准备媒体、推断绑定、定位上下文或拍摄会话；原始媒体EXIF保留，分享须可信。

媒体草稿最多3项64MiB：照片每份24MiB／52MP，视频16MiB／10.05秒／3840×2160，声音16MiB／60.05秒。相遇最多4照1音，总106MiB；录音10MiB、0秒代表未知，不擅加60秒限制。备份副本每账号20份／128MiB；恢复媒体原件128MiB；既有相遇原件配额128MiB。目录与哈希均有边界，超额／损坏停止且保留旧文件。

实时账号／服务／类型、生命周期与源快照提交前复核。暂存逐项哈希，原生复制有时限及迟到清理；不覆盖不同的规范原件，回执不确定时保留。媒体要求空草稿并建立新讨论目标；portableImport封印保留后续修改与发送状态，可补回缺失精确副本。相遇写入确定导入ID的未绑定历史报告，不覆盖当前草稿；索引中断后同ID重试，20份已满不静默挤掉旧报告。

成组备份发送标记持久化，取消／后台／重启及无回调的Promise拒绝不能解除保留或证明外部送达。仅原生success／fail回调或明确结束发送后的主题核对解除自己的记录。移除只涉及精确自有备份副本，保留草稿／报告／规范原件。旧相遇原件／报告发送新增持久标记；孤立清理和报告删除尊重标记。旧媒体发送复用forum-storage；部分无原生回调的旧流程须重启后在文件管理核对。迟到回调由generation隔离。

独立恢复（Python3.11+）：

```powershell
python scripts/check_originals_bundle.py 'C:\Backups\my-originals.birdoriginals'
python scripts/check_originals_bundle.py 'C:\Backups\my-originals.birdoriginals' --media --extract 'C:\Backups\restored-new'
```

基础仅标准库；--media需Pillow／ffprobe；--extract必须新目录，完整校验后独占写入确定命名原媒体、原版manifest.json、notes.txt和最终verification.json。已有输出不覆盖；后续磁盘写入失败保留无成功回执的部分输出，改用另一新目录重试。工具不恢复账号权限或提交内容。

node scripts/check-originals-roundtrip.mjs使用编译后的生产代码和真实JPEG／WAV／H264，经独立Python解码／提取校验5原件逐字节一致、8损坏在提取前拒绝及已有目录保持；已接入团队CI。原生文件／解码调用为受控shim，不替代微信真机、真实编码器／配额／跨包API验收。后台运行代码未变。
