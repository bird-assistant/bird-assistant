# 0.4.101 实际源码图集与视频

![核验概览](review-overview.jpg)

[源码交互MP4](source-interactions.mp4)：双主题27阶段；生产Page动作，原生／查询／存储接口受控适配，手帐建议为受控提案。真实本地CPU照片／声音回放单独标注。节奏用于审阅，不是原生性能实录。

[5.833秒导入诊断片](import-mallard-diagnostic.mp4)：H.264完整解码，真实元信息经过生产导入验证。12fps诊断播放，原始时间戳未知。当前小程序可私人保留，但未实现导入视频识别。

| 文件 | 边界 |
| --- | --- |
| [媒体修复前后](media-controls-comparison.jpg) | 相同受控状态的旧／新源码裁剪，44px热区分离 |
| [当前媒体](media-actions-after.jpg) | 完整源码投影，候选为受控样本 |
| [真实CPU照片结果](photo-local-cpu.jpg) | 真实检测／HTTP／解析；鸟种分类关闭 |
| [已知声音误判](audio-noise-wrong-candidate.jpg) | BirdNET在−20.4dB合成风噪下误报鸮类；R1034开放 |
| [手帐暗色建议](journal-ai-dark-preview.jpg) | 滚动后的建议／应用控件；不代表真实Qwen质量 |
| [应用](journal-ai-applied.jpg)／[撤销](journal-ai-undo.jpg) | 生产手帐动作，名称保留 |
| [横屏](landscape-review.jpg) | 受控源码窗口，不是真机 |

鸟图／视频帧来自DAVIS 2017 trainval诊断素材；保留[0.4.100出处](../identification-0.4.100/README.md)及[回放方法／限制](../../testing/motion-replay-0.4.100.md)。原始素材权利与署名不变，本报告不另行授予素材许可。不提交模型权重或原始第三方音频；BirdNET与录音说明保留在后端／预研NOTICE。受控候选文字不作为生物鉴定结果。

R1039修复后，全部最终截图均重新生成；每次视觉运行先检查页面与嵌套组件计算色，避免CSS规则未生效却继续出图。
