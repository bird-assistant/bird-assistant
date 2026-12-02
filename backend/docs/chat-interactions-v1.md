# 消息引用、表情回应与转发预览：联调说明

本变更基于团队 main e85726d，独立于写作策略 PR #44；没有部署服务，也没有发送真实聊天消息。对应小程序开发候选为 0.4.49。

## 行为

- 私信和群聊发送可带 `replyTo`。服务端检查原消息属于同一会话，且发送者当前有权读取。幂等重试同时比较原文、卡片与引用目标，目标变化返回 409。
- 历史消息的 `reply` 由服务端解析，包含昵称、短摘录与 `available`。管理员移除或失去可见性后，仅返回不可用状态，不继续泄露原文。引用旧版转发消息也不显示消息体中的 JSON 封装。
- 每位成员对同一消息保留一种回应，重复 PUT 不累加，换表情替换，DELETE 撤销。私信关系、屏蔽、群成员资格及入群时间限制与读消息一致。群系统通知和被管理员移除的消息不接受新引用或回应。
- 新 `publication` 卡片引用审核通过的公开内容，区分发现、讨论帖和照片手帐；读取时重新检查公开状态。原有 observation/journal/location/post 卡片与旧客户端仍可用。
- 256×256 JPEG 预览使用独立鉴权路由。公开内容撤回后预览立即不可读；响应为 private/no-store，不公开原照片路径、EXIF 或账号令牌。

## 协议

`GET /api/v1/community/capabilities` 以及私信/群聊历史的 `features` 增加：

```json
{"messageReplies":1,"messageReactions":1,"chatThumbnails":1,"typedForwardCards":2}
```

发送消息新增可选字段：`{"body":"回复正文","reference":"客户端幂等键","replyTo":"msg_…"}`。

- `PUT /api/v1/community/chat-messages/{message}/reaction`，正文 `{"emoji":"bird"}`；可选 like/love/laugh/wow/sad/bird。
- `DELETE /api/v1/community/chat-messages/{message}/reaction`，返回当前聚合结果。
- `GET /api/v1/community/chat-media/{message}/thumbnail`，权限与会话图片一致。
- 新转发：`card:{"kind":"publication","id":"map_…或post_…"}`。前端发送正常短消息体，不再把新卡片状态编码进消息体 JSON。

数据库启动时仅新增 `chat_replies`、`chat_reactions` 表。解散群聊及管理员移除消息会清理对应元数据；既有消息、媒体、发布记录不做破坏性迁移。旧服务不具备上述能力时，0.4.49 隐藏引用/表情入口；已有引用草稿仍保留，可取消引用后普通发送。旧服务仍可使用既有 post 卡片转发讨论帖，发现转发需新协议。

## 验证与未完成项

- 完整 CPU 测试：568 passed，53 skipped，覆盖率 87.97%；Ruff 通过。
- 新测试覆盖私信/群聊、幂等冲突、跨会话/旁观者/屏蔽/入群前记录、管理员移除、回应替换撤销、公开状态变化、预览尺寸和解散群聊清理。
- 小程序具备长按操作、快速双击表情选择、独立取消的引用栏、账号/会话隔离草稿、延迟响应保护与最多两路并发的近期 12 张预览。
- 尚未证明真实微信上的长按/双击手感、原生键盘与弹层衔接，也未验证线上部署。多页手帐的互动发布/收藏权限、音视频手帐和 MP4 导出不在此协议内；当前“手帐”卡片仍是发送者明确选出的静态成品图。
