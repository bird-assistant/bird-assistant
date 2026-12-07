# 0.4.83 整本网页阅读：配置与审核

本页是部署准备，不是服务器已更新的证明。前后端使用同一业务服务；不向浏览器发微信密码、业务 API 密钥或通用登录令牌。网页地址为 `HTTPS源/reading/book_…`，地址本身不授予私有手帐访问权。

## 服务启用

从团队 0.4.83 提交更新业务服务安装包，备份现有 SQLite 与配置后，使用现有部署流程。包内必须包含 `bird_business/book_web/` 的 HTML、JS、CSS 与 PNG。配置默认关闭：`BIRD_BUSINESS_JOURNAL_WEB_ORIGIN` 为空时，小程序给出「尚未配置」提示。

在服务器的交互式 SSH 终端运行（不在聊天粘贴密钥）：

```sh
sudo /opt/bird-assistant/.venv/bin/python backend/deploy/course/configure-business.py web
```

请按服务器的实际虚拟环境与源码位置修正路径。输入浏览器实际使用的 HTTPS 源；非默认端口也要保留。例如沿用现有入口时为 `https://api.auroraliu.cn:8080`。不能包含路径、账号密码、查询参数或片段；默认端口和域名大小写会规范化。需要合法证书、DNS 和可访问端口。

本轮已给 Caddy 模板增加 `/reading/*` 到业务服务 8200 的路由、2 KiB 写请求上限，以及只在服务器本地可用的网页审核路由屏蔽。原有 Nginx 模板也提供 `/reading/` 转发；若实际使用 Nginx，还须按当前站点配置保持社区 API 路由并禁止外部访问新审核路由。检查当前部署使用哪份模板后再更新，不能盲目覆盖服务器上的其他配置。

用现有流程验证 Caddy 配置、重载代理、重启 `bird-business` 后，在已登录小程序请求 `/api/v1/community/books/capabilities`，确认 `journalWebVersion: 1` 与 `journalWebConfigured: true`。再完成下面的实际验收；只有能力字段不代表整本/媒体已验收。不要把业务端口 8200 直接向公网开放。

## 两种访问范围

- 私有或社区手帐：读者已能在小程序打开同一本 → 复制本书链接 → 自己的浏览器生成 5 分钟阅读码 → 同一读者在小程序核对账号、书名与版本并确认。每次最多 30 分钟、账号最多 8 个有效网页会话；代码与 Cookie 均按书隔离。每次目录、媒体 Range 与流片段继续检查原访问权限；隐藏网页停止播放并清除内存内容，返回重新核对。
- 匿名网页公开：作者先完成原社区公开审核，再在本书「网页阅读」单独同意面向互联网提交；服务端人工检查整本与媒体后批准。网页审核绑定当前社区审核修订及原文件 SHA256；社区撤回/重审会使原网页审核失效。单独停止网页公开，不会删除已有私信授权与本机原稿。

作者原先允许保存独立副本时，才提供整本文件下载。没有保存入口无法阻止截图、复制已看到的内容或缓存已收到的字节；撤回不能收回获准保存的文件。原件可能含拍摄位置等信息，作者必须先检查。

## 服务器本地人工审核

沿用现有 `/etc/bird-assistant/business.env` 的管理员凭据，仅由服务器本地 CLI 读取。普通账号与网页 Cookie 无法使用审核接口。命令在后端虚拟环境执行：

```sh
python -m bird_business.book_moderation list --audience web
python -m bird_business.book_moderation download book_ID --audience web --output /secure/review/book.birdjournal
# 检查全部页面、照片及音视频原件后，手动使用下载回执中的 revision / sha256：
python -m bird_business.book_moderation approve book_ID --audience web --revision webreview_ID --sha256 SHA256
python -m bird_business.book_moderation reject book_ID --audience web --revision webreview_ID --sha256 SHA256 --reason '请先处理书页中的个人信息'
```

占位 ID 需替换为真实回执；工具拒绝自动批准“当前最新版本”。下载只写入不存在的新文件，校验每段长度/校验和及最终 SHA256；已撤回的共享文件不能下载。举报列在同一 `list --audience web` 结果中；已批准版本也可按原修订拒绝并停止匿名网页访问。`--audience community` 保留原社区审核流程，两种同意不可互换。

## 验收次序

1. 两个真实社区账号：有授权/无授权/拉黑/退群/新成员；各自浏览器确认与结束；过期、错书、重用码。
2. 浏览器匿名读取：社区批准仍不能匿名读；独立网页批准后可读；社区撤回、网页撤回、整本停止共享后及时拒绝新请求。
3. 全部页面、背景/裁剪/绘画、原照片、真实音视频选段/循环/整本配乐、目录/搜索/缩放/键盘/书签、作者允许的原文件下载。
4. 双主题、窄屏/横屏/分屏，网络断开、后台返回、会话超时、打开另一账号。正文不存入 LocalStorage；页码/书签只有用户主动开启才保存。

本地真实 HTTP/Chromium 测试使用受控图片与可解码 WAV/MP4，未关闭浏览器同源安全。字体使用浏览器可用的合法系统字体；小程序中的专门字体形状可能不同，不包含未授权的付费或团队远程字体。当前浏览器画布输出限制在 1920 边长与 2.76M 像素内，原文件及媒体不降采样。HEIC 等不支持格式会明确报错，不用空白成功代替。
