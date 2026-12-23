# 羽迹 0.4.146 · 绘本小鸟头像

登录后进入「我的 → 编辑资料」，点大头像或「更多」即可选择。保留 6 个原选项（含昵称首字），新增 16 只小鸟。最近选中的头像在快捷栏可见。选中只改草稿，点「保存修改」再写入账号。已有头像不会自动更换。本轮未改地图、徽章、头像框、识别和手帐。

![浅色主页、深色头像选择与编辑资料](Avatars.jpg)

## 联调和上线顺序

1. 请同步本分支的业务后端 `backend/src/bird_business/social.py` 和客户端资源。无需变更数据库表。账号接口 `GET /api/v1/community/account` 和 `PUT /api/v1/community/account/identity` 在顶层返回 `"avatarSet":"birds-v1"`，`PUT /api/v1/community/account` 接受 22 个预置 ID，未传头像字段时保留原值。头像框沿用既有接口，和头像分开保存。
2. 服务尚未升级时，绘本小鸟只供预览。此时保存昵称或隐私仍使用所选经典头像。升级后重新进入资料页，账号缓存最长 30 秒。旧客户端缺少新图片时可能显示昵称首字，跨账号验证请用同一新版客户端。
3. 在微信开发者工具完整编译，复查代码质量和包体，再用手机预览。浅色与深色分别试选、下滑关闭、返回、取消。检查小屏最后一排和昵称首字。保存一只非首排小鸟，重进「我的」，换另一个新版账号检查鸟友主页和私信。核对鸟友号、隐私、头像框和徽章未被改动。未部署或未真机验证前，演示中不要把试戴当成保存成功。

## 复核记录

- 小程序 `npm run verify` 通过 2,567 项测试，WCC 编译 76 个模板，WCSC 编译 89 个样式文件。`npm run preflight` 通过。业务后端 `tests/test_community.py` 54 项通过，含 22 个选项的保存与另一账号读取、缺省字段和非法值校验。
- 38 种窗口 × 两种主题 × 编辑及注册 × 展开及收起，共 304 个源码投影视图。头像选项触控宽度最小 48 px，按下和松开时圆角一致，未发现选项相互遮挡、图片缺失或末行不可达。另查看了主页、布置主页、私信、旧服务预览和拖动状态。预览图为 404 × 890 浏览器投影，使用示例数据、模拟微信胶囊与开关。尚未真机验收或部署服务。
- 16 张 160 × 160 JPEG 合计 77,049 字节，放在主包供多个页面离线共用。主包离线估计 1,645,536 字节，仍有主包大小和图片音频体积两项提示。以开发者工具实际结果为准。

## 图片来源与复核依据

按组内羽迹标志的配色和笔触生成的 B 版 4 × 4 原画，使用 OpenAI 图像生成。原画 SHA-256 为 `993accdf99b31c81903246efef6a2b7a35fd7842f1deede4de753b56307944a5`。取各格中心 310 × 310 像素，缩至 160 × 160，JPEG 质量 81。头像是插画，不用于物种识别。三张预览输入和相关客户端文件的 SHA-256 如下。

```text
135ead383eb792776fb4d7f8a4d3d339c31f858fe4d7dce410596648a931f39e  renders/light/personalHome-p-404x890-2x.png
72221223632e7b77f9b7828ac1425bbce07d2ecb9a56a54b2bee7a6678f1559d  open/dark/accountEdit-p-404x890-2x.png
8ec5bcc2c3a8e317b0acc667fd07f50cec65cfd65b1704f549b008b7ee7451bf  picked/light/accountEdit-p-404x890-2x.png
6393ec63398cad45c61e566a3cb7ea3e9518ddb10bcf74134befd2a2c9eb67e4  field/social/index.wxml
a6c39b2ad261d1aa1d75887430202c3905cbc02cc5511146ff56162a4aa0b408  field/social/index.wxss
94ddf37d67b27a334435f598692568fcc74b1bc2e749f6bf7e4e654c104ddeeb  pages/profile/index.wxml
ec3c960fea7506f43df6518aafe081ffb552ac1bfcd6601732f2b106e7e6a8c0  components/profile-avatar/index.wxml
460c5a6453e75d693140839dc5eb7cee870959d0ca3f03952297b31c1d9a0536  services/profile-portraits.ts
```
