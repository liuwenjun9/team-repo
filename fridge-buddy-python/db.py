"""
数据库层：8 张表建表、演示数据、通用读写。
按《数据库设计说明书》v2.0 的物理字段名实现（item.qty / txn / menu_plan ...）。
"""
import json
import os
import sqlite3
import uuid
from datetime import date, datetime, timedelta

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.environ.get("FRIDGE_DB_PATH") or os.path.join(BASE_DIR, "data", "fridge.db")
CONFIG_PATH = os.environ.get("FRIDGE_CONFIG_PATH") or os.path.join(BASE_DIR, "data", "config.json")

CATEGORIES = [
    ("叶菜", "🥬", 3, "冷藏", "蔬果", 0),
    ("瓜果", "🍅", 7, "冷藏", "蔬果", 0),
    ("肉类", "🥩", 5, "冷冻", "冻品", 0),
    ("水产", "🐟", 3, "冷冻", "冻品", 0),
    ("蛋奶", "🥚", 30, "冷藏", "乳品", 2),
    ("主食", "🍚", 90, "常温", "粮油", 1),
    ("调味", "🧂", 180, "常温", "调味", 1),
    ("冷冻", "🧊", 90, "冷冻", "冻品", 0),
    ("水果", "🍎", 10, "冷藏", "蔬果", 0),
    ("其他", "📦", 7, "常温", "其他", 0),
]

# (name, category, qty, unit, unit_price, expire_days, zone)
DEMO_ITEMS = [
    ("青椒", "叶菜", 4, "个", 1.5, 1, "冷藏"),
    ("西红柿", "瓜果", 4, "个", 2.0, 2, "冷藏"),
    ("牛奶", "蛋奶", 2, "盒", 6.5, 7, "门架"),
    ("鸡胸肉", "肉类", 2, "袋", 15.0, 2, "冷藏"),
    ("鸡蛋", "蛋奶", 10, "个", 1.2, 20, "门架"),
    ("生菜", "叶菜", 2, "棵", 3.0, 1, "冷藏"),
    ("米饭", "主食", 4, "碗", 2.0, 1, "冷藏"),
    ("大蒜", "调味", 6, "瓣", 0.5, 30, "常温"),
    ("土豆", "瓜果", 4, "个", 1.8, 14, "常温"),
    ("胡萝卜", "瓜果", 3, "根", 1.5, 10, "冷藏"),
    ("鲈鱼", "水产", 1, "条", 28.0, 2, "冷藏"),
    ("豆腐", "蛋奶", 2, "盒", 4.0, 2, "冷藏"),
    ("菠菜", "叶菜", 2, "把", 4.0, 1, "冷藏"),
    ("苹果", "水果", 4, "个", 3.0, 12, "冷藏"),
    ("面包", "主食", 1, "袋", 8.0, 4, "常温"),
    ("洋葱", "瓜果", 2, "个", 1.2, 15, "常温"),
    ("虾仁", "水产", 2, "袋", 22.0, 3, "冷冻"),
    ("西兰花", "叶菜", 2, "棵", 6.0, 3, "冷藏"),
    ("生抽", "调味", 1, "瓶", 12.0, 180, "门架"),
    ("冷冻牛肉", "冷冻", 1, "袋", 35.0, 60, "冷冻"),
]

# 覆盖所有临期食材的 12 道家常菜谱，保证 3 天 6 餐不重复且高度可执行
DEMO_RECIPES = [
    ("青椒炒蛋", "家常菜", ["青椒|2|个", "鸡蛋|3|个"], ["青椒去籽切丝", "鸡蛋加少许盐打散", "热油滑炒鸡蛋盛出", "下青椒炒断生后回锅混合调味"], 15, 2),
    ("西红柿炒蛋", "家常菜", ["西红柿|2|个", "鸡蛋|2|个"], ["西红柿洗净切块", "炒散鸡蛋盛出备用", "翻炒西红柿出汁", "倒入鸡蛋翻匀加盐出锅"], 15, 2),
    ("清蒸鲈鱼", "家常菜", ["鲈鱼|1|条", "生抽|1|勺", "大蒜|1|瓣"], ["鲈鱼改刀抹盐腌 5 分钟", "水开上锅蒸 10 分钟", "铺蒜末淋热油与生抽"], 20, 2),
    ("菠菜豆腐蛋汤", "快手菜", ["菠菜|1|把", "豆腐|1|盒", "鸡蛋|1|个"], ["豆腐切小块，菠菜焯水去涩", "清水煮沸下豆腐煮 3 分钟", "下菠菜淋入蛋液调味即可"], 10, 2),
    ("蚝油生菜配蛋炒饭", "快手菜", ["生菜|1|棵", "米饭|2|碗", "鸡蛋|2|个"], ["生菜焯水淋生抽", "热锅炒散鸡蛋", "倒入米饭翻炒松散调味"], 15, 2),
    ("青椒鸡胸肉炒饭", "家常菜", ["鸡胸肉|1|袋", "青椒|1|个", "米饭|2|碗"], ["鸡胸肉切丁腌制滑熟", "加入青椒丁翻炒", "倒入米饭炒匀出锅"], 18, 2),
    ("蒜蓉西兰花虾仁", "快手菜", ["西兰花|1|棵", "虾仁|1|袋", "大蒜|3|瓣"], ["西兰花掰小朵焯水", "爆香蒜蓉炒熟虾仁", "放入西兰花快速翻炒调味"], 14, 2),
    ("西红柿豆腐煲", "家常菜", ["西红柿|2|个", "豆腐|1|盒", "大蒜|2|瓣"], ["蒜末爆香炒软西红柿成汁", "加半碗水与切块豆腐炖 6 分钟", "收汁撒葱花出锅"], 16, 2),
    ("胡萝卜土豆炖鸡胸", "家常菜", ["鸡胸肉|1|袋", "土豆|2|个", "胡萝卜|1|根"], ["鸡胸肉切块焯水", "土豆胡萝卜滚刀切块翻炒", "加水焖煮 15 分钟收汁"], 24, 2),
    ("洋葱炒虾仁", "快手菜", ["洋葱|1|个", "虾仁|1|袋"], ["洋葱切丝炒香", "下虾仁大火翻炒至变色", "加少许生抽调味出锅"], 12, 2),
    ("土豆丝炒青椒", "快手菜", ["土豆|2|个", "青椒|1|个"], ["土豆切细丝泡水洗去淀粉", "大火快炒土豆丝至半透明", "加入青椒丝与盐醋炒匀"], 15, 2),
    ("土豆炖牛肉", "硬菜", ["土豆|2|个", "冷冻牛肉|1|袋", "胡萝卜|1|根"], ["牛肉解冻焯水去沫", "土豆胡萝卜切块同炖 30 分钟", "加生抽收汁调味"], 40, 3),
]

DEFAULT_CONFIG = {
    "api_key": "",
    "api_base": "",
    "model": "",
    "fallback_api_key": "",
    "fallback_api_base": "",
    "fallback_model": "",
    "avoid_foods": [],
    "max_cook_minutes": 25,
    "mode": "demo",
}


def connect():
    db_dir = os.path.dirname(DB_PATH)
    if db_dir:
        os.makedirs(db_dir, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


def rows(sql, args=()):
    conn = connect()
    try:
        return [dict(r) for r in conn.execute(sql, args).fetchall()]
    finally:
        conn.close()


def one(sql, args=()):
    conn = connect()
    try:
        row = conn.execute(sql, args).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def execute(sql, args=()):
    conn = connect()
    try:
        cur = conn.execute(sql, args)
        conn.commit()
        return cur.lastrowid
    finally:
        conn.close()


def uid():
    return uuid.uuid4().hex[:12]


def today():
    return date.today().isoformat()


def now_str():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def days_left(expire_at):
    try:
        return (date.fromisoformat(str(expire_at)[:10]) - date.today()).days
    except Exception:
        return 999


def load_config():
    if not os.path.exists(CONFIG_PATH):
        cfg_dir = os.path.dirname(CONFIG_PATH)
        if cfg_dir:
            os.makedirs(cfg_dir, exist_ok=True)
        cfg = dict(DEFAULT_CONFIG)
        save_config(cfg)
        return cfg
    with open(CONFIG_PATH, encoding="utf-8") as f:
        loaded = json.load(f)
    merged = dict(DEFAULT_CONFIG)
    merged.update(loaded)
    return merged


def save_config(cfg):
    cfg_dir = os.path.dirname(CONFIG_PATH)
    if cfg_dir:
        os.makedirs(cfg_dir, exist_ok=True)
    with open(CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)


def init_db():
    conn = connect()
    conn.executescript("""
    CREATE TABLE IF NOT EXISTS item (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT,
        qty REAL NOT NULL, unit TEXT, expire_at TEXT NOT NULL, zone TEXT,
        unit_price REAL DEFAULT 0, status TEXT DEFAULT 'in_stock',
        source TEXT DEFAULT 'manual', created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS txn (
        id TEXT PRIMARY KEY, item_id TEXT, kind TEXT, qty REAL,
        note TEXT, created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS menu_plan (
        id TEXT PRIMARY KEY, day TEXT, meal TEXT, dish_name TEXT,
        recipe_id TEXT, item_ids TEXT, servings INTEGER DEFAULT 2,
        reason TEXT, status TEXT DEFAULT 'planned', created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS shopping_list (
        id TEXT PRIMARY KEY, name TEXT, qty TEXT, zone TEXT,
        source TEXT, checked INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS category (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, icon TEXT,
        default_shelf_life_days INTEGER DEFAULT 7, default_zone TEXT,
        purchase_zone TEXT, staple_threshold REAL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS recipe (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT,
        ingredients TEXT, steps TEXT, cook_minutes INTEGER DEFAULT 20,
        default_servings INTEGER DEFAULT 2
    );
    CREATE TABLE IF NOT EXISTS recognition (
        id TEXT PRIMARY KEY, status TEXT, result TEXT,
        confirmed_count INTEGER DEFAULT 0, created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS operation_log (
        id TEXT PRIMARY KEY, level TEXT DEFAULT 'info', action TEXT,
        detail TEXT, created_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_item_status_expire ON item(status, expire_at);
    CREATE INDEX IF NOT EXISTS idx_txn_item_kind ON txn(item_id, kind);
    """)
    empty = conn.execute("SELECT COUNT(*) FROM item").fetchone()[0] == 0
    if empty:
        seed(conn)
    conn.commit()
    conn.close()


def log(action, detail="", level="info"):
    execute(
        "INSERT INTO operation_log(id,level,action,detail,created_at) VALUES(?,?,?,?,?)",
        (uid(), level, action, detail, now_str()),
    )


def seed(conn=None):
    own = conn is None
    conn = conn or connect()
    if conn.execute("SELECT COUNT(*) FROM category").fetchone()[0] == 0:
        for name, icon, life, zone, pzone, staple in CATEGORIES:
            conn.execute(
                "INSERT INTO category VALUES(?,?,?,?,?,?,?)",
                (uid(), name, icon, life, zone, pzone, staple),
            )
    ts = now_str()
    td = today()
    for name, cat, qty, unit, price, life, zone in DEMO_ITEMS:
        iid = uid()
        exp = (date.today() + timedelta(days=life)).isoformat()
        conn.execute(
            "INSERT INTO item VALUES(?,?,?,?,?,?,?,?,?,?,?)",
            (iid, name, cat, qty, unit, exp, zone, price, "in_stock", "demo", td),
        )
        conn.execute(
            "INSERT INTO txn VALUES(?,?,?,?,?,?)",
            (uid(), iid, "in", qty, "演示初始化入库", td),
        )
    if conn.execute("SELECT COUNT(*) FROM recipe").fetchone()[0] == 0:
        for name, cat, ings, steps, minutes, servings in DEMO_RECIPES:
            conn.execute(
                "INSERT INTO recipe VALUES(?,?,?,?,?,?,?)",
                (
                    uid(),
                    name,
                    cat,
                    json.dumps(ings, ensure_ascii=False),
                    json.dumps(steps, ensure_ascii=False),
                    minutes,
                    servings,
                ),
            )
    if conn.execute("SELECT COUNT(*) FROM recognition").fetchone()[0] == 0:
        demo_rec = [
            {"name": "青椒", "qty": 2, "unit": "个", "category": "叶菜", "confidence": 0.94},
            {"name": "西红柿", "qty": 3, "unit": "个", "category": "瓜果", "confidence": 0.91},
        ]
        conn.execute(
            "INSERT INTO recognition VALUES(?,?,?,?,?)",
            (uid(), "demo", json.dumps(demo_rec, ensure_ascii=False), 2, ts),
        )
    conn.execute(
        "INSERT INTO operation_log VALUES(?,?,?,?,?)",
        (uid(), "info", "载入演示数据", "初始化 20 条演示食材与 12 道菜谱", ts),
    )
    if own:
        conn.commit()
        conn.close()
