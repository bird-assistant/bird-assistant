# 0.4.109生产源码视图

![生产源码检查视图](source-overview.jpg)

这是生产WXML/WXSS、字体及编译控制器的WebKit投影，原生桥接受控，不是真机截图或手机性能验收。包含初始、实际滚动末端、按压样式、真实处理函数产生的颜色拖动终点和日期边界变化；地图搜索含实际宿主。选择12份展示，全部128状态/384捕获变体可由脚本重现。[映射与哈希](screenshots.json)保留精确来源。文字和控件容器的独立审查发现长选项溢出、搜索关闭按钮裁切与日历多余空白；修复后受检命中/溢出标记为零。组件单独展示不包含宿主页留白，语音转写文字是测试状态，不证明提供方调用成功。

本目录压缩证据含全部状态审计、完整检查/预检日志、故意对旧0.4.108执行的失败回归、相机分配/JPEG哈希、压力计数、PNG无损证明和录屏数值节奏。未公开同学原录屏、房间或屏幕画面；具体版本未知、录屏早于0.4.108发布且实时识别关闭。录屏节奏不是原生FPS。

复现：完成setup/编译后运行scripts/review-shared-04109.cjs（需WebKit Playwright路径）、scripts/shared-pressure-04109.cjs、scripts/camera-allocation-04109.mjs（需自有测试图和Playwright）。不要同时编译和读取同一个.test-build。新旧对照需将BIRD_CAMERA_BEFORE或BIRD_SHARED_BEFORE_SOURCE指向独立保存的0.4.108源码。现有美术继续使用原来源/许可；10张PNG只重压IDAT，解码RGBA、扫描行和附加块完全不变。

CI另检查串联PNG证明；故意修改像素并伪造新版字节哈希仍被拒绝。见asset-integrity-regression.json与png-idat-proof.json。
