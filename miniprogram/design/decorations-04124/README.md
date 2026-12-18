# 蕨叶装饰素材 · 0.4.124

> 本页保留第一轮单张蕨叶试作记录。最终交付为[整套 24 款](../field-journal-04124/README.md)，其中蕨叶为 389 × 416 px，现用路径为 `miniprogram/journal/assets/decorations/fern.png`。下方尺寸和路径仅适用于当时的试作。

以原有 91×98 透明蕨叶为参考，使用 OpenAI 图像生成工具制作新素材。保留卷曲幼叶、弧形茎与羽状叶片；新图未声称来自外部摄影或第三方作品。

- 原始生成稿：`fern-master.png`，保留透明度，位于小程序包体之外
- 运行素材：`miniprogram/assets/decorations/fern.png`，234×256，5,890 字节，带透明度的索引 PNG
- 打包：ImageMagick，256×256 内等比缩放、无抖动、六色调色板；生成后未改变图像内容
- 沿用原有文件名，避免已存手帐装饰失效；不改写既有元素的尺寸、旋转与比例锁定
- 待在华为 Pura 70 Pro+ 上检查大小显示、明暗主题、阅读及 PNG/PDF 导出；这是位图质量改进，不代表无限放大

另有 35 个既有 PNG 仅重压 IDAT 数据：非 IDAT 块、尺寸、调色板、解码扫描行和 RGBA 像素均逐一相等。完整证明见 `design/png-packaging-04124.json`。
