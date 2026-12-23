# 课程服务器 8080 迁移

地图、社区和真机联调的现行步骤见 [羽迹社区联调与审核](COMMUNITY.md)。

当前小程序使用 `https://api.auroraliu.cn:8080` 和 `wss://api.auroraliu.cn:8080`。目标业务机为 `ubuntu@49.233.81.227`，Caddy 和 `bird-business` 由 systemd 管理。课程机在迁移期间通过旧机的 HTTPS 入口连接 GPU。旧机的登录和观察记录请求已经转到新业务库。

1. 在 WSL 的项目根目录运行 `bash backend/deploy/course/connect-campus-gpu.sh`。看到 `bird-gpu-new` 的密码提示时输入 GPU 平台密码。脚本新增 Supervisor 隧道，验证课程机 `127.0.0.1:18000/readyz` 后切换 Caddy。可重复执行，输出应含 `"status":"ready"`。
2. 在微信公众平台「开发管理 → 开发设置 → 服务器域名」添加 request 合法域名 `https://api.auroraliu.cn:8080`，socket 合法域名填写 `wss://api.auroraliu.cn`。客户端的 WSS 请求显式使用 8080。保留已有 request 域名供旧版过渡。
3. 把 `auroraliu.cn` DNS 中 `api` 的 A 记录改到 `49.233.81.227`。如果已有使用默认 443 的正式用户，先安排兼容切换或请管理员放行课程机 443。迁移时从公网测试该端口超时。8080 已实测能访问，80 已有 Caddy 监听，域名切换后应保持 HTTP-01 验证路径可达以便证书续期。
4. 用 Windows 微信开发者工具打开原项目并重新编译。手机浏览器打开 `https://api.auroraliu.cn:8080/api/v1/vision/readyz`，随后用真机测试微信登录、照片和实时识别，再上传需要发布的版本。

DNS 生效前可在 WSL 用 `curl --noproxy '*' --resolve api.auroraliu.cn:8080:49.233.81.227 https://api.auroraliu.cn:8080/api/v1/vision/readyz` 对新入口做带证书校验的检查。新库在 `/var/lib/bird-business/observations.sqlite3`，迁移前课程机备份在 `/root/bird-migration/pre-8080.VvFI7V`。GPU 直连和真机验收完成前保持旧服务在线。下面是旧阿里云部署记录，重跑旧机安装会覆盖过渡路由。


## 2.4 GB vGPU 与照片复核

启动时先用视觉服务的 Python 环境实际分配并读取一个 CUDA 张量。若平台暂时无法提供 CUDA，服务以 CPU 和 FP32 运行同一套权重，下次启动时自动重新检测。此情况不写入 SIGBUS 标记。文本向量缓存兼容旧版和带图像增强标志的版本，仍校验模型指纹、名录、提示词版本、精度及向量有效性。

2.4 GB RTX 4090 上使用一个推理进程。BioCLIP 以 FP16 加载权重，照片和实时帧共用一个推理名额。GPU 原生进程因 `SIGBUS` 退出后，`vision-device-guard.sh` 记录 `/root/.local/share/bird-personal/vision-cpu-after-sigbus`，重启真实模型并切换到 CPU。`/api/v1/vision/readyz` 显示实际设备。平台修复 vGPU 后，管理员可清除该标记并用项目 Supervisor 重启 `vision`。并行云容器使用 `/root/supervisord/bird-recognition.conf` 随平台 Supervisor 启动项目模型和隧道。安装后用平台的 `supervisorctl reread` 和 `update bird-recognition` 加载。

课程机的 `bird-photo.service` 监听 `127.0.0.1:8210`。服务从 `/opt/bird-assistant/photo/src` 加载代码，从同目录树的 `config/catalog` 加载名录，沿用业务机的微信签名配置。懂鸟密钥仅在课程机 `/etc/bird-assistant/dongniao.env` 配置为 `BIRD_DONGNIAO_API_KEY`，文件权限为 `0600`。轮换密钥后重启 `bird-photo`。

新版小程序对 `POST /api/v1/vision/analyses` 发送 `X-Bird-Photo-Review: 1`。照片先通过 GPU 隧道识别，推理忙、不可用、相似度低或候选难以区分时，交给懂鸟。实时取景先读取 GPU 的逐目标判定，遇到低相似度、候选接近、跨帧判定不稳或鸟种模型不可用时，将同一帧带上 `live_review_reason` 发至已鉴权的照片网关，直接进行第二次识别。相似度高出模型门槛不足 0.02 或候选差距不足模型最低差距两倍时也会触发。懂鸟接收重新编码的 JPEG。结果按拍摄时的框与持续可见的目标匹配，显示在实时鸟框和画面线索中。

懂鸟 v2 的照片上传和结果查询共用本机 SQLite 滚动窗口 `/var/lib/bird-photo/calls.sqlite3`。上传一次、每次轮询各占一次请求，过去 60 秒最多 60 次。额度用尽时优先返回已有的本地结果，两边均无法识别时返回可重试的错误。旧版小程序继续使用原有照片接口。开发者工具默认使用直连 GPU 的本机隧道，联调完整复核链路时将 `extConfig.visionOrigin` 设为课程机 HTTPS 入口。[懂鸟官方接口说明](https://ai.open.hhodata.com/doc/)

## 历史部署 · 阿里云与 GPU 容器

小程序使用 `https://api.auroraliu.cn`。在阿里云 DNS 把主机记录 `api` 的 A 记录改为 `39.103.59.117`。宝塔 Nginx 为该子域名运行独立站点。微信登录和观察记录转到本机 8200，识别请求经本机 18000 转到 GPU。

## 1. 填写微信凭据

在微信公众平台进入项目 AppID `wx6746d0442771cbde` 的开发设置，准备该小程序的 AppSecret。然后在 **Windows PowerShell** 执行以下命令，看到提示后在终端输入 AppSecret，按回车。输入时文字隐藏。服务将凭据保存在阿里云 `/etc/bird-assistant/business.env`，权限为 `0600`。成功时命令退出并返回 PowerShell。

```powershell
ssh -t root@39.103.59.117 "/opt/bird-assistant/venv/bin/python /opt/bird-assistant/backend/deploy/course/configure-business.py wechat && systemctl restart bird-business"
```

## 2. 连接 GPU

在 **WSL** 运行以下命令。需要 Windows 现有的阿里云 SSH 凭据、GPU 容器别名 `bird-gpu-new` 和 GPU 平台的登录密码。脚本会安装运行代码，配置专用隧道账号和签名密钥，并启动模型。切换会中断原测试脚本管理的推理进程几分钟；遇到未知的 8000 端口进程时，脚本会提示检查。容器内的 `/root/shared-nvme/bird-assistant/backend` 和 `/root/venvs/bird-vision` 提供原有模型配置和 Python 环境。

```bash
cd /home/ljc/bird-assistant
bash backend/deploy/course/deploy.sh gpu
```

脚本最后访问公网 `/api/v1/vision/readyz`。看到 `status` 为 `ready`，且 YOLO 与 BioCLIP 的 `device` 均为 `cuda:0`，表示从 HTTPS 到模型的整条链路已就绪。此时可以关闭 WSL。

**容器重启。** 在 GPU 平台的开机任务中添加以下前台命令，让平台每次启动容器时拉起 supervisor，并保留平台提供的 SSH 服务。部署脚本已经为当前容器启动了一份 supervisor；将命令设为下次开机执行即可。

```bash
/base/mambaforge/bin/supervisord -n -c /root/.local/share/bird-personal/deploy/course/gpu-supervisord.conf
```

容器重建会清除本地文件时，需要恢复 GPU Python 环境、挂载共享盘，随后重跑 `deploy.sh gpu`。`/root/.local/share/bird-personal` 存放运行代码和 supervisor 日志。课程机旧版签发的令牌到期或重新打开体验版后，由新服务重新登录。

## 3. 配置微信并真机验收

1. 在公众平台的「开发管理 → 开发设置 → 服务器域名」添加 `request 合法域名` 为 `https://api.auroraliu.cn`，`socket 合法域名` 为 `wss://api.auroraliu.cn`。填写域名即可。照片和帧使用 `wx.request`，实时识别事件使用 `wx.connectSocket`。
2. 在 Windows 微信开发者工具打开 `C:\Users\HP\WeChatProjects\bird-assistant\miniprogram`，确认 AppID。刷新服务器域名，启用域名和 HTTPS 证书校验，上传体验版。Windows 和 WSL 工程的真机默认地址均为 `https://api.auroraliu.cn`。开发者工具模拟器默认走本机联调服务。
3. 用体验成员的手机打开体验版。选取一张鸟图，检查检测框和鸟种候选。再授权相机并开启实时识别，确认画面连续更新。关闭 WSL，切换手机移动数据复测。完成当前 AppID 在微信后台提示的备案、隐私声明、服务类目和提审项目，提交审核，通过后发布。

## 4. 检查、备份与旧机收尾

`api.auroraliu.cn` 由独立的 Nginx 站点 `zz-bird-assistant-api.conf` 处理。宝塔博客站点只绑定博客域名。如果 `nginx -t` 提示 `conflicting server name "api.auroraliu.cn"`，在宝塔博客的「域名管理」里解除 API 子域名的重复绑定，保留 DNS 的 A 记录，再从公网验证就绪接口和微信登录。

| 验收项 | 检查方式 | 预期 |
| --- | --- | --- |
| 博客首页 | 浏览器打开 `https://auroraliu.cn/` | 原网站首页 |
| 登录保护 | 手机浏览器打开 `https://api.auroraliu.cn/api/v1/observations` | `401`，错误码 `AUTH_REQUIRED` |
| GPU 链路 | 手机浏览器打开 `https://api.auroraliu.cn/api/v1/vision/readyz` | `ready` 和 `cuda:0` |
| 微信身份与模型 | 真机先选图，再开启实时识别 | 能登录、收到识别结果和实时更新 |

若模型接口返回 `502`，先在阿里云执行 `curl -fsS http://127.0.0.1:18000/readyz`，再在 GPU 执行 `curl -fsS http://127.0.0.1:8000/readyz`。GPU 本机成功而阿里云失败时，查 GPU 的 supervisor 隧道日志及阿里云 SSH 入站规则。微信登录返回 `503` 时，检查 AppSecret 配置和阿里云到微信 API 的网络；业务日志用 `journalctl -u bird-business -n 50 --no-pager` 查看。

业务 SQLite 数据库在 `/var/lib/bird-business/observations.sqlite3`。使用 SQLite 在线备份或在停写期间备份，另行安全备份 `/etc/bird-assistant/business.env`。识别页当前把用户选定的记录保存在手机本地。若学校服务器曾产生业务数据，应在停用前单独备份并核对。阿里云的 `bird-api-certificate.timer` 每 15 分钟检查项目域名解析及证书，到期前自动续签。

## 重新部署阿里云服务

项目使用 Alibaba Cloud Linux 3 的 Python 3.11 和已有的宝塔 Nginx。Python 3.11 缺失时在服务器执行 `yum install -y python3.11 python3.11-pip certbot`。WSL 执行以下命令可重新安装业务服务和 Nginx 路由；已有凭据与数据库会保留。独立站点配置在 `/www/server/panel/vhost/nginx/zz-bird-assistant-api.conf`。

```bash
cd /home/ljc/bird-assistant
bash backend/deploy/course/deploy.sh server
```

## 选中地点的区县标签

业务服务可以离线查询区县。仅为业务服务安装项目的 `districts` 可选依赖，设置 `BIRD_BUSINESS_OFFLINE_DISTRICTS=true` 后重启 `bird-business`。使用独立的依赖目录时，请在切换版本后保留该目录的 Python 导入路径。无需更改 GPU 服务或把地图数据打进小程序。

数据来自 [Fast-GeoCN 1.1.3](https://pypi.org/project/fast-geocn/1.1.3/) 随包提供的行政区划。服务启动时在内存中建立索引，不需要写入用户主目录。标签仅供参考。边界数据有时效和精度限制，落在边界上、匹配多个区县或未覆盖的坐标不返回猜测结果。更新数据时请复测 GCJ-02 和 WGS84。

登录后检查 `/api/v1/map/find-birds-capabilities` 的 `districtLookupConfigured`。再向 `/api/v1/map/place-label` POST `{"latitude":39.999,"longitude":116.304,"system":"GCJ-02"}`，应返回海淀区及来源。若离线依赖未安装且没有密钥，服务仍可启动，区县功能不可用。

如配置 `BIRD_BUSINESS_TENCENT_MAP_KEY`，区县查询优先使用腾讯位置服务。另一个字段 `placeLookupConfigured` 对应将地名解析为坐标，只有腾讯服务配置后才启用。未配置时可手动选点。
