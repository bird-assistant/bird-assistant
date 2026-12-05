import json
from datetime import datetime, timedelta, timezone

from bird_common.errors import ServiceError

QUESTIONS = (
    (
        "大杜鹃（布谷鸟）以哪种繁殖方式闻名？",
        ["巢寄生，把卵产在其他鸟的巢中", "自己掘洞筑巢", "在水面搭建浮巢", "由群体共同育雏"],
        0,
        "大杜鹃把卵产在别的鸟巢里，由宿主代为孵化和育雏。",
    ),
    (
        "观察一只不熟悉的鸟时，较可靠的识别顺序是？",
        ["只比对照片里的颜色", "先看体形、姿态与行为，再看颜色和细节", "只听叫声就足够", "先数清羽毛数量"],
        1,
        "体形、姿态和行为受光线影响较小，先判断类群再看颜色细节更可靠。",
    ),
    (
        "苍鹭细长尖锐的喙最适合做什么？",
        ["啄开坚果", "在浅水中捕鱼", "吸食花蜜", "撕开树皮"],
        1,
        "苍鹭常在浅水静立，用长喙快速夹住鱼虾。",
    ),
    (
        "一天中许多鸟类最活跃、也最适合观鸟的时段通常是？",
        ["正午", "清晨", "午夜", "下午最热的时候"],
        1,
        "清晨鸟鸣与觅食活动最集中，光线也较柔和。",
    ),
    (
        "候鸟长距离迁徙时主要依靠什么辨别方向？",
        ["只靠出生地的记忆", "太阳、星辰与地磁等多种线索", "只靠气味", "随气流任意漂流"],
        1,
        "研究认为候鸟综合使用太阳、星辰、地磁和地形等多种线索。",
    ),
    (
        "遇到正在育雏的鸟巢，合适的做法是？",
        ["靠近拍摄特写", "保持距离并尽快离开", "清理巢边枝叶", "投喂食物吸引亲鸟"],
        1,
        "干扰育雏可能导致弃巢，观鸟时应保持距离并缩短停留。",
    ),
    (
        "观鸟时说的“鸟浪”通常指什么？",
        ["鸟群集体俯冲入水", "多种鸟组成的混合觅食群依次经过", "大风把鸟吹落地面", "夜间迁徙的鸟撞上建筑"],
        1,
        "鸟浪是不同鸟种结成的混合群，沿林间依次觅食移动。",
    ),
    (
        "鸟喙（嘴）的形状主要与什么有关？",
        ["食性与取食方式", "羽毛颜色", "迁徙距离", "鸣叫音量"],
        0,
        "细长的喙便于探入花中或泥里，粗短的喙适合咬开种子。",
    ),
)

LEVELS = (
    (0, "观鸟新手"),
    (100, "入门观察者"),
    (300, "熟练观察者"),
    (700, "资深观鸟者"),
    (1500, "鸟类观察专家"),
    (3000, "观鸟大师"),
)


def today():
    return datetime.now(timezone(timedelta(hours=8))).date()


def quiz(db, owner, *, prompt=False, submission=None):
    day = today()
    stamp = day.isoformat()
    title, options, answer, explanation = QUESTIONS[day.toordinal() % len(QUESTIONS)]
    if submission:
        if submission.day != stamp:
            raise ServiceError("QUIZ_EXPIRED", "题目已更新，请重新打开", 409)
        db.execute(
            "INSERT INTO bird_quiz(owner,day,choice,correct) VALUES(?,?,?,?) ON CONFLICT(owner,day) "
            "DO UPDATE SET choice=excluded.choice,correct=excluded.correct WHERE bird_quiz.choice IS NULL",
            (owner, stamp, submission.choice, int(submission.choice == answer)),
        )
    first = (
        prompt
        and db.execute("INSERT OR IGNORE INTO bird_quiz(owner,day) VALUES(?,?)", (owner, stamp)).rowcount == 1
    )
    row = db.execute("SELECT choice FROM bird_quiz WHERE owner=? AND day=?", (owner, stamp)).fetchone()
    choice = row[0] if row else None
    return {
        "day": stamp,
        "question": title,
        "options": options,
        "prompt": first,
        "choice": choice,
        **({"answer": answer, "explanation": explanation} if choice is not None else {}),
    }


def progress(db, owner, *, events=True):
    def count(sql):
        return db.execute(sql, (owner,)).fetchone()[0]

    sightings = count("SELECT count(*) FROM sightings WHERE owner=?")
    posts, maps, contributions = db.execute(
        "SELECT count(CASE WHEN channel='post' THEN 1 END),"
        "count(CASE WHEN channel='map' THEN 1 END),count(DISTINCT preview) "
        "FROM publications WHERE owner=? AND status='approved'",
        (owner,),
    ).fetchone()
    replies = count("SELECT count(*) FROM replies WHERE owner=? AND status='approved'")
    saved = count("SELECT count(*) FROM reactions WHERE owner=? AND kind='bookmark'")
    days, correct = db.execute(
        "SELECT count(choice),coalesce(sum(correct),0) FROM bird_quiz WHERE owner=?", (owner,)
    ).fetchone()
    species = count("SELECT count(DISTINCT json_extract(payload,'$.species')) FROM sightings WHERE owner=?")
    joined = count("SELECT count(*) FROM profiles WHERE member=?")
    xp = (
        20 * joined
        + 30 * sightings
        + 10 * species
        + 25 * posts
        + 20 * maps
        + 10 * replies
        + 5 * saved
        + 10 * correct
    )
    index = max(index for index, (minimum, _) in enumerate(LEVELS) if xp >= minimum)
    minimum, name = LEVELS[index]
    next_xp = LEVELS[index + 1][0] if index + 1 < len(LEVELS) else None
    goals = [
        ("初次记录", sightings, 1),
        ("五步足迹", sightings, 5),
        ("观鸟笔记家", sightings, 10),
        ("社区贡献者", contributions, 1),
        ("热心鸟友", replies, 3),
        ("收藏家", saved, 3),
        ("三类辨识", species, 3),
        ("社区分享者", posts + replies, 1),
        ("地图引路人", maps, 1),
        ("庭院常青", index + 1, 4),
        ("每日一问", days, 1),
        ("三日不辍", days, 3),
        ("识鸟小达人", correct, 5),
    ]
    descriptions = {
        "初次记录": "保存第一条私人观察。",
        "五步足迹": "累计保留五条私人观察。",
        "观鸟笔记家": "累计保留十条私人观察。",
        "社区贡献者": "至少一份公开贡献通过审核。",
        "热心鸟友": "累计三条回复通过审核。",
        "收藏家": "保留三条社区收藏。",
        "三类辨识": "私人观察中累计记录三种鸟。",
        "社区分享者": "至少一条讨论或回复通过审核。",
        "地图引路人": "至少一条地图鸟讯通过审核。",
        "庭院常青": "成长等级达到 Lv.4。",
        "每日一问": "完成一天的每日问答。",
        "三日不辍": "累计完成三天每日问答；当前不要求连续。",
        "识鸟小达人": "累计答对五天的每日问答。",
    }
    badges = [label for label, current, goal in goals if current >= goal]
    if events:
        from bird_business.growth_events import dates

        earned_dates = dates(db, owner)
    else:
        earned_dates = {}
    pinned = db.execute("SELECT labels FROM bird_badge_pins WHERE owner=?", (owner,)).fetchone()
    featured = [label for label in json.loads(pinned[0]) if label in badges] if pinned else badges[:3]
    return dict(
        id=owner,
        observations=sightings,
        contributions=contributions,
        replies=replies,
        points=sightings + 5 * contributions + 2 * replies,
        xp=xp,
        level=index + 1,
        levelName=name,
        nextXp=next_xp,
        remaining=next_xp - xp if next_xp else 0,
        percent=(xp - minimum) * 100 // (next_xp - minimum) if next_xp else 100,
        quizDays=days,
        quizCorrect=correct,
        badges=badges,
        featured=featured,
        catalog=[
            dict(
                name=label,
                earned=current >= goal,
                current=min(current, goal),
                goal=goal,
                pinned=label in featured,
                description=descriptions[label],
                earnedAt=earned_dates.get(label),
                earnedAtSource="event" if earned_dates.get(label) else "unrecorded",
            )
            for label, current, goal in goals
        ],
    )


def public_progress(db, owner):
    result = progress(db, owner)
    return {key: result[key] for key in ("level", "levelName", "featured")}
