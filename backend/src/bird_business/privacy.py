"""Self-contained static privacy policy page for Android store / ICP compliance."""

from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import HTMLResponse

router = APIRouter(tags=["compliance"], include_in_schema=False)

PRIVACY_HTML = """<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>羽迹（Yuji）隐私政策</title>
<style>
  :root{--bg:#f8f8f1;--paper:#ffffff;--ink:#193b33;--sub:#4d6b62;--accent:#07654e;--line:#dbe5df}
  *{box-sizing:border-box}
  body{margin:0;padding:24px 16px 56px;background:var(--bg);color:var(--ink);
       font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans SC",sans-serif;
       line-height:1.72}
  main{max-width:760px;margin:0 auto;background:var(--paper);border:1px solid var(--line);
       border-radius:18px;padding:28px 24px;box-shadow:0 4px 20px rgba(7,101,78,.05)}
  h1{margin:0 0 6px;font-size:24px;color:var(--accent)}
  .meta{color:var(--sub);font-size:13px;margin:0 0 20px;padding-bottom:14px;
        border-bottom:1px solid var(--line)}
  h2{margin:22px 0 8px;font-size:17px;color:var(--ink)}
  p,li{font-size:15px;margin:6px 0}
  ul{padding-left:20px}
  .card{background:#f1f6f3;border-radius:12px;padding:12px 14px;margin:12px 0;font-size:14px}
  footer{margin-top:28px;padding-top:14px;border-top:1px solid var(--line);color:var(--sub);font-size:13px}
</style>
</head>
<body>
<main>
  <h1>羽迹（Yuji）隐私政策</h1>
  <p class="meta">更新日期：2026 年 12 月 27 日 · 适用客户端：羽迹 Android 应用与羽迹微信小程序</p>

  <div class="card">
    <strong>核心原则：本地优先、显式授权、最小收集。</strong>
    羽迹默认在您的设备本地离线保存观鸟记录、手帐、随手记与相遇原件，仅在您明确触发联网功能时才向羽迹服务端发送必要数据。
  </div>

  <h2>一、我们如何收集与使用信息</h2>
  <ul>
    <li><strong>离线观鸟与手帐</strong>：拍照/相册选图离线识别、本地 2,153 种名录检索、
      本地手帐与随手记均在设备本地运行，不会自动上传。</li>
    <li><strong>账号登录（可选）</strong>：当您使用鸟友号（独立账号密码、微信登录或连接码）
      参与讨论、私信或云同步时，我们仅保存身份标识符、加盐哈希密码（scrypt）与令牌摘要，
      不存储明文密码。</li>
    <li><strong>在线识别与 AI 辅助（显式确认）</strong>：仅在您主动点击「在线复核」「BirdNET」「AI 找鸟/出行」
      「AI 排版/听写」并确认后，才上传当次所选去元数据图片副本或 1–60 秒单声道音频片段。</li>
    <li><strong>位置与地图（按需触发）</strong>：定位仅在您主动点击定位按钮时获取一次，不进行后台持续定位。
      街道/卫星底图、地名搜索与区县反查由羽迹服务端代理完成，不向客户端暴露第三方密钥。</li>
  </ul>

  <h2>二、设备权限说明</h2>
  <ul>
    <li><strong>摄像头权限（CAMERA）</strong>：仅用于应用内拍照与实时观鸟取景；
      拒绝后仍可使用相册选图与手动记录。</li>
    <li><strong>麦克风权限（RECORD_AUDIO）</strong>：仅用于现场采集 1–60 秒鸟鸣或语音笔记；
      拒绝后仍可导入已有音频文件。</li>
    <li><strong>位置权限（ACCESS_FINE_LOCATION / ACCESS_COARSE_LOCATION）</strong>：
      仅用于地图定位与附近鸟讯筛选；拒绝后仍可手动拖动地图选点。</li>
    <li><strong>网络权限（INTERNET）</strong>：仅在您允许联网后访问 <code>api.auroraliu.cn</code>
      获取公开鸟讯、底图与社区服务。</li>
  </ul>

  <h2>三、第三方服务说明（均由羽迹服务端代理调用）</h2>
  <ul>
    <li><strong>腾讯位置服务</strong>：用于地图静态底图、关键词地名建议与行政区划逆地理编码
      （附带服务端本地离线区划兜底）。</li>
    <li><strong>阿里云通义千问（DashScope）</strong>：用于观鸟出行规划、找鸟线索检索、手帐单页/整册辅助排版与语音转写。</li>
    <li><strong>懂鸟识别接口 / BirdNET 服务端模型</strong>：
      用于用户显式发起的在线鸟类照片复核与鸟鸣识别。</li>
  </ul>

  <h2>四、您的数据权利与退出注销</h2>
  <ul>
    <li>您可随时在「我的 → 本机存储」导出或删除本地手帐、相遇报告与原件，
      或在「本机数据与联网」关闭联网并清除本地缓存。</li>
    <li>您可随时退出登录、撤销所有活跃设备会话或解除微信小程序与安卓设备的配对连接。</li>
    <li>如需导出云端账号数据或申请永久注销账号，可通过应用内反馈或联系项目维护团队处理。</li>
  </ul>

  <footer>羽迹（Bird Assistant / Yuji）开发团队 · 服务地址：https://api.auroraliu.cn:8080</footer>
</main>
</body>
</html>
"""


@router.get("/privacy", response_class=HTMLResponse)
@router.get("/privacy/", response_class=HTMLResponse)
def privacy_policy() -> HTMLResponse:
    return HTMLResponse(
        content=PRIVACY_HTML,
        headers={
            "Cache-Control": "public, max-age=3600",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'",
        },
    )
