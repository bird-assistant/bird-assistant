# 0.4.108取景源码复查

以下是生产WXML/WXSS和Page动作在WebKit中的源码投影，用真实解码的自制H.264诊断画面代替相机像素。不是微信真机截图、手机FPS或鸟种识别结果；图中已明确标注未运行鸟种识别。彩条是压力画面。明暗两主题及390×844、375×600、844×390逻辑窗口分别检查。

![源码视图](overview.jpg)

![浏览器回调开销](callback-work.png)

独立截图审查发现竖屏快门文字被Tab圆钮挡住：修复前12处实际文字相交，修复后18视图为零。暗色横屏缩放文字原对比约1.05:1，修正后的实测值见验证JSON。运动视频实际解码推进，两个相机面板均无背景模糊；横屏工具区可滚动，快门独立固定。

[截图/哈希](screenshot-manifest.json) · [精确检查](../../VERIFICATION-0.4.108.json) · [交付及边界](../../DELIVERY-0.4.108.md)。evidence保留旧源码、失败回归、当前完整检查、压力/实际HTTP/JPEG及本地CPU检测报告，inputs含自制视频/解码帧及DAVIS署名。旧后端评测版本0.4.98仅是脚本元数据，本轮客户端0.4.108。真实相机采集、原生合成、文件接口、帧率、发热和部署验收仍开放。

复现入口：npm run verify；camera-async-04108.test.cjs可通过BIRD_CAMERA_BEFORE_SOURCE载入解压的旧模块（预期19失败），camera-workload-04108.mjs接受输出目录和绝对输入路径JSON，BIRD_CAMERA_BEFORE指向旧源码，BIRD_PLAYWRIGHT_MODULE指向Playwright。camera-pressure-04108.cjs做受控生命周期压力；review-identification-0499.cjs做生产动作投影（camera-profiles.json，BIRD_CAPTURE_LIFECYCLE=1）。另用BIRD_CAPTURE_MODEL_ONLY=1、BIRD_CAPTURE_KEEP_HTML=1、BIRD_CAMERA_SURFACE_FIXTURE=1保存诊断HTML；历史model-only日志名不代表运行模型，fixture明确关闭模型轨迹。camera-surface-04108.mjs接受HTML根目录、真实视频和输出目录。先完成编译再运行投影，避免共用.test-build竞争。真机需结合现有队友视频。
