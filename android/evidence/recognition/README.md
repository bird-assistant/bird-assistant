# 羽迹 Android 识别迁移验收

基线为交接包指定的 `aae2dbf45cf894768a52f2c83c1b03c921e3a0b4`（0.5.5）。工作分支为 [feat/android-recognition-055](https://github.com/bird-assistant/bird-assistant/tree/feat/android-recognition-055)。使用 `git merge-tree --write-tree main HEAD` 在临时目录核对了 `49e16a57`（0.5.6）的集成结果。两个版本分别构建测试包，使用临时测试签名。未改动主线、版本号、模型权重、服务器或权限。

## 对照小程序检查

| 微信入口或逻辑 | Android 的对应操作 | 验收范围 |
| --- | --- | --- |
| `pages/identify/index.ts` 实时取景和旧帧失效 | 识别 → 实时识别，原生 Camera2 取景 | 单个推理任务。旧回包不进入新会话，按快门立即清空标记。实时提示不写入记录 |
| `services/review-targets.ts` 逐目标确认 | 点击框或编号，选择候选后在记录页点「回到照片核对」继续选另一只 | 确认信息按目标保存，名称去重，选框与界面裁剪分开。支持撤回、查名和待辨认 |
| 照片复核 | 识别 → 拍照识别、相册选图或离线样片 | 使用方向校正的原始输入，按现有上限解码至最长边 1800 像素。手选框以此观察副本为准，不改变原图。最多 3 个自动框，合计最多 6 个目标 |
| 视频素材 | 识别 → 选帧识别 | 仅选本机 60 秒内短视频。拖动时显示实际采样时间，确认当前帧后保留观察照片、时间、时长与旋转信息。源文件不改写，取消不产生帧文件 |
| `encounter/review/index.ts` 复核线索 | 识别 → 鸟鸣选段 → 加入照片对照，或照片复核页点麦克风 | 一次观察对应一张照片或选定帧及一段声音。录音可试听、标注、删除和重新选段。画面与声音各自保留，可以选一项或都不选。正式写入仍需在观察页点保存 |
| `encounter/services/transport.ts` 能力与归属 | `tests/recognition_audio.py` 本机验收 | 正式客户端没有上传音频的通路。也不上传整段视频、不录音、不默认发送相册素材 |

入口接线在 `src/Main.java`、`web/app.js` 和 `web/index.html`。识别样式仅在 `web/recognition.css`。保留原有 `photo / width / height / targets / ranks`，分值表示模型偏好。空列表表示没有可靠候选，`null` 表示分类不可用，`located=false` 表示定位不可用。仍可手动决定是否记录。现有离线鸟种模型覆盖 964 个标签，本轮没有新增模型或测定野外准确率。

## 同素材前后对比

下面两张是 Chromium 自动化截图。统一使用打包的鸳鸯样片、模拟的两个目标和候选，视窗 320 × 568。第二个目标刻意设在右下边缘，用于检查极小选框。原来的待辨认按钮下沿约在第 771 像素，改后在第 560 像素。候选区可独立滚动。

| 0.5.5 基线 | 此分支 |
| --- | --- |
| ![基线双目标](before.png) | ![编号和固定底栏](after.png) |

固定回放对同一个翠鸟框依次输入 0、500、1000、1500、2000 毫秒的结果，第 3 帧为空。原版在 1000 毫秒时框消失一次。本版此时只留淡化轮廓，鸟名马上撤下，1500 毫秒重新定位，2000 毫秒才恢复名称。连续两次漏检清空。一次漏检的缓冲为原采样周期 500 毫秒加 150 毫秒调度余量，且不超过原显示截止时间。这是显示策略，未修改检测分值或类别判断阈值。交叉时多个框同时匹配会撤下名称。仅靠位置与模型结果无法区分完全重合、同种且没有其他检测框的个体。

## 声音服务边界

用独立临时数据库、随机测试配置、内存生成的 3 秒 WAV、真实 FFmpeg 与模拟分类运行本地接口。未调用生产服务。

| 检查 | 实际结果 |
| --- | --- |
| 配对后的安卓会话访问账号 | 200 |
| 同一安卓会话访问 `GET /api/v1/community/encounters/capabilities` | 403，业务服务的安卓授权范围不含此接口 |
| 同一安卓会话访问 `GET` 及 `POST /api/v1/audio/analyses` | 均为 401，音频服务不接受该配对票据 |
| 受支持的测试移动会话获取能力并提交音频 | 200，响应绑定本次素材与账号 |
| 改变文件摘要或账号标识 | 均为 409 |

安卓端保持本机试听模式。确认后在应用私有目录保留完整录音副本及起止毫秒，沿用 48 MiB、5 分钟的素材导入限制，最短选段 250 毫秒。撤回标注、改变片段或删除录音不会修改外部源文件。线上 BirdNET 模型、安卓正式授权和在线推理尚未验收。后续若开通，应先查询能力并核对 `principal_sha256`，明确告知用户并征得上传同意，按服务限制导出所选时段，核验 `client_reference`、上传字节摘要和账号归属。仅本机可保存的长录音不能直接当成在线输入。

## 可重复检查

按 `android/README.md` 配置 JDK、SDK 35、Build Tools 35.0.0、Node、Python 和 Chromium。Python 需有 Playwright、Pillow、NumPy、ai-edge-litert。样片生成另需 FFmpeg 及 FFprobe，含 libx264 和 display_rotation。下列命令从 `android` 运行。

~~~sh
set -e
npm ci --prefix renderer --ignore-scripts
python build.py
mkdir -p .build/test
javac --release 8 -encoding UTF-8 -d .build/test src/Optics.java src/BirdBoxes.java src/LiveTrack.java src/ClipSelection.java tests/OpticsTest.java tests/BirdBoxesTest.java tests/LiveTrackTest.java tests/ClipSelectionTest.java
for suite in Optics BirdBoxes LiveTrack ClipSelection
do
  java -cp .build/test cn.yuji.field.${suite}Test
done
for suite in artifact model recognition recognition_media ui windows field layout studio continuity routes recognition_samples
do
  python tests/$suite.py
done
cd ../backend
PYTHONPATH=src .venv/bin/python ../android/tests/recognition_audio.py
PYTHONPATH=src .venv/bin/python -m pytest -o addopts='' --no-cov -q tests/test_encounter_evidence.py tests/test_android_link.py tests/test_audio_api.py tests/test_audio_decoder.py
~~~

- 纯 Java 回放覆盖 26,460 个测光和旋转用例、框筛选与裁剪、单次和连续漏检、交叉、切换、超时、旧会话、可变帧率和一万次连续请求。APK 实际 LiteRT 测试在 640 和 1800 两档输入核对鸳鸯、普通翠鸟和无鸟荷塘。
- 复核界面覆盖 320 × 568、360 × 696、412 × 850、673 × 791、812 × 375 五档尺寸、深浅色和放大文字。图声测试另覆盖三档，模拟 3.125 秒视频帧和 1.25 至 4.44 秒录音，检查冲突、改选、取消、重载与保存失败。后端四组回归共 108 项通过。
- 0.5.6 临时集成版单独通过 `artifact`、`model`、`recognition`、`recognition_media`、`framing`，包括观察照片展示裁剪与原件保留。没有将此临时集成版本提交到主线。

## 设备复测清单

尚未在真机验证 Camera2、MediaMetadataRetriever 与 MediaPlayer。网页模拟桥和宿主机 FFmpeg 不代表设备表现。使用测试设备，记录设备型号、Android 版本、首帧耗时、漏框次数、残留旧名次数、快门响应、超时与内存情况。

1. 在两版上使用同一静止鸟素材，短暂遮挡，再切换到另一只鸟。重复切换后置镜头、变焦、曝光、点按对焦、旋转 90° 和 180°、切后台返回，随即按快门。关闭实时分析、拒绝相机权限及低内存时分别尝试拍摄、系统相机、相册与样片。
2. 用 `tests/recognition_samples.py` 在 `.build/recognition-samples` 生成本机样片。`switch.mp4` 的 1 秒为鸳鸯，2.5 秒为黑帧，4 秒为普通翠鸟。快速往返拖动并确认，只应保存最后显示的画面。`portrait.mp4` 检查 90° 元数据、比例和框位，`long.mp4` 和 `bad.mp4` 应提示失败。
3. `tone.wav` 用于试听与起止位置检查。拖动两个时间点、循环试听、模拟来电和退后台。`empty.wav` 应失败。取消与失败都应清理临时副本，已保存的引用仍能播放。验证删除、草稿恢复、旧照片与手帐共用、磁盘不足以及相机不可用时的手动记录。
