# 0.4.86 相遇线索对照：服务启用与验收

源码已经增加业务账号范围、照片／照片网关／声音素材绑定及客户端对照分包。未执行线上部署；本地HTTP使用真实图片／ffmpeg解码与受控模型，不能代表真实识别质量。原照片、单独声音和示例体验仍保留原入口。

## 服务与账号

同时更新业务8200、照片网关8210、GPU视觉和声音8220的匹配版本。新增可选 `BIRD_AUDIO_MOBILE_SIGNING_KEY`：必须与现有业务／视觉的移动会话签名密钥一致，由运营者在服务器私密配置中设置；不要放进源码、日志或客户端。原 API Key 方式继续支持。没有正确配置的声音服务不会通过同账号核对，客户端在上传前停止该模态。

`bird-audio.service` 是独立声音服务模板，使用 `/etc/bird-assistant/audio.env`，源码目录 `/opt/bird-assistant/audio`。先确认既有部署路径、端口8220空闲、`bird-business`服务用户和Python环境，再安装匹配源码与服务单元。安装仓库锁定依赖、真实ffmpeg及已获许可的BirdNET模型／标签／对应AviList目录，按现有声音服务说明核验资产哈希；不要使用界面示例模型冒充线上识别。

声音生产配置包括 `BIRD_AUDIO_ENVIRONMENT=production`、`BIRD_AUDIO_ALLOW_ANONYMOUS=false`、非空 `BIRD_AUDIO_API_KEYS`、匹配的移动签名密钥、`BIRD_AUDIO_ENGINE_BACKEND=birdnet` 及真实 `MODEL_PATH`／`LABELS_PATH`／`CATALOG_PATH`。不要盲目复制本地默认模型路径。启动先检查本机 `/readyz`，模型未就绪时保持客户端该模态不可用；业务与照片的其他功能可独立运行。

## 代理与检查

课程 Caddy 配置已增加精确 `/api/v1/audio/analyses` 转发到8220，GET和POST使用同一路径；仅该上传路径放宽至11MiB以容纳10MiB录音及multipart开销。其他路由限制保持原样。旧 Nginx include 同样加入该精确路径；按实际采用的代理配置校验后再 reload，不能把配置文本当作部署回执。

照片能力 GET 必须与 POST 一样携带 `X-Bird-Photo-Review: 1` 才走现有照片网关。业务 `/api/v1/community/encounters/capabilities` 返回本次鸟友号及不可逆主体标记。所有能力返回 private/no-store；示例匿名账号不得宣称绑定。

用同一个实际移动登录会话依次核对业务范围、照片GET、声音GET的主体标记。确认后只选测试素材，逐份推理；服务在解码／模型／外部调用之前核对可选 `client_reference`、上传字节SHA256、主体标记。返回 proof 必须与当前请求一致。照片副本哈希和保留原件哈希分别记录；旧客户端不提供proof时继续旧合同。这个proof是传输关联信息，不是签名鉴定证明或正确率。

双账号、旧服务404、声音未就绪、错账号／错哈希／重放结果、取消／后台／重启、重复照片、不同目标、目录冲突与真实手机EXIF方向／框位置／回听／外部另存均需验收。报告仅本机，读取也需联网核对当前鸟友号；20份报告、128MiB原件；现有完整备份不自动收录这些新文件。先分别另存报告JSON和所需原件并核对外部文件，再移出旧报告／草稿，显式清理未引用且校验通过的原件。索引或未索引报告损坏时停止清理。

## 可重复的本地检查

在团队仓库 `backend/` 安装既有测试依赖与ffmpeg，`miniprogram/`先执行 `npm ci --ignore-scripts`：

```bash
PYTHONPATH=src python -m pytest tests/test_encounter_evidence.py
node ../miniprogram/scripts/encounter-http.mjs
node ../miniprogram/scripts/evaluate-encounters.mjs
```

HTTP检查覆盖业务、照片网关、视觉、声音的真实路由与解码、两账号、响应proof、分目标、重复、不同时标分数、取消及原件保留。离线评测内置14个受控策略案例，真实准确率／召回率／延迟／耗电／发热均尚未测量。可使用 `--input labelled-cases.json` 输入独立标注的推理案例；仍需另行核对数据来源与代表性。不得发布为已校准的图声联合鉴定或已识别鸣叫个体。
