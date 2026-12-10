# 0.4.100 运动回放方法与来源

素材为 DAVIS 2017 trainval 480p：blackswan 50帧、flamingo 80帧、mallard-water 80帧、mallard-fly 70帧。[官方下载](https://davischallenge.org/davis2017/code.html)；[官网数据集元信息](https://github.com/davisvideochallenge/davisvideochallenge.github.io/blob/master/index.html)声明 CC BY-NC 4.0。署名 Perazzi 等（CVPR 2016）、Pont-Tuset 等（arXiv:1704.00675，2017）。仅作非商业研究诊断，不随小程序打包；外部下载原始帧与标注，保留哈希及少量证据截图。

共111个输入（81自然、30合成），以最长边480／720产生222张客户端JPEG。自然视频按数据集帧步长5／12抽样；原始时间戳未知，不能据此推断鸟的真实飞行速度。独立黑天鹅合成对照分别将亮度降至0.25、整图缩至四分之一嵌入画布，或将序列第3／4帧替换为空画面；标注与像素同步变换。

编译后生产 LiveVision 的RGBA→Canvas JPEG→multipart路径进入真实本地 FastAPI POST 和 WebSocket；鸟种分类关闭。YOLO11n权重 SHA-256：`0ebbc80d4a7680d14987a577cd21342b65ecfd94632bd9a8da63ae6417644ee1`，Ultralytics 8.4.0，CPU。每帧原始检测还进入保留的0.4.99适配器作离线同检测对照。最终客户端222对JPEG逐字节一致；请求时间／编号变化不作像素差异。

前景掩码转成框，按IoU≥0.30贪心一对一匹配。这不是DAVIS分割评分或穷尽的检测精确率／召回率：背景鸟未全量标注，未匹配检测不能自动归为误检。当前框数量与身份变化分别统计；身份变化3→15不作为改进声明。

在团队源码分支中，按现有文档安装CPU后端／客户端依赖及独立Playwright模块后复现：

```bash
python backend/scripts/fetch_bird_motion_diagnostics.py --out /tmp/bird-davis
python backend/scripts/build_bird_motion_cases.py --source /tmp/bird-davis --out /tmp/bird-motion-cases
npm --prefix miniprogram run setup
npm --prefix miniprogram run verify
# Set BIRD_PLAYWRIGHT_MODULE to the installed Playwright module if not on Node's module path.
BIRD_REPLAY_ENGINE=webkit node miniprogram/scripts/replay-identification-0498.mjs --cases /tmp/bird-motion-cases/manifest.json --out /tmp/bird-motion-wire
git show b315538b3772052760f307dfd704c88d608273fa:backend/src/bird_vision/tracking.py > /tmp/bird-tracking-0499.py
python backend/scripts/evaluate_bird_motion.py --manifest /tmp/bird-motion-wire/manifest.json --weights /path/to/yolo11n.pt --before /tmp/bird-tracking-0499.py --out /tmp/bird-motion-results.json
```

源码对比图用生产 LiveVision 事件解析器、同一0.4.100 UI和相同JPEG像素，分别显示记录的0.4.99／0.4.100本地后端响应。对应工具为 `prepare-motion-render-04100.cjs`、`review-identification-0499.cjs`，参数包括 `BIRD_CAPTURE_MODEL_FRAME`、`BIRD_CAPTURE_MODEL_ONLY`、`BIRD_LAYOUT_CAMERA_PHOTO`。这是浏览器源投影，不是原生相机录像或线上鸟种服务。

仍开放：mallard-water步长12／480第72帧有高分匹配检测但没有输出框；mallard-fly步长5第55帧在两尺寸都漏检，第65帧／720仅低分检测且无输出框。R1026继续追踪。
