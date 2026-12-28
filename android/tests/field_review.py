"""Offline 0.5.21/22 visual review. Run field.py on both revisions and field_map.py on 0.5.22.
Run the flows listed in routes.py, observations.py top_slots.py and motion_frames.py on the new build."""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import subprocess
from review import names, sizes
from routes import android, inventory

actions = {
    'list': '本区域观察', 'record': '观察详情', 'bird': '鸟种资料', 'places': '出现位置',
    'related': '关联鸟讯', 'search': '找鸟', 'found': '五种鸟的地点', 'filtered': '筛选结果',
    'detail': '地点详情', 'fold': '收起面板', 'insight': '观鸟线索', 'habitat': '生境与月份',
    'advice': '推荐地点', 'trip': '出行顾问', 'keyboard': '输入区域缩小', 'answer': '行程建议',
    'nearby': '附近鸟讯'
}
windows = {393: '393 × 890 · 浅色', 320: '320 × 568 · 深色', 812: '812 × 375 · 浅色', 680: '680 × 791 · 深色'}


def build(previous, current, output, cache, emulator=None):
    cache.mkdir(parents=True, exist_ok=True)
    files = {}
    for tag, root in [('21', previous), ('22', current)]:
        for name in names:
            for width in sizes:
                for mode in ('light', 'dark'):
                    key = f'{width}-{mode}-{name}'
                    files[f'{tag}-{key}'] = root / (key + '.png')
    for width in windows:
        for step in actions:
            key = f'{width}-{step}'
            files[key] = current.parent / 'field-map' / (key + '.png')
    extra = {}
    root = current.parent
    def sample(group, caption, path):
        key = 'extra-' + str(len(extra))
        extra[key] = [group, caption]
        files[key] = root / (path + '.png')
    for path, label in [
        ('map-follow/393-center','拖图后取靠近中心的鸟讯'),('map-follow/393-one','同一地图 · 仅一条观察'),
        ('map-follow/393-empty','移到暂无记录的区域'),('map-follow/393-many','记录多时列表滚动'),
        ('map-search/320-typing','搜鸟种与翻页'),('map-search/393-folded','收起筛选栏'),
        ('map-options/393-layers','底图与筛选'),('map-options/320-scope','按鸟讯来源筛选'),
        ('map-options/393-saved','管理收藏地点'),('map-search/320-pin','拖动或点按选址'),
        ('cover-library/393-home','首页轮换封面'),('cover-library/393-picker','自动轮换与固定封面'),
        ('cover-library/320-search','按鸟名查找封面'),('cover-library/393-local','从首页打开同一图鉴'),
        ('guide/393-catalogue','分类名录与索引'),('guide/393-family','展开科与属'),
        ('field-map/393-filtered','找鸟与筛选结果'),('trip-origin/393-advisor','地图进入出行顾问'),
        ('trip-origin/320-origin','直接在图上选择出发地'),('trip-origin/393-plan','返回时保留计划'),
        ('photo-intake/393-confirm','确认后再替换观察草稿'),('slow-photos/393-pending','下一张载入前保留当前照片'),
    ]:
        sample('0.5.22 新增',label,path)
    for path, label in [
        ('field/360-light-home','首页'),('home/picker-412','封面选择'),
        ('field-map/393-list','本区域观察'),('field-map/393-filtered','找鸟结果'),
        ('field-map/393-places','出现地点'),('field-map/393-bird','鸟种资料'),
        ('guide/393-catalogue','图鉴索引'),('guide/393-family','科与属'),
        ('field-map/393-trip','出行顾问')
    ]:
        before = previous.parent / (path + '.png')
        if before.is_file():
            sample('地图与图鉴 · 两版切换',label+' · 0.5.21',str(before.resolve().with_suffix('')))
            sample('地图与图鉴 · 两版切换',label+' · 0.5.22',path)
    for path, label in [
        ('discussion/393-capture','拍摄与导入'),('discussion/320-capture','窄屏附件菜单'),
        ('sent-media/393-entry','本机与已发素材'),('sent-media/393-list','已发附件管理'),
        ('sent-media/393-parts','逐个另存'),('sent-media/320-ask','撤回确认'),
        ('cloud-shelf/393-consent','备份范围'),('cloud-shelf/393-saved','云端副本'),
        ('cloud-shelf/320-merge','恢复前核对'),('observations/393-light-library','私人观察'),
        ('observations/320-dark-take-home','取回与位置选择'),('observations/393-light-record','单条管理'),
        ('observations/320-dark-remove','确认移除'),('reminders/393-entry','后台提醒'),
        ('reminders/320-denied','通知权限受限'),('reminders/812-entry','横屏提醒')
    ]:
        sample('账号与素材',label,path)
    if emulator:
        for shot, caption in [
            ('finalHome','交付版 · 覆盖安装后'), ('finalMap','交付版 · 离线地图'),
            ('shippedPan','联调版 · 向右平移'), ('shippedSearch','联调版 · 选择目标'),
            ('gpsPrompt','联调版 · 按需定位'), ('finalAsk','交付版 · 安卓授权'),
            ('afterDeny','交付版 · 拒绝后保留选址和重试'), ('retryGPS','交付版 · 再次请求定位'),
            ('positioned','交付版 · 模拟 GPS 授权后地图回到定位点'),
            ('finderPick22','修复前 · 找鸟工具条重叠'),('fGap','联调版 · 工具条留空'),('shippedFinder','修复后 · 紧凑工具条'),
            ('bird22','联调版 · 从首页打开图鉴'), ('guide22','联调版 · 分类'),
            ('sixPick','相册修复 · 安卓系统图库'), ('sixAlbum','相册修复 · 相机相册'),
            ('sixReplace','相册修复 · 覆盖旧稿前确认'),('sixCancel','相册修复 · 返回保留原稿'),
            ('duck22','修复前 · 操作按钮相贴'),('sixDuck','修复后 · 取消换图并重开原稿'),
            ('journalDraft','联调版 · 手帐选图'), ('journalEdit22','联调版 · 图片加入手帐')
        ]:
            sample('安卓 9 实装 · 联调与交付', caption, str(emulator.resolve() / shot))
    for path, label in [('walk/393-invite','首页入口'),('walk/393-chapters','章节选择'),('walk/320-resume','继续入门'),
                        ('walk/393-06','鸟讯与观察'),('walk/393-11','手帐与分享'),('walk/393-41','实时识别'),
                        ('walk/393-62','编辑与排版'),('walk/393-23','照片正面'),('walk/393-24','翻面看参数'),
                        ('walk/812-24','横屏导览'),('post-shelf/393-options','本机存稿入口'),('post-shelf/320-confirm','保存前说明'),
                        ('post-shelf/393-list','本机副本'),('compare-media/393-switched','对比图集'),
                        ('compare-media/320-three','三鸟对照'),('compare-media/673-local','关联录音')]:
        sample('导览与存稿',label,path)
    chapters=['鸟讯地图','手帐与分享','鸟友与消息','观察与随手记','拍照与识别','图鉴与出行','编辑与排版','外观与账号','备份与找回']
    for w in (393,320,812,673):
        for phase, label in [('invite','首页入口'),('resume','断点续看'),('chapters','章节选择')]:
            sample('操作引导 · '+str(w),label,f'walk/{w}-{phase}')
        for i, count in enumerate([7,4,6,5,7,7,5,5,8]):
            for j in range(count):
                sample('操作引导 · '+str(w),chapters[i]+' · '+str(j+1),f'walk/{w}-{i}{j}')
        for key, label in [('options','操作'),('confirm','确认保存'),('list','本机存稿'),('delete','确认删除')]:
            sample('发帖存稿 · '+str(w),label,f'post-shelf/{w}-{key}')
        for key, label in [('local','本机资料'),('both','参考图'),('switched','独立翻图'),('three','三栏')]:
            sample('鸟种对比 · '+str(w),label,f'compare-media/{w}-{key}')
    for w in (393,320,812,412):
        for k, label in [('center','鸟友号'),('edit','公开资料'),('days','签到'),('badges','徽章'),
                         ('avatar-crop','头像裁切'),('avatar-preview','头像预览'),('cover-crop','封面裁切'),
                         ('cover-preview','封面预览'),('group-crop','群头像裁切'),('group-preview','群头像预览'),
                         ('password','修改密码'),('withdraw','撤回发布'),('privacy','隐私'),('disconnect','退出设备')]:
            sample('账号与公开资料 · '+str(w),label,f'account/{w}-{k}')
        for k, label in [('ask','选择笔记提问'),('citations','查看引用'),('dictation','听写确认'),
                         ('journal','选择手帐文字'),('proposal','采用建议'),('tools','输入工具')]:
            sample('听写与写作 · '+str(w),label,f'writing/{w}-{k}')
    for w in (393,320,812,673):
        for k, label in [('edit','编辑音轨'),('reader','播放'),('turn','跨页播放')]:
            sample('手帐影音 · '+str(w),label,f'mixer/{w}-{k}')
        for k, label in [('reader','原册'),('scope','选择内容'),('queued','生成任务'),('save','保存影片')]:
            sample('手帐影音 · '+str(w),label,f'film/{w}-{k}')
    for path, (entry, focus, location, scope) in inventory().items():
        sample('小程序入口', path, focus or 'field/360-light-' + entry)
    # These comparisons include the actual interaction, beyond the generic
    # route landing page. The baseline pair is optional on fresh checkouts.
    for tag in ('360-light', '320-dark', '393-light', '812-light'):
        for phase, name in [('preview','单条鸟讯'),('expanded','展开观察'),('focus','定位到第二条')]:
            key = 'sighting-motion/' + tag + '-' + phase
            old = previous.parent / (key + '.png')
            if old.exists():
                sample('鸟讯定位对照', tag[:3]+' · '+name+' · 0.5.21', str(old.absolute().with_suffix('')))
            sample('鸟讯定位对照', tag[:3]+' · '+name+' · 0.5.22', key)
    for width in (360, 320, 393, 720, 812):
        for phase, name in [('feed','单图预览'),('grid','多图与音频'),('collection','本页图集'),
                            ('detail','原比例照片'),('turn','翻面看参数'),('zoom','全屏浏览'),
                            ('landscape','横图'),('guide','图鉴竖图'),('wide','图鉴宽图')]:
            key = f'geometry/{width}-{phase}'
            old = previous.parent / (key + '.png')
            if old.exists() and phase in ('grid','guide','feed','detail'):
                sample('媒体对照 · '+str(width), name+' · 0.5.21', str(old.absolute().with_suffix('')))
            sample('媒体对照 · '+str(width), name+' · 0.5.22', key)
    for w in (320,360,812):
        sample('媒体对照 · '+str(w), '局部重试', f'geometry/{w}-retry')
    for w in (360,320,393,812):
        sample('讨论草稿','编辑 · '+str(w),f'post-drafts/{w}-compose')
        sample('讨论草稿','切换 · '+str(w),f'post-drafts/{w}-list')
    sample('讨论草稿','九张照片', 'post-drafts/360-nine')
    for tab, name in [('species','鸟种资料'),('forum','讨论'),('library','分类名录')]:
        for phase, label in [('0','开始'),('34','拉伸'),('100','落点')]:
            sample('切换动画',name+' · '+label,f'travel/360-{tab}{phase}')
    sample('切换动画','图鉴滚动索引','travel/360-taxonomy')
    tabs = dict(home='首页', journal='手帐', focus='识别', latest='最新讨论',
                user='我的', consent='联网前', mine='尚未发布', bookmarks='账号收藏',
                local='本机收藏', member='已登录')
    tabs.update({'guest-mine':'访客 · 我的发布','guest-bookmarks':'访客 · 我的收藏'})
    tabs['scrolled']='滚动中的标题栏'
    for width in ('361x644','320x568','360x696','393x852','673x791','812x375'):
        for theme, suffix in (('浅色','light'), ('深色','dark')):
            for key, title in tabs.items():
                sample(width + ' · ' + theme, title, f'top-slots/{width}-{suffix}-{key}')
    for key, title in {'record-step':'切换观察','places-order':'距离排序','public-grid':'外部鸟讯','public-dates':'按日期查看'}.items():
        for w in [320,393,812]:
            sample('鸟讯与图鉴', title+' · '+str(w), f'field-map/{w}-{key}')
    for key, title in {'empty':'空列表','batch':'批量保存','revise':'修改私人观察','save':'选择私人内容','saved':'私人副本','library':'云端观察','record':'私人观察',
                       'options':'选择公开范围','typing':'输入时','tags':'关联鸟种','preview':'公开范围预览',
                       'sent':'提交审核','mine':'我的发布','status':'鸟讯审核进度'}.items():
        for device in ('393-light','320-dark','361-light','812-dark','680-dark'):
            sample('私人观察 · '+device.split('-')[0], title, 'observations/'+device+'-'+key)
    for path, label in [('reading/393-offer','整本分享'),('reading/393-online','整本管理'),('reading/320-dark-offer','窄屏分享'),
                        ('reading/320-dark-online','窄屏管理'),('reading/393-web','网页配对'),('reading/393-versions','版本历史'),
                        ('discussion/393-compose','发帖'),('discussion/393-front','讨论详情'),('discussion/393-reverse','照片背面'),
                        ('discussion/393-chain','嵌套回复'),('discussion/393-typing','键盘与回复'),('discussion/393-repair','附件检查')]:
        sample('分享与讨论', label, path)
    frames = root / 'motion-frames'
    scenes = json.loads((frames / 'index.json').read_text())
    for name, _, count, _ in scenes:
        for i in range(count):
            key = f'{name}-{i}'
            files[key] = frames / (key + '.png')
    missing = [p for p in files.values() if not p.is_file()]
    if missing:
        raise FileNotFoundError(f'{len(missing)} missing captures, first {missing[0]}')
    # Reuse identical PNGs across releases. Store only one encoded copy in the viewer.
    by_digest = {}
    sources = {}
    keys = {}
    for name, path in files.items():
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        keys[name] = by_digest.setdefault(digest, len(by_digest))
        sources[digest] = path

    def encode(digest):
        target = cache / (digest + '.webp')
        if not target.exists():
            src = sources[digest]
            subprocess.run(['magick', str(src), '-strip', '-quality', '83',
                            '-define', 'webp:method=2', str(target)], check=True)
        data = target.read_bytes()
        assert data[8:12] == b'WEBP'
        return base64.b64encode(data).decode()

    with ThreadPoolExecutor(max_workers=3) as workers:
        images = list(workers.map(encode, by_digest))
    catalog = dict(extra=extra, scenes=scenes, names=names, sizes=sizes, routes=inventory(), actions=actions,
                   windows=list(windows.items()), keys=keys, images=images)
    template = (android / 'tests/field_review.html').read_text(encoding='utf8')
    serialized = json.dumps(catalog, separators=(',', ':')).replace('<', r'\u003c')
    output.write_text(template.replace('/*CAPTURES*/null', serialized), encoding='utf8')
    print(len(files), 'captures,', len(images), 'distinct frames,', output.stat().st_size, 'bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('previous', 'current', 'output', 'cache'):
        parser.add_argument(name, type=Path)
    parser.add_argument("--emulator", type=Path, help="Optional Android 9 test-pattern captures")
    build(**vars(parser.parse_args()))
