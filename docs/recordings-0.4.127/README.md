# 羽迹 0.4.127 · 业务联调与录屏回归

[0.4.126 三段复测](../recordings-0.4.126/README.md) · [团队评审](https://github.com/bird-assistant/bird-assistant/pull/69)

## 为什么能查物种却不能用 AI

12 月 17 日对 8080 入口进行了只读检查。下表的 401 表示需要身份，405 表示接口存在且要求 POST。两者都不能证明模型已经返回答案。检查没有提交账号、坐标、笔记或图片。此分支未更新线上服务器。

| 录屏与入口 | 部署前证据 | 本次修改与验收 |
| --- | --- | --- |
| B 04:58–06:07 找鸟 | 能打开出行顾问，找鸟的能力、上下文和搜索三个路由均为 404 | 业务服务已有找鸟实现。修正百炼原生搜索工作空间，区分授权、限流、参数、超时及无可核对的来源。关闭后不接受过期答案。不能把出行建议当成检索记录 |
| C 04:50–05:54 文字和选图 | 写作能力为 401，建议为 405。上一版补齐发帖页图片画布。编辑建议及笔记问答均为 404 | 用编译后的客户端通过 HTTP 请求本地业务服务，验证一次登录复用、图文模型分流、图注 ID、原文引用和错误返回。另提供开发者工具检查 |
| C 08:31–09:08 语音 | 转写为 405，鸟声就绪接口为 404。两者是不同服务 | 录音 PCM 封装后作为 WAV 交给转写。鸟声就绪单独转到 8220 的 /readyz，保持视觉及照片复核路由 |
| C 09:47–11:44 音视频 | 讨论视频、媒体工作台均为 404，代理默认限制 7 MB，低于应用声明的 16 MiB | 只有两条片段上传路由放宽到 17 MiB，给 multipart 留空间。服务仍校验 16 MiB、视频 10 秒及音频 60 秒。手帐本地导入与论坛上传分开 |
| C 02:02–03:27 备份与恢复 | 整本、原稿同步和电影能力均为 404 | 部署检查覆盖这些接口。原件请另存至微信以外。不可清除数据来验证恢复 |

## 维护者复现

先在团队仓库的 miniprogram 运行 npm ci、npm run setup 和 npm run verify 生成编译客户端。进入后端已安装依赖的环境，执行以下命令。最后一项使用已安装的 Caddy 及临时端口，仅在本机运行。

```bash
cd backend
export PYTHONPATH=src
python -m pytest -q -o addopts='' tests/test_integration_04127.py
python scripts/test_ai_http.py --client-root ../miniprogram
python scripts/test_finder_http.py --client-root ../miniprogram
python scripts/test_journal_context_http.py --client-root ../miniprogram
python scripts/test_journal_context_http.py --client-root ../miniprogram --goals
python scripts/test_media_studio_http.py --client-root ../miniprogram
python scripts/test_mobile_proxy.py
```

本地联调使用真实业务路由、签名与校验。微信身份兑换及模型回答由测试样本替代。语音为合成 PCM，图片为合成 JPEG。测试只证明请求、响应和错误处理，不能评判真实回答质量。

## 服务器上线与回退

1. 由具有课程业务机部署权限的维护者核对主机、当前版本、备份空间和服务依赖。确认业务机已有当前 Python 依赖，已配置微信登录、签名、百炼凭证和对应北京工作空间。只在服务器本机管理凭证。禁止把配置、日志原文或用户数据贴到评审。
2. 检查服务进程可运行 ffmpeg 与 ffprobe，并有 libx264、aac、mjpeg 编码器。确认启用后在受保护的 /etc/bird-assistant/media.env 设置 BIRD_BUSINESS_POST_CLIPS_ENABLED=true。整本电影可独立配置 BIRD_BUSINESS_JOURNAL_MOVIE_ENABLED=true。开关默认关闭，启用前核对容量和审核条件。鸟声模型需另启 8220。
3. 在团队仓库 backend 目录，获准后由维护者执行 `bash deploy/course/deploy-community.sh "$COURSE_HOST"`，其中 COURSE_HOST 是维护者确认的 SSH 主机。脚本先备份数据库、代理和服务配置。启动后分别通过本机 8200 与本机 TLS 8080 检查 17 条业务路由，错误将回退应用和代理。不会用旧库自动覆盖新写入。出现数据库兼容问题时保留现场并单独评估恢复。声音服务未就绪会独立警告。
4. 用真实 AppID 编译，合法域名检查开启。在团队仓库 miniprogram 的 PowerShell 执行 `(Get-Content -Raw -Encoding utf8 .\scripts\ai-devtools.js) + '(false)' | Set-Clipboard`，粘贴到开发者工具 Console。登录只换取短会话。输出中的 ready 表示配置，missing-404 表示当前入口缺失。改用 (true) 仅额外发一次固定测试文字，占一次写作额度。validated 仅证明结构有效。只分享 [Bird diagnostics] 汇总行。再用无隐私测试图、录音、公开鸟种核对实际内容、引用、时刻和服务状态。
5. 维护者如需独立调试写作，可在个人可信开发机为当前后端进程提供已有的业务配置并启动 `python scripts/writing_dev.py`。仅监听 127.0.0.1:18200，仅限开发者工具写作、编辑及笔记问答，使用临时数据库。按需在 Console 设 `wx.setStorageSync('bird-assistant.writing.devtools-local.v1',true)` 并重新编译。生成会实际调用模型。结束后执行 `wx.removeStorageSync('bird-assistant.writing.devtools-local.v1')`，停止本机进程，恢复域名校验并重新编译。正式服务不包含本地会话入口。
