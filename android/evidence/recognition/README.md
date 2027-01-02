# 羽迹 Android 识别迁移验收

基线为交接包指定的 `aae2dbf45cf894768a52f2c83c1b03c921e3a0b4`（0.5.5）。工作分支为 [feat/android-recognition-055](https://github.com/bird-assistant/bird-assistant/tree/feat/android-recognition-055)。未改动主线、版本号（`0.5.5` / `versionCode=14`）、离线模型权重或权限清单（仍仅含定位、网络、相机 4 项，未申请录音权限）。

## 对照小程序检查

| 微信入口或逻辑 | Android 的对应操作 | 验收范围 |
| --- | --- | --- |
| `pages/identify/index.ts` 实时取景和旧帧失效 | 识别 → 实时识别，原生 Camera2 取景 | 单个推理任务；采样前先执行 `LiveTrack.expire`，避免过期框偏置主目标；旧回包不进入新会话，切开实时立即重置，按快门立即清空标记，销毁时按工作线程安全回收帧缓存 |
| `services/review-targets.ts` 逐目标确认 | 点击框或编号，选择候选后在记录页点「回到照片核对」继续选另一只 | 确认信息按目标保存，名称去重，选框与界面裁剪分开。支持撤回、查名、云端跨目录鸟种确认与待辨认 |
| 照片复核（离线 + 可选在线） | 识别 → 拍照识别 / 相册选图 / 离线样片 → 可选「在线照片复核」 | 离线使用方向校正原图（上限 1800px，最多 3 个自动框、合计最多 6 个目标）。联网并连接鸟友号后，经二次确认上传去元数据 JPEG 副本至 `/api/v1/community/android/recognition/photo`，云端候选独立呈现、不与本机分值合并 |
| 视频素材 | 识别 → 选帧识别 | 仅选本机 60 秒内短视频（容忍封装末帧 1 秒内舍入），按 1800×1800 边界等比取帧以避免竖屏视频被过小压缩。拖动显示实际采样时间，确认后仅保存所选帧与时间/旋转信息，源文件不改写 |
| `encounter/review/index.ts` 复核线索与 BirdNET | 识别 → 鸟鸣选段 →「图声对照」→ 可选「在线鸟鸣识别（BirdNET）」 | 默认纯本机试听与手动标注（48 MiB / 5 分钟，最短 250ms）。联网并连接鸟友号后，经二次确认由原生 `MediaExtractor`/`MediaCodec` 仅截取所选 1–60 秒单声道 16-bit 规范 WAV（≤ 6 MiB）上传至 `/api/v1/community/android/recognition/audio`。图声分值独立呈现，冲突时明示，由用户最终决定采纳哪一侧或都不采纳 |
| `encounter/services/transport.ts` 能力、归属与后台看板 | `OnlineRecognition.java`、`WavSegment.java`、`android_recognition.py` 与管理台 `data.js` | 上传前先 `GET` 能力并校验 `version=1`、`binding=sha256-client-reference`、`principal_sha256` 与 `ready=true`；上传携带 `X-Source-Consent`、`X-Client-Reference`、`X-Source-SHA256`、`X-Principal-SHA256`；客户端与服务端双向核验返回 `evidence` 一致性，不一致即拒收。管理台总览新增安卓识别（BirdNET / 照片复核网关）就绪与计数卡片 |

入口接线集中在 `src/Main.java`、`web/app.js` 与 `web/index.html`，新增离线切片与在线通道均位于独立类（`WavSegment.java`、`AudioSegment.java`、`OnlineRecognition.java`），识别样式限定在 `web/recognition.css`。同时修复了清空全部本机数据（`doWipe`）时未立即释放本机录音副本的隐私缺陷，以及服务端 `/recognition/video` 在未配对或非法类型时返回 `422` 而非 `403`、带参数 `Content-Type` 误拒、上游 `408/504` 状态码丢失等问题。

## 同素材前后对比

下面两张是 Chromium 自动化截图。统一使用打包的鸳鸯样片、模拟的两个目标和候选，视窗 320 × 568。第二个目标刻意设在右下边缘，用于检查极小选框。原来的待辨认按钮下沿约在第 771 像素，改后在第 560 像素。候选区可独立滚动。

| 0.5.5 基线 | 此分支 |
| --- | --- |
| ![基线双目标](before.png) | ![编号和固定底栏](after.png) |

固定回放对同一个翠鸟框依次输入 0、500、1000、1500、2000 毫秒的结果，第 3 帧为空。原版在 1000 毫秒时框消失一次。本版此时只留淡化轮廓，鸟名马上撤下，1500 毫秒重新定位，2000 毫秒才恢复名称。连续两次漏检清空。一次漏检的缓冲为原采样周期 500 毫秒加 150 毫秒调度余量，且不超过原显示截止时间。这是显示策略，未修改检测分值或类别判断阈值。交叉时多个框同时匹配会撤下名称。仅靠位置与模型结果无法区分完全重合、同种且没有其他检测框的个体。

## 后端桥接与线上实测（`49.233.81.227`）

业务服务已原子化更新至 `/opt/bird-assistant/releases/android-rec-055-Cs5S58Ve`（保留离线区县、原有环境变量与自动回滚备份，启用 `BIRD_BUSINESS_ANDROID_LINK=true` 与 `BIRD_BUSINESS_ANDROID_RECOGNITION=true`），与现网 `bird-photo`（`:8210`）、`bird-audio`（`:8220`，`BirdNET_GLOBAL_6K_V2.4`）和 `caddy`（`:8080`）完成端到端验收（临时测试会话与测试文件已在验收后彻底撤销并清理）：

| 检查 | 实际结果 |
| --- | --- |
| 配对安卓会话访问 `GET /api/v1/community/android/recognition/video` | `403 FORBIDDEN`（拒绝非 `audio`/`photo` 类别） |
| 配对安卓会话 `GET /api/v1/community/android/recognition/audio` | `200`，`ready: true`，`binding: sha256-client-reference`，`maxBytes: 6291456` |
| 配对安卓会话 `GET /api/v1/community/android/recognition/photo` | `200`，`ready: true`，`binding: sha256-client-reference`，`maxBytes: 6291456` |
| `POST /api/v1/community/android/recognition/audio`（3 秒规范单声道 PCM16 WAV） | `200`，`BirdNET_GLOBAL_6K_V2.4` 真实推理返回，`durationSeconds: 3.0`，`evidence` 四字段严格匹配 |
| `POST /api/v1/community/android/recognition/photo`（`mandarin-water.jpg`） | `200`，`bioclip-2-zero-shot` 返回 `鸳鸯 (Aix galericulata)`，`score: 0.980117`，`evidence` 严格匹配 |
| `DELETE /api/v1/community/android/session` 后再次请求 | `401`（立即失效） |
| 公网 HTTPS `https://api.auroraliu.cn:8080/api/v1/community/android/recognition/audio`（无票据） | `403 paired device required` |
| 公网 HTTPS `https://api.auroraliu.cn:8080/admin/assets/data.js` | 已生效，包含「安卓识别 · 鸟鸣 · BirdNET / 照片复核网关」概览卡片 |
| `check-mobile-routes.py`（`local` 与 `proxy`） | 16 条移动端路由与声音模型全部就绪 |

## 可重复检查

按 `android/README.md` 配置 JDK、SDK 35、Build Tools 35.0.0、Node、Python 和 Chromium。Python 需有 Playwright、Pillow、NumPy、ai-edge-litert。样片生成另需 FFmpeg 及 FFprobe，含 libx264 和 display_rotation。下列命令从 `android` 运行。

~~~sh
set -e
npm ci --prefix renderer --ignore-scripts
python build.py
mkdir -p .build/test
javac --release 8 -encoding UTF-8 -d .build/test src/Optics.java src/BirdBoxes.java src/LiveTrack.java src/LiveFrame.java src/ClipSelection.java src/WavSegment.java tests/OpticsTest.java tests/BirdBoxesTest.java tests/LiveTrackTest.java tests/ClipSelectionTest.java tests/WavSegmentTest.java
for suite in Optics BirdBoxes LiveTrack ClipSelection WavSegment
do
  java -cp .build/test cn.yuji.field.${suite}Test
done
for suite in artifact model recognition recognition_media ui windows field layout studio continuity routes recognition_samples
do
  python tests/$suite.py
done
cd ../backend
.venv/bin/ruff check src/bird_business/android_recognition.py src/bird_business/android_link.py src/bird_business/admin_data.py src/bird_business/app.py src/bird_business/config.py src/bird_common/mobile_auth.py tests/test_android_recognition.py
PYTHONPATH=src .venv/bin/python ../android/tests/recognition_audio.py
PYTHONPATH=src .venv/bin/python -m pytest -o addopts='' --no-cov -q tests/test_android_recognition.py tests/test_android_link.py tests/test_encounter_evidence.py tests/test_audio_api.py tests/test_audio_decoder.py tests/test_*photo*.py tests/test_admin*.py tests/test_community.py
~~~

- 纯 Java 回放覆盖 26,460 个测光和旋转用例、框筛选与裁剪、单次和连续漏检、交叉、切换、超时、旧会话、可变帧率、一万次连续请求，以及 `WavSegmentTest` 的规范 44 字节单声道 PCM16 WAV 头、立体声防溢出混音、抗混叠重采样、6 MiB/2 MiB 预算自适配与 1–60 秒边界校验。
- APK 实际 LiteRT 测试在 640 和 1800 两档输入核对鸳鸯、普通翠鸟和无鸟荷塘；`artifact.py` 核对全部资源、模型 SHA-256、签名与 4 项权限清单。
- 复核界面覆盖 320 × 568、360 × 696、412 × 850、673 × 791、812 × 375 五档尺寸、深浅色、放大文字，以及在线照片复核的离线拦截、未配对拦截、二次确认弹窗、错误处理、跨目录鸟种确认与草稿变更丢弃过期回包。
- 图声测试覆盖三档视窗，验证视频帧、本机选段、BirdNET 短选段拦截、离线拦截、二次确认弹窗、改段失效旧回包、图声冲突提示，以及 `doWipe` 立即清理本机录音文件。
- 后端 `ruff check` 全通过，相关 `pytest` 回归 **186 passed, 2 skipped**。

## 设备复测清单

尚未在真机验证 Camera2、`MediaMetadataRetriever`、`MediaCodec` 硬件音频解码与 `MediaPlayer`。网页模拟桥和宿主机 FFmpeg 不代表所有 Android 机型表现。使用测试设备，记录设备型号、Android 版本、首帧耗时、漏框次数、残留旧名次数、快门响应、超时与内存情况。

1. 在真机使用同一静止鸟素材，短暂遮挡，再切换到另一只鸟。重复切换后置镜头、变焦、曝光、点按对焦、开关实时识别、旋转 90° 和 180°、切后台返回，随即按快门。关闭实时分析、拒绝相机权限及低内存时分别尝试拍摄、系统相机、相册与样片。
2. 用 `tests/recognition_samples.py` 在 `.build/recognition-samples` 生成本机样片。`switch.mp4` 的 1 秒为鸳鸯，2.5 秒为黑帧，4 秒为普通翠鸟。快速往返拖动并确认，只应保存最后显示的画面。`portrait.mp4` 检查 90° 元数据、清晰度、比例和框位，`long.mp4` 和 `bad.mp4` 应提示失败。
3. `tone.wav` 及真实 MP3/M4A/WAV 录音用于试听与起止位置检查。拖动两个时间点、循环试听、模拟来电和退后台。配对鸟友号后在「图声对照」手动发起在线 BirdNET 识别，核对仅上传所选片段且返回候选独立展示；在照片核对页手动发起在线照片复核，核对不覆盖本机候选。`empty.wav` 应失败。取消、失败与「清空本机资料和记录」均应清理临时/本机录音副本。
