# 0.4.111：setup 不再覆盖已交付的压缩 PNG

R1129：本机在 0.4.109 出现三项 companion PNG 修改。旧 bundle 的 warbler/notes-tools/field-tools 为 5,221/9,769/22,821 B，Git 中已交付文件为 4,797/8,382/20,189 B；setup 会重新生成旧编码并触发更新保护。

本轮为三个现有 PNG 编码补充校验过的 delivery override；保留历史 manifest/base64，所有来源校验通过后才写入。已有正确文件不写，缺失/损坏/旧编码文件恢复到确切交付字节。三个生产 PNG 与 0.4.110 相同，解码 RGBA、尺寸与颜色配置同旧来源一致；调色板/编码不同，不声称压缩字节或索引扫描行相同。相机逻辑保持 0.4.110，仅显示版本更新。

本地 6 条回归通过，包括真实 Git 工程重复执行 setup 不变脏、私有配置保留、丢失/损坏/旧文件恢复、校验失败无部分写入、旧来源校验、非法元数据/路径及旧 bundle 兼容。0.4.110 对照 4 失败/2 通过，是测试用例数量，不是 4 个独立缺陷。确切交付快照的 Linux/Windows 全套 CI 以主分支回执为准。

[当前计划及命令](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/NEXT-STEPS.md) · [确切回执](https://github.com/NoctisBaguette/bird-assistant/blob/main/docs/PUBLICATION-0.4.111.json) · [草稿PR69](https://github.com/bird-assistant/bird-assistant/pull/69)。保留 AppID/本机配置、原件及此前冻结。已知本机三项生成文件先复制到工程外并验证哈希，再仅恢复这三项；其他修改停止另查。完整 Compile/实际包体、真机流畅度和体验 Upload 待验；R1048/R1095/R1106 及原48项/历史门槛保留。下一 R1130。未合并、部署或 Upload。
