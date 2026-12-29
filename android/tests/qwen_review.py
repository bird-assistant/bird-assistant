"""Build the offline screen review from two field.py runs and the feature tests.
Usage: python tests/qwen_review.py OLD_FIELD NEW_FIELD OUTPUT.html [DEVICE_SHOTS]
Requires ImageMagick. Only use synthetic accounts and scrubbed emulator fixtures.
"""
import base64
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from routes import inventory

base = Path(__file__).resolve().parents[1] / '.build'
old, new, target = map(Path, sys.argv[1:4])
groups = {
    '千问助手': [('工具入口','assistant/393-tools'), ('检查服务配置','assistant/393-status'), ('未登录','assistant/320-guest')],
    '逐图成页': [('按顺序选图','assistant/393-selection'), ('建立本机封面','assistant/393-start'), ('封面建议','story/cover'),
        ('第 2 页','story/inside'), ('修改图注和内页','story/edit'), ('更新预览','story/revised'),
        ('窄屏','story/320'), ('横屏','story/812'), ('无网络试排','story/local')],
    '图注与改写': [('看图写图注','story/caption-review'), ('设置目标','coauthor/393-assistant'),
        ('核对将发送的内容','coauthor/393-sources'), ('按项取舍','coauthor/393-review'), ('小屏深色','coauthor/320-review'),
        ('输入法缩小视口','coauthor/393-editRequest-ime')],
    '随手记': [('选中原文提问','writing/393-ask'), ('核对引用','writing/393-citations'), ('深色模式','writing/320-citations')],
    '帖子帮写': [('起草','coauthor/393-composer'), ('鉴定求助','coauthor/393-forum'), ('选择手帐参考页','coauthor/393-book'),
        ('核对数量与不确定性','coauthor/393-proposal'), ('输入法缩小视口','coauthor/393-writeMore-ime')],
    '出行与识别': [('保留指定行程','itinerary/route-393'), ('窄屏清单','itinerary/route-320'),
        ('识别入口','review-identify/start-393'), ('同图切换目标','review-identify/review-393'), ('保存依据','review-identify/record-393')]
}
paths = {v:base/(v+'.png') for rows in groups.values() for _,v in rows}
if len(sys.argv)>4:
    groups['Android 9']=[('系统图库','chosen'), ('选中照片','checked'), ('建立手帐','started'),
        ('升级后重新打开','edit25'), ('排版预览','plan25'), ('离线试排','localready')]
    paths.update({v:Path(sys.argv[4])/(v+'.png') for _,v in groups['Android 9']})
names = dict(pair.split('/') for pair in """
home/首页 guide/鸟类图鉴 bird/鸟种资料 compare/鸟种对比 map/鸟讯地图 plan/出行清单
journal/我的手帐 studio/手帐编辑 readBook/阅读手帐 received/鸟友手帐 receivedRead/只读手帐 sharedRead/会话手帐 vault/私人共享 export/分享预览
focus/识别 identify/确认鸟种 encounter/相遇对照 encounterRepair/素材修复 edit/编辑观察 record/观察详情
chat/鸟友讨论 composePost/发讨论 post/讨论详情 consent/公开确认 saved/我的收藏 inbox/消息 flock/通讯录
thread/会话 actions/消息操作 quote/引用回复 pair/账号连接
user/我的 calendar/观察日历 seen/观察鸟种 stars/鸟种收藏 notes/随手记 media/我的素材 storage/本机存储 privacy/隐私 help/操作指南 credits/资源许可
""".split())
assert len(names)==41
for version,folder in [('0.5.22',old),('0.5.25',new)]:
    for theme in ['light','dark']:
        for key in names:
            paths[version+theme+key]=folder/f'360-{theme}-{key}.png'
def encode(key):
    result = subprocess.check_output(['magick',str(paths[key]),'-resize','720x1500>','-strip','-quality','88','webp:-'])
    return key,base64.b64encode(result).decode()
with ThreadPoolExecutor(max_workers=3) as pool:
    images=dict(pool.map(encode,paths))
payload = json.dumps(dict(groups=groups, names=names, paths=inventory(), images=images),ensure_ascii=False).replace('<',r'\u003c')
document = Path(__file__).with_suffix('.html').read_text(encoding='utf-8')
target.write_text(document.replace('/*CAPTURES*/',payload),encoding='utf-8')
print(len(images),'screenshots,',len(names),'matched states,',len(inventory()),'mini-program entries')
