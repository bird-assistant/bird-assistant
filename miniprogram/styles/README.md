# 运行样式生成

manifest.json列出的样式应编辑authoring/中的可读作者稿，再运行npm run styles:build，并提交作者稿及生成WXSS；其他样式仍直接在miniprogram/中编辑。npm run verify检查生成结果是否过期。

固定clean-css5.3.3配置禁用规则合并、颜色／零单位及URL重定位，原位保护带引号及晚出现的import。生成前后逐字核对非空白token、引号内容与顺序（末尾可选分号除外）；保留特殊许可注释。作者稿放在运行包外，不压缩美术／字体、不处理用户原件。真实开发者工具Compile、真机及上传包体积仍需独立验收。
