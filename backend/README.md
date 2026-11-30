# 观鸟助手识别后端

这是从第 1 周技术预研演进出的可部署服务群，同一个发行包里包含两个独立进程：

| 服务 | 包 | 职责 | 默认端口 | 额外安装 |
|---|---|---|---:|---|
| `bird-vision` | `bird_vision` | 实时鸟体检测、会话级跟踪、BioCLIP 候选；**新增单张照片一次性识别** `/api/v1/vision/analyses` | 8000 | `.[gpu]` |
| `bird-business` | `bird_business` | 保存用户确认后的观察记录（SQLite，幂等、按凭证隔离） | 8200 | 无 |

共享代码在 `bird_common`（应用外壳、鉴权、错误信封、日志、物种目录加载），两个服务遵循同一套
健康检查、请求 ID、错误格式与鉴权规则；视觉服务原有的重复实现改为委托该共享层，对外行为不变。

> 音频识别服务（`bird-audio`）在独立的分支/PR 中交付，本 PR 不含音频代码。

## 视觉服务已实现

- FastAPI + OpenAPI；
- `mock` / CPU / CUDA 运行模式；
- YOLO 鸟体检测，模型启动时只加载一次；可选 1280 高分辨率整图模式用于提升大场景图中的小鸟召回率；
- 每个实时会话独立的 ByteTrack 状态，Mock 开发模式使用轻量运动跟踪器；
- 每个会话只保留最新待处理帧，主动丢弃积压旧帧；
- 稳定轨迹、最小目标尺寸与图像质量门控；
- BioCLIP 2 + AviList v2026 全球 11,172 种完整目录的零样本候选；
- 基于任意经纬度和拍摄月份的 GBIF 时空候选集，优先使用离线索引，索引不可用、未覆盖或匹配不足时后台查询并缓存实时 GBIF；有坐标时准备期间直接使用全球模型；
- GBIF 当地列表拥有严格优先级：当地 Top-1 达到最低相似度即保留当地排名；只有当地 Top-1 低于最低相似度时才使用全球模型；
- 基于原始余弦相似度和 Top-1/Top-2 间隔的 `unknown` 拒识；
- CUDA 混合精度与按实际权重指纹、revision、特征维度和目录哈希自动失效的文本特征缓存；
- 名录版本、校验和、分页检索 API 与可重复构建脚本；
- HTTP `202` 接收帧，WebSocket 异步推送结果；
- API Key 鉴权、会话所有权隔离、上传前准入、内存预算和帧率限制；
- 健康检查、就绪检查、Prometheus 指标、JSON 日志；
- 优雅关停与自动化接口、会话、跟踪、图片安全和推理管线测试。

物种结果始终称为“候选”。`relative_similarity` 是模型在最终采用的当地或全球候选集合中的相对排序分数，不是识别正确概率，也不会自动成为用户观测记录。低相似度或候选间隔不足时返回 `unknown`，不会强猜物种。

启用实时 GBIF 时，实时会话创建后立即预取当前月份窗口；批量历史图片可先调用 `/api/v1/species/occurrence/cache/prepare` 准备实际涉及的月份，再上传图片。查询直接分页读取 GBIF `scientificName` 分面，不再逐个请求物种详情；完成和明确空结果写入 `runtime/gbif-occurrence-cache.sqlite3`，默认保留 30 天、最多 2,048 项，同一区域后续会话和服务重启直接复用。后台网络不占用 GPU 推理槽，也不计入 `BIRD_VISION_INFERENCE_TIMEOUT_SECONDS`。

## 0.4.33 会话语音输入与每日签到

业务服务新增登录态 `POST /api/v1/journal/transcriptions`，接收客户端显式提交的1–30秒单声道16kHz PCM WAV，经现有国内千问网关转写。结果只进入可编辑预览，不自动发消息。语音额度与写作额度分开；录音与转写正文不写入本服务数据库。`BIRD_BUSINESS_QWEN_ASR_MODEL` 留空可关闭；密钥仍仅配置在服务器。配置能力不代表模型账号已具备实际调用权限。

`GET/POST /api/v1/community/checkins` 使用当前账号与服务器北京时间，同日重复操作不重复计数；现有SQLite启动时增加独立签到表，不分配经验、奖励或问答积分。群列表同时增加符合入群时间与屏蔽规则的真实末条消息预览。旧客户端可忽略新增字段。

[0.4.33接口、配置与验收说明](../miniprogram/docs/en/VISUAL-0.4.33.md#backend-handoff)记录限额、错误边界及部署后的检查。本分支未更新运行中的服务器。

## 0.4.34 群头像

新增群主操作 `PUT /api/v1/community/groups/{room}/avatar`，使用本账号已上传的正方形媒体和 `expectedVersion`，重编码至不超过512px且无EXIF的JPEG。独立新增 `group_avatars` 表，保留旧群表结构。列表／详情增加头像版本，群详情给出群主编辑权限。读取 `.../{room}/avatar/{version}` 仅限当前成员／受邀者和当前版本，响应不允许公开缓存；不授予邀请者群消息历史。离群失去读取权限，解散清理群头像；不创建聊天消息或观察。

[0.4.34视觉与接口交接](../miniprogram/docs/VISUAL-0.4.34.md)及[体验候选检查点](../miniprogram/docs/RELEASE-CHECKPOINT-0.4.34.md)记录并发版本、权限、原生裁切与后续部署验收。运行服务尚未更新。

## 本地开发

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -e '.[test]'
cp .env.example .env
pytest
ruff check src tests
bird-vision --host 127.0.0.1 --port 8000
```

默认使用 Mock 检测器和匿名开发模式。打开：

- Swagger UI：`http://127.0.0.1:8000/docs`
- OpenAPI：`http://127.0.0.1:8000/openapi.json`
- 健康检查：`http://127.0.0.1:8000/healthz`
- 全量名录信息：`http://127.0.0.1:8000/api/v1/species/catalog/info`

普通本地开发环境故意不安装体积较大的模型库。如需在无 GPU 电脑上验证真实 OpenCLIP/Ultralytics/ByteTrack 依赖和 CPU 接口兼容性，使用锁定的 CPU 测试环境：

```bash
python -m pip install --only-binary=:all: --require-hashes \
  -r requirements-cpu-test-lock.txt
python -m pip install --no-deps --no-build-isolation -e '.[test,gpu]'
python -m pip check
pytest
```

这可以验证库、跟踪器和接口，但不能代替云端 CUDA 性能、显存和真实权重验收。

## 云 GPU 快速启动

新容器使用 SSH 别名 `bird-gpu-new`。在本机 WSL 的仓库根目录运行 `./test-cloud-vision.sh --setup`，脚本会在 Ubuntu 容器安装缺少的系统包，创建 `/root/venvs/bird-vision`，复用镜像的 CUDA PyTorch 并验证 GPU 算子。初始化沿用共享盘上的模型和私有 `.env`。其他主机可用 `--ssh-host` 指定。

已经完成云端模型和 `.env` 配置后，可以从项目根目录一键使用本地 `image/` 中的图片测试完整 HTTP/WebSocket 链路：

```bash
./test-cloud-vision.sh
```

脚本会先通过 `rsync` 自动同步后端代码，同时保留云端 `.env`、虚拟环境、运行目录、GBIF SQLite 缓存和测试结果；然后通过 SSH 启动云端服务、建立临时隧道并生成 HTML、CSV 和 JSON 报告。脚本在会话和每个帧请求中显式传入合肥市中心坐标 `31.8206, 117.2272`，并校验后端回显；这只是当前测试图片的默认位置，不是后端地域默认。任意区域首次查询完成后都会写入云端 `runtime/gbif-occurrence-cache.sqlite3`，后续会话及服务重启直接复用。拍摄时间优先读取 EXIF 和文件名，只有文件修改时间时会标为 `unknown` 并禁用月份过滤。整批图片拍摄时间不详时，使用 `./test-cloud-vision.sh --capture-time-precision unknown` 强制使用当地全年候选。其他 SSH 别名、坐标、等待时间或路径可通过 `./test-cloud-vision.sh --help` 查看和覆盖。

不要安装原预研目录里固定为 `+cpu` 的 PyTorch。应保留云镜像已经提供的 CUDA PyTorch：

```bash
cd /root/shared-nvme/bird-assistant/backend
python -m venv /root/venvs/bird-vision --system-site-packages
source /root/venvs/bird-vision/bin/activate
python -m pip install --upgrade pip
python -m pip install -e '.[gpu]'
python -m pip check
cp .env.example .env
```

`.[gpu]` 会安装 Ultralytics（含 ByteTrack）、OpenCLIP、Hugging Face Hub 等 Python 依赖；模型权重不会打进 pip 包。`--system-site-packages` 用来复用云镜像已提供的 CUDA PyTorch。首次安装后必须验证 `torch.cuda.is_available()` 和 `torchvision.ops.nms`，不能只看 pip 命令成功。

先把审核后的 YOLO 权重放入 `/root/shared-nvme/models/yolo/yolo11n.pt`。再下载 BioCLIP 的不可变快照并生成生产配置所需的 revision/哈希：

```bash
export HF_HOME=/root/shared-nvme/models/huggingface
python scripts/prepare_model_artifacts.py \
  --yolo /root/shared-nvme/models/yolo/yolo11n.pt \
  --output /root/shared-nvme/results/model-artifacts.json
```

配置 `.env` 后先运行：

```bash
python scripts/check_runtime.py --require-gpu \
  --batch-sizes 1 4 8 --iterations 20 --output results/runtime.json
```

再启动单进程服务：

```bash
bird-vision --host 0.0.0.0 --port 8000 --workers 1
```

第一次 GPU 验收后，再用 `scripts/lock_dependencies.py --profile gpu --wheelhouse ...` 生成该 Python/CUDA 平台专用的带哈希锁文件并归档 wheelhouse；无显卡本机不会伪造 GPU 锁。一个 GPU 只能运行一个本服务进程。多进程会重复加载模型、重复占用显存，并破坏会话跟踪的一致性。多 GPU 扩容应采用“一张 GPU 一个进程 + 网关按 session 粘性路由”。

## 文档

- [视觉架构与边界](../docs/视觉识别后端/README.md)
- [视觉 API 详细协议](../docs/视觉识别后端/API.md)（含单张照片一次性识别）
- [云容器部署与运维](../docs/视觉识别后端/DEPLOYMENT.md)
- [模型、词表与评测规则](../docs/视觉识别后端/MODELS.md)
- [观察记录服务](../docs/业务后端/README.md)
- [本 PR 说明](../docs/PR/照片与观察记录.md)

## 照片识别与观察记录

```bash
python -m pip install -e '.[test]'
cp .env.example .env
bird-vision --host 127.0.0.1 --port 8000      # 单张照片：POST /api/v1/vision/analyses
bird-business --host 127.0.0.1 --port 8200    # 观察记录：POST/GET/DELETE /api/v1/observations
```

两个端点与音频服务共用同一套候选结构、错误信封与鉴权规则，前端只需一套 mock 与错误处理。

## 目录

```text
backend/
├── config/catalog/             全量全球目录、中国子集、来源与哈希
├── config/occurrence/          可审计的离线地点/月度出现记录索引（实时 GBIF 作为任意坐标兜底）
├── scripts/
│   ├── build_species_catalog.py  可重复构建名录
│   ├── build_occurrence_profile.py 从 GBIF 构建地点时空索引
│   ├── check_runtime.py          云端模型加载与推理自检
│   ├── prepare_model_artifacts.py 固定模型 revision 与工件哈希
│   ├── prepare_audio_samples.py  生成小程序录音格式样本与 manifest
│   ├── evaluate_audio.py         真实模型的样本验证与阈值扫描
│   ├── smoke_audio_service.py    真实 HTTP 端到端 smoke 与联调证据
│   ├── evaluate_species.py       已裁剪图片准确率与拒识评测
│   └── evaluate_pipeline.py      检测、跟踪、裁剪、分类全链路评测
├── src/bird_common/            共享应用外壳、鉴权、错误、日志、物种目录加载
├── src/bird_vision/
│   ├── api.py                  HTTP / WebSocket 接口（含单张照片识别）
│   ├── analyses.py             单张照片一次性识别
│   ├── app.py                  生命周期、中间件、错误处理
│   ├── auth.py                 共享鉴权（委托 bird_common）
│   ├── images.py               图片类型、尺寸与解码保护
│   ├── occurrence.py           任意坐标 GBIF 查询、缓存、地点覆盖与索引校验
│   ├── sessions.py             最新帧队列、会话、背压与清理
│   ├── tracking.py             会话隔离的跟踪实现
│   └── inference/
│       ├── detectors.py        Mock / YOLO 检测器
│       ├── species.py          Disabled / Mock / BioCLIP 2
│       └── pipeline.py         检测、跟踪、裁剪、分类与输出
├── src/bird_business/          观察记录持久化（SQLite）
└── tests/
```
### 私信与群聊的微信提醒

每个成员可以在群聊或私信设置里切换「消息免打扰」，默认关闭，同一账号跨设备同步。收到消息时，服务端按接收方的设置自动推送，点开微信服务通知即可进入对应会话。开启免打扰会取消该会话尚待发送的通知。群聊只提醒已加入的其他成员，提醒中仅显示消息类型。

当前使用一次性微信订阅模板。接收方在任一会话点「授权微信聊天提醒」并允许后，一次授权可接收一条提醒，所有未静音会话共用。微信记住「允许」后，接收方在未静音会话点发送消息时，小程序会尝试补充一次授权。已有的旧版授权仍限原会话使用。授权用尽或微信投递失败时，消息仍保存在聊天记录中。

在该小程序的微信公众平台选择类目允许、用途匹配的订阅消息模板。业务服务的 `BIRD_BUSINESS_WECHAT_APP_ID` 和 `BIRD_BUSINESS_WECHAT_APP_SECRET` 需属于同一小程序。将模板 ID 填入 `BIRD_BUSINESS_CHAT_TEMPLATE_ID`，把模板的消息摘要字段填入 `BIRD_BUSINESS_CHAT_TEMPLATE_TEXT_FIELD`（如 `thing2`）。若模板需要时间字段，将其填入 `BIRD_BUSINESS_CHAT_TEMPLATE_TIME_FIELD`（如 `time3`）。选择所需字段与此配置匹配的模板。重启业务服务后，用两个微信账号在体验版分别验证私信和群聊的订阅、收取、跳转。客户端会记录订阅时的小程序版本并在提醒中打开该版本。缺少版本信息时采用 `BIRD_BUSINESS_CHAT_MINIPROGRAM_STATE`，默认 `formal`。
