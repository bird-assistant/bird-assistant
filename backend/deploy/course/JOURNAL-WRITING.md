# 手帐Qwen：路由、共享配置与部署验收

## 0.4.127 追加检查 · 页面编辑请求

定位到一项会阻断真实调用的请求格式问题。三个版本的编辑服务都指定了 `response_format={"type":"json_object"}`，但系统提示词没有明确写出 JSON。根据[百炼结构化输出文档](https://docs.modelstudio.console.alibabacloud.com/en/model-studio/qwen-structured-output)，请求消息需要包含该关键字。现已在系统消息中加入明确输出要求。用户不需要修改日常输入。

这与网关缺少编辑路由是两件事。若 `/api/v1/journal/edit-suggestions` 返回 404，请先部署并验证路由。模型返回的 404 映射为服务端 503 及 MODEL_UNAVAILABLE。模型认证失败也不会要求用户反复登录微信。收到残缺的模型响应时拦截错误并保留草稿。

- 新增 26 个用例。变更前 19 个失败，变更后 26 个通过。写作、编辑、问答、语音及相关联调合计 216 个定向用例通过。使用团队编译后的客户端重跑七组本地 HTTP 联调，通过。模型回答与微信身份兑换为受控样本。
- 开发者工具、部署前检查和真实内容验收详见[本版联调记录](../../../docs/recordings-0.4.127/README.md)。线上真实账号、模型质量与图文效果仍要单独验证。以下历史条目只说明当时的状态。

## 0.4.28复查（2026-11-30）

00:25北京时间对默认公开入口只读GET：手帐capabilities/suggestions为404/404，出行trip-plan为405，视觉readyz为200。用户Windows本机18200助手返回configured=true、qwen-plus和qwen3-vl-plus。后者仅证明本机配置，不代表手机网关路由或供应商生成已验收。

Qwen运行在阿里云；当前手机代码把团队业务服务用作鉴权、额度和Key保管的转发网关，不在该服务器本地运行Qwen。网关可以独立部署为CPU服务或serverless。朋友维护的视觉服务器可正常运行，同时缺少当前写作入口；需核对活动Caddy/NGINX分流和实际业务进程，不能据404确定具体哪一层陈旧。

当前源码已有writing router及代理分流配置。维护者可先分别对业务上游与公开入口执行无凭据GET `/api/v1/journal/capabilities`和`/api/v1/journal/suggestions`，期望401/405；上游正常而公开404时检查入口分流，两处均404时核对正在运行的源码版本。再按下方原有部署流程保留数据库、身份与安全配置，使用正常用户会话验证capabilities和一次明确生成。本轮没有操作生产环境，也没有要求用户重填本机Key。

---


## 0.4.16续修交接（2026-11-28）

02:31:36北京时间只读GET：写作suggestions／capabilities仍404／404；视觉200 ready；出行GET405；音频404。以下历史检查保留，按本次时间理解当前状态。客户端升级不能代替活动业务／代理部署，未执行服务端更新或密码修改。

本轮业务还新增`DELETE /api/v1/community/publications/{record}/identification/vote`，只撤当前用户的票，开放期间幂等；采纳后409，不可见／屏蔽404，匿名401。`/mine`和`/bookmarks`增加与列表一致的互动计数及投票汇总，不改数据库结构。维护者应连同当前业务源码部署，双账号验投票／改投／撤票／重复撤票及楼主采纳；旧服务404／405时客户端保留原票并提示更新。完整说明与测试证据见`miniprogram/docs/INTERACTION-0.4.16.md`。写作的无凭据405／401、普通会话capabilities200及一次明确生成仍按下方步骤独立验收。

---

2026-11-27。客户端0.4.14候选；本页是部署交接，未执行生产更新。基于团队已合并PR26后的main，仅移入经测试的writing/config改动，保留团队视觉等其他后端。16:55:40北京时间只读GET再次确认：手帐suggestions与capabilities均404，出行GET405，视觉readyz502。

## 两个独立问题

11:21:45北京时间只读GET：公网 /api/v1/map/trip-plan 返回405，而 /api/v1/journal/suggestions 返回404。出行路由存在，当前公开入口没有提供手帐路由。共享API账号不会把新的FastAPI路由部署到运行进程。维护者需核对活动反向代理上游、实际业务checkout/镜像及writing router版本。

源码另有配置割裂：出行读TRIP_API_KEY/TRIP_WORKSPACE，手帐读QWEN_API_KEY/QWEN_BASE_URL。0.4.8在BusinessSettings补共享回退：缺少QWEN key时复用TRIP key，反向亦然；有TRIP_WORKSPACE且未显式设置QWEN_BASE_URL时复用其北京workspace端点。明确配置的写作覆盖保留。全部环境变量均带 BIRD_BUSINESS_ 前缀。

## 维护者最小步骤

1. 部署当前完整业务源码到活动业务服务；保留数据库、媒体、微信身份/签名配置与现有进程管理。按实际部署入口重启后核对运行commit。不要依靠用户Windows上的个人SSH隧道替代共享服务。
2. 在服务端原有安全配置保留 BIRD_BUSINESS_TRIP_API_KEY、BIRD_BUSINESS_TRIP_WORKSPACE；需要独立覆盖时才设置 BIRD_BUSINESS_QWEN_API_KEY、BIRD_BUSINESS_QWEN_BASE_URL。不能把密钥放入小程序、截图或Git。BIRD_BUSINESS_QWEN_TEXT_MODEL 默认qwen-plus；BIRD_BUSINESS_QWEN_MODEL 默认qwen3-vl-plus。同账号仍需对应模型权限。
3. 无凭据GET手帐suggestions应405；capabilities应401而非404。再用普通用户正常短会话GET /api/v1/journal/capabilities，要求200/no-store/configured=true与预期textModel/imageModel。capabilities不调用模型、不输出key。
4. 在小程序登录本人账号，实际发送一次本人原文、一次主动选图写作。确认先预览再应用，取消保留草稿；文字和视觉模型分开验。收费模型请求由实际测试者/维护者在自己的服务权限下执行，本轮未代执行。
5. 校内Wi-Fi、校外Wi-Fi、移动数据分别复验。视觉GPU502与BirdNET音频404是另两个服务的问题，不阻挡独立写作联调。

## 错误阶段

| 现象 | 排查 |
| --- | --- |
| IMAGE_PREPARATION | 本地画布或照片读取；尚未发送请求，原文/照片保留。 |
| 业务404 | 活动业务版本/反向代理路由，不能当作用户GPS或VPN问题。 |
| 业务401 | 正常微信短会话刷新，不用后台管理员密码代替移动token。 |
| NOT_CONFIGURED | 活动进程实际加载的共享配置是否存在，不打印其值。 |
| PROVIDER_AUTH / MODEL_UNAVAILABLE | 同地区/workspace、模型授权与模型ID。 |
| PROVIDER_INPUT | 检查模型支持与请求参数，保留requestId，不将供应商私密错误直接回传。 |
| RATE_LIMITED / TIMEOUT | 用户/全局配额或上游状态；保留原稿，不自动无限重试。 |

请求使用非思考模式、JSON Object且系统提示包含JSON；Qwen-Plus和Qwen3-VL-Plus官方文档支持该结构化输出模式。服务端继续校验字段/长度/照片边界。静态契约检查不等于真实账号调用成功。

依据（2026-11-26查阅）：https://www.alibabacloud.com/help/en/model-studio/qwen-structured-output 。豆包独立研究见 miniprogram/docs/PHONE-FEEDBACK-0.4.8.md；未用更换模型掩盖当前缺失路由。
