# 0.5.18 · 从小程序到安卓的交互复核

[逐页清单](routes.md) 按 app.json 的 41 个入口索引。同一入口可能包含多种状态，多个入口也可能共用一个安卓页面。图中为打包界面和测试数据。绿色坐标网格用于校验面板与标记的位置，不能据此判断腾讯瓦片速度。

## 鸟讯与观察

![预览、展开、旧版定位和新版定位](locate-0518.jpg)

从左到右依次为单条鸟讯、展开后的观察列表、0.5.17 定位第二条、0.5.18 定位第二条。

- 小程序依据为 [地图模板](../../../miniprogram/miniprogram/travel/components/field-map/index.wxml)、[定位与锚点](../../../miniprogram/miniprogram/travel/components/field-map/index.ts) 和 [最终样式](../../../miniprogram/miniprogram/travel/components/field-map/index.wxss)。核对最后生效的 record-focused 规则、recordAnchor 与 _focusSeq。
- 在安卓 [地图](../../web/atlas.js) 点「定位」，确认目标行高亮，左右逐渐透明。列表按原顺序滚动到该行，接近末尾时停在可滚动范围内，末行下方不补空白。重新定位取消上一次移动。手指接管时停止自动滚动。「查看本区域」解除锁定。
- 快速横滑两次后立刻上拉，再让服务器以新顺序返回记录。检查选中的记录编号。只看行号会错过这个问题。缩放中途接着拖动地图，圆标与底图应保持对齐。
- 360 × 760 窗口中定位第三条，面板顶部始终为 357 px。相对列表顶端的偏移从 140 px 依次变为 93、57、32、16、6、2、1、0 px，采样间距为 32 毫秒。开启减少动态后直接到位。

## 鸟种资料与讨论

![旧版和新版图鉴竖图、新版宽图和全屏](camera-0518.jpg)

[原图鉴](../../../miniprogram/miniprogram/components/guide-card/index.ts) 按内容区域计算照片上限。[安卓图鉴](../../web/field-pages.js) 使用当前照片的固有比例和可见区域计算宽高，去除衬底和圆角。竖图滑到宽图时，下面的来源与资料一起上移。断网重试只替换失败图片。核对署名信息和照片序号随图变化。

![旧版讨论与新版网格、第二张原图、背面](forum-0518.jpg)

[原讨论页](../../../miniprogram/miniprogram/pages/community/index.wxss) 的单图比例为 3∶2，多图参考 [公共样式](../../../miniprogram/miniprogram/app.wxss)。安卓列表内单图居中裁切，两张和四张采用两列，其他多图采用三列。列表最多显示九格，多余数量标在末格。「本页图集」仅汇总当前页的全部照片。测试时先点第二格，再滑动、放大和返回，确认序号与原图一致。

[翻面](../../web/discussion.js) 区分照片、手帐预览与音视频。照片背面保留模糊暗底，区分文件记录和作者填写。没有公开参数时显示照片信息。手帐预览只放大。窄长图的操作区移到照片下方，避免盖住图像。快速反向操作需从当前角度接续。另用 tests/flip.py 核对旋转过程的四角是否超出容器。

![私人观察横屏前后](landscape-0518.jpg)

横屏检查时发现私人观察照片和附件预览仍有衬底。上图为调整前的私人观察，下图为调整后。两处均按原比例居中，最高占视窗的 42%，并检查照片实际尺寸、透明背景和直角。附件栏、鸟讯行和列表中的缩略图仍保留裁切。

## 讨论草稿

![编辑、多份草稿和九张照片](writing-0518.jpg)

[小程序草稿](../../../miniprogram/miniprogram/services/post-draft.ts) 和 [安卓草稿](../../web/social.js) 均可切换多份内容。安卓只在当前会话中保留，退出账号、关闭应用或进程被回收后不保证恢复。新建、切换、删除前确认、发布和失效附件清理需分别检查。发布后其他草稿的文字、附件、相机参数和署名状态保持独立。失败时回到可编辑状态。

## 标题栏、分栏和返回

- 以 [小程序弹性分栏](../../../miniprogram/miniprogram/services/elastic-tabs.ts) 对照 [安卓动效](../../web/motion.js)。切换时先伸展前缘，再让尾部追上。中途反向切换时从当前指示条位置继续。右侧分类索引也要能到达末项。
- 五个主页面比对标志的位置、标题基线、两侧留白和按钮点击区。滚动过程中检查固定标题下方的实际点击对象，避免分组标题盖住搜索框。
- 子页面进入和返回方向相反。离场内容立即停止接收触摸。检查减少动态、软键盘缩小可见区域、横屏和连点返回。视窗模拟不能替代实体输入法。

在 Android 9 的 WebView 66 下，翻页后曾发现整个页面保持 0.87 的透明度。旧版内核跳过页面整体淡入，并限时释放卡住的装饰动画。运行 tests/legacy_motion.py 把动画冻结在首帧，再核对页面、指示条、弹层、照片与地图能否回到最终位置。

## 重现

在 android 目录构建预览包。构建会重建 .build，先保留上版截图。tests/field.py 覆盖五种尺寸与两种主题，tests/routes.py 校对入口。tests/sighting_motion.py、tests/media_geometry.py、tests/navigation_motion.py、tests/post_drafts.py、tests/photo_recovery.py 和 tests/top_slots.py 分别校验上述交互。node tests/guide.cjs 直接读取打包后的 FieldKit，检查分类、搜索、分页与收藏顺序。

先完成 tests/field_review.py 引用的页面流程，再运行 python tests/motion_frames.py 采集四组动画。使用 python tests/field_review.py 旧版截图目录 .build/field review.html cache 导出离线对照页。旧版截图目录指上版的 .build/field。动画回放按浏览器时间轴采样，不能用于估算真机帧率。

在离线复核页点开图片后可左右滑动。出现「切换到」时，可直接切换同一组条件下的前后版本。用 python tests/review_player.py review.html 检查离线解码、切换、滑动、回放、逐帧和窄屏操作区。

用 tests/publication_roundtrip.py 在临时本地服务创建两名用户，按 Main.java 的路径读取照片。验证图片确实加载、回复置顶、改署名冲突、重新审核期间公开照片返回 404，以及通过后原图、参数和回复仍在。该脚本不向线上平台发帖。

### 用截图检查实际颜色

运行完 tests/top_slots.py 和 tests/motion_frames.py 后，执行 `python tests/paint.py`。只检查布局坐标无法发现父元素半透明或渐变下面仍有实色块。检查脚本读取原始 PNG，避开标志最外侧的抗锯齿边缘。同一尺寸、同一主题下的 12 种状态均与首页逐像素比较。6 种窗口、2 种主题合计 144 次核对通过。

另取定位前后两张图。在原先空白的地方检查选中行的上下两端，33 条横向扫描线均从纸面颜色逐渐过渡到绿色，再渐隐至纸面颜色。按百分比从左右两侧向内采样。若恢复成实色圆角背景、选中色完全消失或延伸到下一行，此项会失败。
