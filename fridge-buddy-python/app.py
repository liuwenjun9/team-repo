"""
冰箱管家 · FastAPI 后端（完整实现，对齐需求文档 v4.0）
8 张表 / 33 个核心 REST 接口（+ 3 个前端增删辅助接口）/ 9 个工具，仅监听 127.0.0.1。
启动：python app.py  ->  http://127.0.0.1:8765
"""
import json
import os
import re
import webbrowser
from contextlib import asynccontextmanager
from datetime import date, timedelta

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

import db
import tools

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FRONTEND_DIST = os.path.join(BASE_DIR, "frontend", "dist")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    db.init_db()
    yield


app = FastAPI(title="冰箱管家", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def j(data, status_code=200):
    return JSONResponse(content=data, status_code=status_code)


# ---------------- 配置与演示 ----------------
@app.get("/config")
def get_config():
    cfg = db.load_config()
    safe = {
        "api_base": cfg.get("api_base", ""),
        "model": cfg.get("model", ""),
        "fallback_api_base": cfg.get("fallback_api_base", ""),
        "fallback_model": cfg.get("fallback_model", ""),
        "avoid_foods": cfg.get("avoid_foods", []),
        "max_cook_minutes": cfg.get("max_cook_minutes", 25),
        "mode": cfg.get("mode", "demo"),
        "has_api_key": bool(cfg.get("api_key")),
        "has_fallback_api_key": bool(cfg.get("fallback_api_key")),
    }
    return j(safe)


@app.post("/config")
def post_config(body: dict):
    cfg = db.load_config()
    for k in (
        "api_key",
        "api_base",
        "model",
        "fallback_api_key",
        "fallback_api_base",
        "fallback_model",
        "avoid_foods",
        "max_cook_minutes",
        "mode",
    ):
        if k in body:
            if k in ("api_key", "fallback_api_key") and body[k] == "":
                continue
            cfg[k] = body[k]
    db.save_config(cfg)
    db.log("保存配置", f"时长上限 {cfg.get('max_cook_minutes')} 分钟，忌口 {len(cfg.get('avoid_foods', []))} 项")
    return j({"ok": True})


@app.post("/demo/seed")
def demo_seed():
    db.init_db()
    conn = db.connect()
    try:
        conn.execute("DELETE FROM txn")
        conn.execute("DELETE FROM menu_plan")
        conn.execute("DELETE FROM shopping_list")
        conn.execute("DELETE FROM item")
        conn.execute("DELETE FROM category")
        conn.execute("DELETE FROM recipe")
        conn.execute("DELETE FROM recognition")
        conn.execute("DELETE FROM operation_log")
        db.seed(conn)
        conn.commit()
    finally:
        conn.close()
    tools.t_plan_menu(3)
    return j({"ok": True, "items": len(db.rows("SELECT * FROM item")), "recipes": len(db.rows("SELECT * FROM recipe"))})


# ---------------- 库存（F-01 / F-02） ----------------
@app.get("/items")
def get_items(
    keyword: str = "",
    zone: str = "",
    category: str = "",
    status: str = "",
    level: str = "",
    sort: str = "",
    include_all: bool = False,
):
    data = tools.t_query_inventory(
        keyword or None,
        zone or None,
        category or None,
        include_all=include_all or bool(status and status != "in_stock"),
    )
    if status:
        data = [r for r in data if r["status"] == status]
    if level:
        if level == "red":
            data = [r for r in data if r["level"] in ("red", "expired")]
        else:
            data = [r for r in data if r["level"] == level]
    if sort == "days":
        data.sort(key=lambda r: (r["days_left"], r["name"]))
    elif sort == "qty":
        data.sort(key=lambda r: r["qty"])
    return j(data)


@app.post("/items/batch")
def post_items_batch(body: dict):
    res = tools.t_add_items(body.get("items", []))
    rec_id = body.get("recognition_id")
    if rec_id:
        db.execute("UPDATE recognition SET confirmed_count=? WHERE id=?", (res["added"], rec_id))
    return j(res)


@app.patch("/items/{id}")
def patch_item(id: str, body: dict):
    cur = db.one("SELECT * FROM item WHERE id=?", (id,))
    if not cur:
        return j({"ok": False, "error": "食材不存在"}, status_code=404)
    fields, args = [], []
    old_qty = float(cur["qty"])
    new_qty = old_qty
    for k in ("name", "qty", "expire_at", "zone", "category", "unit", "unit_price", "status"):
        if k in body:
            val = float(body[k]) if k in ("qty", "unit_price") else body[k]
            if k == "qty":
                new_qty = max(0.0, float(val))
                val = new_qty
            fields.append(f"{k}=?")
            args.append(val)
    if "qty" in body and "status" not in body:
        fields.append("status=?")
        args.append("used_up" if new_qty <= 1e-6 else "in_stock")
    if fields:
        args.append(id)
        db.execute(f"UPDATE item SET {','.join(fields)} WHERE id=?", tuple(args))
        delta = round(new_qty - old_qty, 4)
        if abs(delta) > 1e-6:
            db.execute(
                "INSERT INTO txn VALUES(?,?,?,?,?,?)",
                (db.uid(), id, "adjust", delta, "编辑库存数量调整", db.today()),
            )
        db.log("修改食材", f"{cur['name']} ({id})")
    return j(db.one("SELECT * FROM item WHERE id=?", (id,)))


@app.delete("/items/{id}")
def delete_item(id: str):
    cur = db.one("SELECT * FROM item WHERE id=?", (id,))
    if not cur:
        return j({"ok": False, "error": "食材不存在"}, status_code=404)
    if float(cur["qty"]) > 0 and cur["status"] == "in_stock":
        db.execute(
            "INSERT INTO txn VALUES(?,?,?,?,?,?)",
            (db.uid(), id, "adjust", -float(cur["qty"]), "删除批次记录", db.today()),
        )
    db.execute("UPDATE item SET qty=0, status='used_up' WHERE id=?", (id,))
    db.log("删除食材", f"{cur['name']} ({id})")
    return j({"ok": True})


@app.post("/items/{id}/consume")
def consume(id: str, body: dict):
    return j(tools.t_consume(id, body.get("quantity", 1)))


@app.post("/items/{id}/discard")
def discard(id: str, body: dict):
    return j(tools.t_discard(id, body.get("quantity", 1), body.get("reason", "过期丢弃")))


def _enrich_candidates(candidates):
    cat_map = {c["name"]: c for c in db.rows("SELECT * FROM category")}
    enriched = []
    for c in candidates:
        cat_name = c.get("category") or "其他"
        rule = cat_map.get(cat_name) or cat_map.get("其他") or {}
        life = int(rule.get("default_shelf_life_days") or 7)
        conf = float(c.get("confidence", 0.85))
        enriched.append({
            "name": c.get("name", "未知食材"),
            "qty": float(c.get("qty") or c.get("quantity") or 1),
            "unit": c.get("unit") or "份",
            "category": cat_name,
            "zone": c.get("zone") or rule.get("default_zone") or "冷藏",
            "expire_at": c.get("expire_at") or (date.today() + timedelta(days=life)).isoformat(),
            "unit_price": float(c.get("unit_price") or 0),
            "confidence": conf,
            "checked": conf >= 0.6,
        })
    return enriched


@app.post("/vision/recognize")
def vision_recognize(body: dict = None):
    """图片识别：传完即弃，不落盘保存原图；无密钥或失败时返回演示候选。"""
    body = body or {}
    image_b64 = body.get("image_base64")
    demo = [
        {"name": "青椒", "qty": 3, "unit": "个", "category": "叶菜", "unit_price": 1.5, "confidence": 0.93},
        {"name": "西红柿", "qty": 2, "unit": "个", "category": "瓜果", "unit_price": 2.0, "confidence": 0.88},
        {"name": "牛奶", "qty": 1, "unit": "盒", "category": "蛋奶", "unit_price": 6.5, "confidence": 0.85},
        {"name": "不明叶菜", "qty": 1, "unit": "把", "category": "叶菜", "unit_price": 3.0, "confidence": 0.42},
    ]
    prompt = (
        "识别这张冰箱/食材照片中的所有食材，返回纯 JSON 数组，每个元素包含："
        "name(标准中文名), qty(数字), unit(单位), category(叶菜/瓜果/肉类/水产/蛋奶/主食/调味/冷冻/水果/其他), confidence(0-1)。"
    )
    model_raw = tools.call_model(prompt, image_b64=image_b64)
    status = "demo"
    candidates = demo
    if model_raw:
        try:
            m = re.search(r"\[.*\]", model_raw, re.S)
            parsed = json.loads(m.group(0) if m else model_raw)
            if isinstance(parsed, list) and parsed:
                candidates = parsed
                status = "success"
        except Exception:
            status = "failed"
    enriched = _enrich_candidates(candidates)
    rid = db.uid()
    db.execute(
        "INSERT INTO recognition VALUES(?,?,?,?,?)",
        (rid, status, json.dumps(enriched, ensure_ascii=False), 0, db.now_str()),
    )
    db.log("图片识别", f"状态={status}，候选 {len(enriched)} 项")
    return j({"id": rid, "candidates": enriched, "demo": status != "success", "status": status})


# ---------------- 菜单（F-03） ----------------
def _hydrate_menu_row(row):
    rec = db.one("SELECT * FROM recipe WHERE id=?", (row["recipe_id"],)) if row.get("recipe_id") else None
    totals = tools._inventory_totals()
    base_serv = max(int((rec or {}).get("default_servings") or row.get("servings") or 2), 1)
    scale = float(row.get("servings") or base_serv) / float(base_serv)
    ings = json.loads(row.get("item_ids") or "[]")
    missing = []
    parsed_ings = []
    for entry in ings:
        name, qty, unit = tools._parse_ingredient(entry)
        if not name:
            continue
        scaled_qty = round(qty * scale, 2)
        have = sum(v for k, v in totals.items() if name == k or name in k or k in name)
        seasoning = tools._is_seasoning(name)
        enough = seasoning or (have + 1e-6 >= scaled_qty)
        if not enough:
            missing.append({"name": name, "need": round(scaled_qty - have, 2), "unit": unit})
        parsed_ings.append({
            "name": name,
            "base_qty": qty,
            "qty": scaled_qty,
            "have": round(have, 2),
            "unit": unit,
            "is_seasoning": seasoning,
            "enough": enough,
        })
    row["ingredients"] = parsed_ings
    row["missing"] = missing
    row["can_cook"] = len(missing) == 0 and len(parsed_ings) > 0
    row["cook_minutes"] = int((rec or {}).get("cook_minutes") or 20)
    row["default_servings"] = base_serv
    row["steps"] = json.loads((rec or {}).get("steps") or "[]")
    return row


@app.get("/menu")
def get_menu():
    rows = db.rows("SELECT * FROM menu_plan ORDER BY day ASC, CASE meal WHEN 'lunch' THEN 0 ELSE 1 END")
    return j([_hydrate_menu_row(r) for r in rows])


@app.post("/menu/generate")
def menu_generate(body: dict = None):
    body = body or {}
    plan = tools.t_plan_menu(body.get("days", 3), body.get("max_cook_minutes"))
    return j([_hydrate_menu_row(db.one("SELECT * FROM menu_plan WHERE id=?", (p["id"],))) for p in plan])


@app.post("/menu/{id}/cook")
def menu_cook(id: str, body: dict = None):
    row = db.one("SELECT * FROM menu_plan WHERE id=?", (id,))
    if not row:
        return j({"ok": False, "error": "菜单项不存在"}, status_code=404)
    if row["status"] == "cooked":
        return j({"ok": False, "error": "该菜品已标记烹饪"})

    body = body or {}
    rec = db.one("SELECT default_servings FROM recipe WHERE id=?", (row["recipe_id"],)) if row.get("recipe_id") else None
    base_serv = max(int((rec or {}).get("default_servings") or row.get("servings") or 2), 1)
    servings = max(1, int(body.get("servings") or row.get("servings") or base_serv))
    custom_ings = body.get("ingredients")

    # 计算实际需要扣减的用量
    deduct_plan = []
    if isinstance(custom_ings, list) and custom_ings:
        for ci in custom_ings:
            name, qty, unit = tools._parse_ingredient(ci)
            if name and not tools._is_seasoning(name) and qty > 0:
                deduct_plan.append((name, float(qty), unit))
    else:
        scale = float(servings) / float(base_serv)
        for entry in json.loads(row.get("item_ids") or "[]"):
            name, qty, unit = tools._parse_ingredient(entry)
            if name and not tools._is_seasoning(name) and qty > 0:
                deduct_plan.append((name, round(qty * scale, 4), unit))

    # 先校验全部非调料主料库存是否充足（不足禁用确认）
    missing = []
    for name, need, unit in deduct_plan:
        batches = db.rows("SELECT qty FROM item WHERE name LIKE ? AND status='in_stock'", (f"%{name}%",))
        have = sum(float(b["qty"]) for b in batches)
        if have + 1e-6 < need:
            missing.append({"name": name, "need": round(need - have, 2), "unit": unit})
    if missing:
        return j({"ok": False, "error": "库存不足，无法确认烹饪", "missing": missing})

    # FEFO：按 expire_at ASC 依次扣减
    note_tag = f"menu:{id}:{row['dish_name']}"
    for name, need, _unit in deduct_plan:
        rem = need
        batches = db.rows(
            "SELECT * FROM item WHERE name LIKE ? AND status='in_stock' ORDER BY expire_at ASC, created_at ASC",
            (f"%{name}%",),
        )
        for it in batches:
            avail = float(it["qty"])
            take = round(min(avail, rem), 4)
            if take <= 1e-6:
                continue
            new_qty = round(max(0.0, avail - take), 4)
            new_status = "used_up" if new_qty <= 1e-6 else "in_stock"
            db.execute("UPDATE item SET qty=?, status=? WHERE id=?", (new_qty, new_status, it["id"]))
            db.execute("INSERT INTO txn VALUES(?,?,?,?,?,?)", (db.uid(), it["id"], "cook", take, note_tag, db.today()))
            rem = round(rem - take, 4)
            if rem <= 1e-6:
                break

    db.execute("UPDATE menu_plan SET status='cooked', servings=? WHERE id=?", (servings, id))
    db.log("烹饪扣减", f"{row['dish_name']}（{servings}人份）")
    return j({"ok": True, "dish": row["dish_name"], "servings": servings})


@app.post("/menu/{id}/undo-cook")
def menu_undo_cook(id: str):
    row = db.one("SELECT * FROM menu_plan WHERE id=?", (id,))
    if not row:
        return j({"ok": False, "error": "菜单项不存在"}, status_code=404)
    cook_logs = db.rows("SELECT * FROM txn WHERE kind='cook' AND note LIKE ?", (f"menu:{id}:%",))
    undo_logs = db.rows("SELECT * FROM txn WHERE kind='undo_cook' AND note LIKE ?", (f"undo:{id}:%",))

    # 计算每个 item 净已扣减量（支持多次烹饪/撤销，不删原流水）
    net_by_item = {}
    for lg in cook_logs:
        net_by_item[lg["item_id"]] = net_by_item.get(lg["item_id"], 0.0) + float(lg["qty"])
    for lg in undo_logs:
        net_by_item[lg["item_id"]] = net_by_item.get(lg["item_id"], 0.0) - float(lg["qty"])

    restored = 0
    undo_note = f"undo:{id}:{row['dish_name']}"
    for iid, qty in net_by_item.items():
        if qty <= 1e-6:
            continue
        item = db.one("SELECT * FROM item WHERE id=?", (iid,))
        if item:
            new_qty = round(float(item["qty"]) + qty, 4)
            db.execute("UPDATE item SET qty=?, status='in_stock' WHERE id=?", (new_qty, iid))
            db.execute("INSERT INTO txn VALUES(?,?,?,?,?,?)", (db.uid(), iid, "undo_cook", qty, undo_note, db.today()))
            restored += 1

    db.execute("UPDATE menu_plan SET status='planned' WHERE id=?", (id,))
    db.log("撤销烹饪", f"{row['dish_name']}（恢复 {restored} 批库存）")
    return j({"ok": True, "restored": restored})


@app.post("/menu/{id}/replace")
def menu_replace(id: str, body: dict):
    row = db.one("SELECT * FROM menu_plan WHERE id=?", (id,))
    if not row:
        return j({"ok": False, "error": "菜单项不存在"}, status_code=404)
    recipe_id = body.get("recipe_id")
    if recipe_id:
        rec = db.one("SELECT * FROM recipe WHERE id=?", (recipe_id,))
        if not rec:
            return j({"ok": False, "error": "目标菜谱不存在"}, status_code=404)
        db.execute(
            "UPDATE menu_plan SET recipe_id=?, dish_name=?, item_ids=?, servings=?, reason=?, status='planned' WHERE id=?",
            (rec["id"], rec["name"], rec["ingredients"], rec["default_servings"], body.get("reason", "手动替换为菜谱库菜品"), id),
        )
    else:
        db.execute(
            "UPDATE menu_plan SET dish_name=?, reason=? WHERE id=?",
            (body.get("dish_name") or row["dish_name"], body.get("reason", "手动替换"), id),
        )
    db.log("替换菜品", f"{row['dish_name']} -> {body.get('dish_name') or recipe_id}")
    return j(_hydrate_menu_row(db.one("SELECT * FROM menu_plan WHERE id=?", (id,))))


# ---------------- 购物清单（F-04） ----------------
@app.get("/shopping")
def shopping_list():
    return j(db.rows("SELECT * FROM shopping_list ORDER BY checked ASC, zone ASC, name ASC"))


@app.post("/shopping")
def shopping_add(body: dict):
    name = str(body.get("name", "")).strip()
    if not name:
        return j({"ok": False, "error": "名称不能为空"}, status_code=400)
    existing = db.one("SELECT * FROM shopping_list WHERE name=? AND checked=0", (name,))
    if existing:
        return j({"ok": True, "duplicate": True, "item": existing})
    sid = db.uid()
    db.execute(
        "INSERT INTO shopping_list VALUES(?,?,?,?,?,?)",
        (sid, name, str(body.get("qty") or 1), str(body.get("zone") or "蔬果"), "manual", 0),
    )
    db.log("手动添加清单", name)
    return j(db.one("SELECT * FROM shopping_list WHERE id=?", (sid,)))


@app.post("/shopping/from-menu")
def shopping_from_menu(body: dict = None):
    plan_ids = (body or {}).get("plan_ids")
    return j(tools.t_make_shopping_list(plan_ids))


@app.patch("/shopping/{id}")
def shopping_check(id: str, body: dict):
    db.execute("UPDATE shopping_list SET checked=? WHERE id=?", (int(bool(body.get("checked", True))), id))
    return j(db.one("SELECT * FROM shopping_list WHERE id=?", (id,)))


@app.delete("/shopping/{id}")
def shopping_delete(id: str):
    db.execute("DELETE FROM shopping_list WHERE id=?", (id,))
    return j({"ok": True})


@app.post("/shopping/{id}/to-item")
def shopping_to_item(id: str, body: dict = None):
    row = db.one("SELECT * FROM shopping_list WHERE id=?", (id,))
    if not row:
        return j({"ok": False, "error": "清单项不存在"}, status_code=404)
    body = body or {}
    try:
        qty_val = float(body.get("qty") or row["qty"] or 1)
    except Exception:
        qty_val = 1.0
    cat = db.one("SELECT name FROM category WHERE purchase_zone=? LIMIT 1", (row.get("zone") or "",))
    cat_name = body.get("category") or (cat["name"] if cat else "其他")
    res = tools.t_add_items([{
        "name": row["name"],
        "quantity": qty_val,
        "unit": body.get("unit") or "份",
        "category": cat_name,
        "unit_price": float(body.get("unit_price") or 0),
        "source": "shopping",
    }])
    db.execute("UPDATE shopping_list SET checked=1 WHERE id=?", (id,))
    return j(res)


# ---------------- 统计（F-05 / F-06） ----------------
@app.get("/stats/waste")
def stats_waste(range: str = "month"):
    return j(tools.t_waste_report(range))


@app.get("/stats/overview")
def stats_overview():
    stock = db.one("SELECT COUNT(*) AS n, SUM(qty*unit_price) AS v FROM item WHERE status='in_stock'")
    expiring = db.one(
        "SELECT COUNT(*) AS n FROM item WHERE status='in_stock' AND expire_at<=?",
        ((date.today() + timedelta(days=3)).isoformat(),),
    )
    yellow_cnt = db.one(
        "SELECT COUNT(*) AS n FROM item WHERE status='in_stock' AND expire_at>? AND expire_at<=?",
        ((date.today() + timedelta(days=3)).isoformat(), (date.today() + timedelta(days=7)).isoformat()),
    )
    waste = tools.t_waste_report("month")
    digest = tools.t_monthly_digest()
    return j({
        "stock_count": stock["n"],
        "stock_value": round(stock["v"] or 0, 2),
        "expiring": expiring["n"],
        "yellow_count": yellow_cnt["n"],
        "cook_count": waste["cook_count"],
        "waste_rate": waste["waste_rate"],
        "monthly_digest": digest["text"],
        "recipe_count": db.one("SELECT COUNT(*) AS n FROM recipe")["n"],
        "category_count": db.one("SELECT COUNT(*) AS n FROM category")["n"],
        "recognition_count": db.one("SELECT COUNT(*) AS n FROM recognition")["n"],
        "log_count": db.one("SELECT COUNT(*) AS n FROM operation_log")["n"],
    })


# ---------------- 后台管理（F-07：P9–P13，无登录无用户表） ----------------
@app.get("/admin/categories")
def admin_categories():
    return j(db.rows("SELECT * FROM category ORDER BY name ASC"))


@app.post("/admin/categories")
def admin_category_add(body: dict):
    iid = db.uid()
    db.execute(
        "INSERT INTO category VALUES(?,?,?,?,?,?,?)",
        (
            iid,
            body.get("name", ""),
            body.get("icon", "📦"),
            int(body.get("default_shelf_life_days", 7)),
            body.get("default_zone", "冷藏"),
            body.get("purchase_zone", "其他"),
            float(body.get("staple_threshold", 0)),
        ),
    )
    db.log("新增品类", body.get("name", ""))
    return j(db.one("SELECT * FROM category WHERE id=?", (iid,)))


@app.patch("/admin/categories/{id}")
def admin_category_edit(id: str, body: dict):
    fields, args = [], []
    for k in ("name", "icon", "default_shelf_life_days", "default_zone", "purchase_zone", "staple_threshold"):
        if k in body:
            fields.append(f"{k}=?")
            args.append(body[k])
    if fields:
        args.append(id)
        db.execute(f"UPDATE category SET {','.join(fields)} WHERE id=?", tuple(args))
        db.log("编辑品类", body.get("name") or id)
    return j(db.one("SELECT * FROM category WHERE id=?", (id,)))


@app.delete("/admin/categories/{id}")
def admin_category_delete(id: str):
    cur = db.one("SELECT name FROM category WHERE id=?", (id,))
    db.execute("DELETE FROM category WHERE id=?", (id,))
    db.log("删除品类", (cur or {}).get("name") or id)
    return j({"ok": True})


@app.get("/admin/recipes")
def admin_recipes():
    rows = db.rows("SELECT * FROM recipe ORDER BY name ASC")
    for r in rows:
        r["ingredients"] = json.loads(r.get("ingredients") or "[]")
        r["steps"] = json.loads(r.get("steps") or "[]")
    return j(rows)


@app.post("/admin/recipes")
def admin_recipe_add(body: dict):
    iid = db.uid()
    db.execute(
        "INSERT INTO recipe VALUES(?,?,?,?,?,?,?)",
        (
            iid,
            body.get("name", ""),
            body.get("category", "家常菜"),
            json.dumps(body.get("ingredients", []), ensure_ascii=False),
            json.dumps(body.get("steps", []), ensure_ascii=False),
            int(body.get("cook_minutes", 20)),
            int(body.get("default_servings", 2)),
        ),
    )
    db.log("新增菜谱", body.get("name", ""))
    row = db.one("SELECT * FROM recipe WHERE id=?", (iid,))
    row["ingredients"] = json.loads(row["ingredients"] or "[]")
    row["steps"] = json.loads(row["steps"] or "[]")
    return j(row)


@app.patch("/admin/recipes/{id}")
def admin_recipe_edit(id: str, body: dict):
    fields, args = [], []
    for k in ("name", "category", "cook_minutes", "default_servings"):
        if k in body:
            fields.append(f"{k}=?")
            args.append(body[k])
    for k in ("ingredients", "steps"):
        if k in body:
            fields.append(f"{k}=?")
            args.append(json.dumps(body[k], ensure_ascii=False))
    if fields:
        args.append(id)
        db.execute(f"UPDATE recipe SET {','.join(fields)} WHERE id=?", tuple(args))
        db.log("编辑菜谱", body.get("name") or id)
    row = db.one("SELECT * FROM recipe WHERE id=?", (id,))
    if row:
        row["ingredients"] = json.loads(row["ingredients"] or "[]")
        row["steps"] = json.loads(row["steps"] or "[]")
    return j(row)


@app.delete("/admin/recipes/{id}")
def admin_recipe_delete(id: str):
    n = db.one("SELECT COUNT(*) AS n FROM menu_plan WHERE recipe_id=?", (id,))["n"]
    cur = db.one("SELECT name FROM recipe WHERE id=?", (id,))
    db.execute("DELETE FROM recipe WHERE id=?", (id,))
    db.log("删除菜谱", (cur or {}).get("name") or id)
    return j({"ok": True, "referenced_menus": n})


@app.get("/admin/recognitions")
def admin_recognitions(status: str = ""):
    if status:
        rows = db.rows("SELECT * FROM recognition WHERE status=? ORDER BY created_at DESC", (status,))
    else:
        rows = db.rows("SELECT * FROM recognition ORDER BY created_at DESC")
    for r in rows:
        try:
            r["result"] = json.loads(r.get("result") or "[]")
        except Exception:
            r["result"] = []
    return j(rows)


@app.get("/admin/logs")
def admin_logs(level: str = "", since: str = ""):
    sql, args = "SELECT * FROM operation_log WHERE 1=1", []
    if level:
        sql += " AND level=?"
        args.append(level)
    if since:
        sql += " AND substr(created_at,1,10)>=?"
        args.append(since[:10])
    return j(db.rows(sql + " ORDER BY created_at DESC", tuple(args)))


@app.delete("/admin/logs")
def admin_logs_clear():
    n = db.one("SELECT COUNT(*) AS n FROM operation_log")["n"]
    db.execute("DELETE FROM operation_log")
    return j({"cleared": n})


@app.get("/admin/logs/export")
def admin_logs_export(level: str = "", since: str = "", format: str = "json"):
    sql, args = "SELECT * FROM operation_log WHERE 1=1", []
    if level:
        sql += " AND level=?"
        args.append(level)
    if since:
        sql += " AND substr(created_at,1,10)>=?"
        args.append(since[:10])
    data = db.rows(sql + " ORDER BY created_at DESC", tuple(args))
    lines = ["id,level,action,detail,created_at"]
    for r in data:
        lines.append(",".join(str(r.get(k, "")).replace(",", " ").replace("\n", " ") for k in ("id", "level", "action", "detail", "created_at")))
    csv_text = "\n".join(lines)
    if format == "csv":
        return Response(
            content="\ufeff" + csv_text,
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": "attachment; filename=operation_logs.csv"},
        )
    return j({"csv": csv_text, "count": len(data)})


# ---------------- 智能体（P2：9 工具 + 写操作确认卡片） ----------------
def _parse_add_text(text):
    cleaned = re.sub(r"^(入库|买了|买回|新增|添加|放进冰箱)", "", text).strip(" ：:,，。")
    parts = [p.strip() for p in re.split(r"[、,，和与]+", cleaned) if p.strip()]
    items = []
    for p in parts[:20]:
        m = re.match(r"(.+?)(\d+(?:\.\d+)?)\s*([个盒袋把棵碗瓶条根份克g]+)?$", p)
        if m:
            items.append({"name": m.group(1).strip(), "quantity": float(m.group(2)), "unit": m.group(3) or "份"})
        else:
            items.append({"name": p, "quantity": 1, "unit": "份"})
    return items


def _find_item_in_text(text):
    inv = tools.t_query_inventory()
    for it in inv:
        if it["name"] in text:
            m = re.search(r"(\d+(?:\.\d+)?)", text)
            qty = min(float(m.group(1)), float(it["qty"])) if m else float(it["qty"])
            return it, qty
    return None, 1.0


@app.post("/agent/chat")
def agent_chat(body: dict):
    # 若前端回传了确认卡片执行请求
    if body.get("confirm") and isinstance(body.get("pending_action"), dict):
        act = body["pending_action"]
        tname = act.get("tool")
        targs = act.get("args", {})
        fn = tools.TOOL_MAP.get(tname)
        if not fn:
            return j({"tool": "none", "reply": "未识别的工具操作"})
        res = fn(targs)
        return j({
            "tool": tname,
            "tool_calls": [{"tool": tname, "args": targs, "confirmed": True}],
            "data": res,
            "reply": f"已确认并执行「{tname}」操作。",
        })

    text = str(body.get("text") or body.get("message") or "").strip()
    if not text:
        return j({"tool": "none", "tool_calls": [], "reply": "请输入你想让我做的事，比如「今晚吃什么」「青椒用完了」「我不吃香菜」。"})

    # 1. 忌口设置（幂等，直接执行）
    if "不吃" in text or "忌口" in text:
        r = tools.t_remember_taboo(text)
        return j({
            "tool": "remember_preference",
            "tool_calls": [{"tool": "remember_preference", "args": {"avoid_foods": r["avoid_foods"]}}],
            "data": r,
            "reply": f"已记住忌口：{'、'.join(r['avoid_foods']) if r['avoid_foods'] else '暂无'}，排菜单时会自动避开。",
        })

    # 2. 写操作：入库 / 消耗 / 丢弃 -> 返回确认卡片
    if any(k in text for k in ("入库", "买了", "买回", "放进冰箱")):
        items = _parse_add_text(text)
        if items:
            return j({
                "tool": "add_items",
                "requires_confirmation": True,
                "pending_action": {
                    "tool": "add_items",
                    "title": "确认批量入库",
                    "summary": f"即将入库 {len(items)} 项：" + "、".join(f"{i['name']} {i['quantity']}{i['unit']}" for i in items),
                    "args": {"items": items},
                },
                "tool_calls": [{"tool": "add_items", "args": {"items": items}, "status": "pending_confirm"}],
                "reply": "入库属于写操作，请核对下方确认卡片后执行：",
            })

    if any(k in text for k in ("用完", "消耗", "吃掉")):
        item, qty = _find_item_in_text(text)
        if item:
            return j({
                "tool": "consume_item",
                "requires_confirmation": True,
                "pending_action": {
                    "tool": "consume_item",
                    "title": "确认消耗食材",
                    "summary": f"扣减「{item['name']}」{qty}{item.get('unit') or '份'}（当前余量 {item['qty']}）",
                    "args": {"item_id": item["id"], "quantity": qty},
                },
                "tool_calls": [{"tool": "consume_item", "args": {"item_id": item["id"], "quantity": qty}, "status": "pending_confirm"}],
                "reply": f"找到「{item['name']}」，请点击确认卡片扣减库存：",
            })

    if any(k in text for k in ("丢弃", "坏了", "扔掉")):
        item, qty = _find_item_in_text(text)
        if item:
            return j({
                "tool": "discard_item",
                "requires_confirmation": True,
                "pending_action": {
                    "tool": "discard_item",
                    "title": "确认丢弃食材（计入浪费）",
                    "summary": f"丢弃「{item['name']}」{qty}{item.get('unit') or '份'}，原因：变质/过期",
                    "args": {"item_id": item["id"], "quantity": qty, "reason": "变质/过期"},
                },
                "tool_calls": [{"tool": "discard_item", "args": {"item_id": item["id"], "quantity": qty}, "status": "pending_confirm"}],
                "reply": f"丢弃记录会纳入浪费统计，请确认后执行：",
            })

    # 3. 读操作 / 幂等规划
    if "月度" in text or "小结" in text or "总结" in text:
        r = tools.t_monthly_digest()
        return j({
            "tool": "monthly_digest",
            "tool_calls": [{"tool": "monthly_digest", "args": {}}],
            "data": r,
            "reply": r["text"],
        })

    if "浪费" in text or "扔" in text or "统计" in text:
        rng = "this_week" if "周" in text else "month"
        r = tools.t_waste_report(rng)
        return j({
            "tool": "waste_report",
            "tool_calls": [{"tool": "waste_report", "args": {"range": rng}}],
            "data": r,
            "reply": r["summary_text"],
        })

    if "清单" in text or "补货" in text or "缺什么" in text:
        r = tools.t_make_shopping_list()
        return j({
            "tool": "generate_shopping_list",
            "tool_calls": [{"tool": "generate_shopping_list", "args": {}}],
            "data": r,
            "reply": f"已对照菜单与常备品更新采购清单，共 {len(r['items'])} 项待买。",
        })

    if "菜单" in text or "吃什么" in text or "做菜" in text or "今晚" in text:
        r = tools.t_plan_menu(3)
        dishes = "、".join(p["dish_name"] for p in r[:2])
        return j({
            "tool": "plan_menu",
            "tool_calls": [{"tool": "plan_menu", "args": {"days": 3}}],
            "data": r,
            "reply": f"已按临期优先排好未来 3 天午晚餐（共 {len(r)} 餐），今日优先推荐：{dishes}。",
        })

    if "临期" in text or "快坏" in text or "库存" in text or "冰箱" in text:
        exp_only = ("临期" in text or "快坏" in text)
        r = tools.t_query_inventory(expiring_within_days=3 if exp_only else None)
        names = "、".join(f"{x['name']}({x['days_left']}天)" for x in r[:6])
        return j({
            "tool": "query_inventory",
            "tool_calls": [{"tool": "query_inventory", "args": {"expiring_within_days": 3 if exp_only else None}}],
            "data": r,
            "reply": (f"3 天内临期共 {len(r)} 项：{names}" if exp_only else f"当前共有 {len(r)} 批在库食材，最临期：{names}") if r else "当前暂无匹配库存。",
        })

    model = tools.call_model(text)
    return j({
        "tool": "none",
        "tool_calls": [],
        "data": {"degraded": model is None},
        "reply": model or "已切换到本地模板助手：你可以直接问我「今晚吃什么」「有哪些临期」「青椒用完了」「入库西红柿2个」「我不吃香菜」。",
    })


# ---------------- 前端静态资源托管 ----------------
if os.path.isdir(os.path.join(FRONTEND_DIST, "assets")):
    app.mount("/assets", StaticFiles(directory=os.path.join(FRONTEND_DIST, "assets")), name="assets")


@app.get("/{full_path:path}")
def spa_fallback(request: Request, full_path: str):
    index_file = os.path.join(FRONTEND_DIST, "index.html")
    if os.path.isfile(index_file):
        candidate = os.path.join(FRONTEND_DIST, full_path)
        if full_path and os.path.isfile(candidate):
            return FileResponse(candidate)
        return FileResponse(index_file)
    return j({"service": "冰箱管家后端已运行", "docs": "/docs", "frontend_built": False})


if __name__ == "__main__":
    import uvicorn

    db.init_db()
    port = int(os.environ.get("PORT", 8765))
    print(f"冰箱管家已启动：http://127.0.0.1:{port}")
    try:
        webbrowser.open(f"http://127.0.0.1:{port}")
    except Exception:
        pass
    uvicorn.run(app, host="127.0.0.1", port=port)
