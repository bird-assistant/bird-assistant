"""Translate recognized source administrative labels; retain unknown locality names."""

NAMES = {
    "beijing": "北京",
    "haidian": "海淀区",
    "haidian district": "海淀区",
    "hai dian district": "海淀区",
    "summer palace": "颐和园",
    "yuanmingyuan": "圆明园",
    "tsinghua university": "清华大学",
    "tianjin": "天津",
    "shanghai": "上海",
    "chongqing": "重庆",
    "hebei": "河北",
    "shanxi": "山西",
    "shaanxi": "陕西",
    "liaoning": "辽宁",
    "jilin": "吉林",
    "heilongjiang": "黑龙江",
    "jiangsu": "江苏",
    "zhejiang": "浙江",
    "anhui": "安徽",
    "fujian": "福建",
    "jiangxi": "江西",
    "shandong": "山东",
    "henan": "河南",
    "hubei": "湖北",
    "hunan": "湖南",
    "guangdong": "广东",
    "hainan": "海南",
    "sichuan": "四川",
    "guizhou": "贵州",
    "yunnan": "云南",
    "gansu": "甘肃",
    "qinghai": "青海",
    "taiwan": "台湾",
    "inner mongolia": "内蒙古",
    "nei mongol": "内蒙古",
    "neimenggu": "内蒙古",
    "guangxi": "广西",
    "guangxi zhuang": "广西",
    "ningxia": "宁夏",
    "ningxia hui": "宁夏",
    "xinjiang": "新疆",
    "xinjiang uygur": "新疆",
    "xinjiang uyghur": "新疆",
    "tibet": "西藏",
    "xizang": "西藏",
    "hong kong": "香港",
    "macau": "澳门",
    "macao": "澳门",
}


def chinese_place(value):
    return NAMES.get(value.strip().lower(), value)


def public_locality(record):
    """Use the source's openly published locality labels without refining coordinates."""
    values = []
    for field in ("stateProvince", "municipality", "county", "locality"):
        value = record.get(field)
        if not isinstance(value, str) or not value.strip():
            continue
        value = chinese_place(value.strip()[:120])
        if value not in values:
            values.append(value)
    return " · ".join(values) or "公开区域"
