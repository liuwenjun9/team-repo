"""
智能体工具层：9 个普通 Python 函数 + 工具说明文本。
模型负责选择与措辞，代码负责判断与执行；不实现 MCP Server。
"""
import json
import math
import urllib.request
from datetime import date, timedelta

import db

SEASONINGS = {
    "油", "盐", "酱油", "生抽", "老抽", "醋", "糖", "白糖",
    "料酒", "淀粉", "葱", "姜", "蒜", "大蒜", "花椒", "胡椒", "调味",
}

TOOL_DEFS = [
    {"name": "add_items", "description": "把食材批量加入库存（写操作，需确认）", "params": ["items[]"], "idempotent": False},
    {"name": "query_inventory", "description": "查询库存与临期情况", "params": ["keyword", "zone", "category", "expiring_within_days"], "idempotent": True},
    {"name": "consume_item", "description": "消耗指定食材（写操作，需确认）", "params": ["item_id", "quantity"], "idempotent": False},
    {"name": "discard_item", "description": "丢弃过期或坏掉的食材并记录原因（写操作，需确认）", "params": ["item_id", "quantity", "reason"], "idempotent": False},
    {"name": "plan_menu", "description": "生成未来几天的午晚餐菜单（临期优先、避开忌口）", "params": ["days", "max_cook_minutes"], "idempotent": True},
    {"name": "generate_shopping_list", "description": "根据菜单缺料与低库存常备品生成购物清单", "params": ["plan_ids[]"], "idempotent": True},
    {"name": "waste_report", "description": "查看多周期采购、下厨与浪费统计", "params": ["range"], "idempotent": True},
    {"name": "monthly_digest", "description": "生成本月冰箱消费与浪费小结", "params": [], "idempotent": True},
    {"name": "remember_preference", "description": "记住用户忌口或不吃的食材", "params": ["avoid_foods[]"], "idempotent": True},
]


def _parse_ingredient(entry):
    """支持 '食材|数量|单位' 字符串或 dict 格式。"""
    if isinstance(entry, dict):
        name = str(entry.get("name", "")).strip()
        qty = float(entry.get("qty") or entry.get("quantity") or 1)
        unit = str(entry.get("unit") or "份")
        return name, qty, unit
    parts = [p.strip() for p in str(entry).split("|")]
    name = parts[0] if parts else ""
    try:
        qty = float(parts[1]) if len(parts) > 1 and parts[1] else 1.0
    except Exception:
        qty = 1.0
    unit = parts[2] if len(parts) > 2 and parts[2] else "份"
    return name, qty, unit


def _is_seasoning(name):
    return name in SEASONINGS


def _item_level(days_left):
    if days_left < 0:
        return "expired"
    if days_left <= 3:
        return "red"
    if days_left <= 7:
        return "yellow"
    return "green"


def _post_chat_completions(api_base, api_key, model, messages, timeout=15):
    payload = json.dumps({"model": model, "messages": messages}).encode("utf-8")
    req = urllib.request.Request(
        api_base.rstrip("/") + "/chat/completions",
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = json.loads(resp.read().decode("utf-8"))
        return data["choices"][0]["message"]["content"]


def call_model(text, image_b64=None):
    """模型路由：主模型(15s) -> 备用模型(15s) -> None(模板降级)。图片不落盘。"""
    cfg = db.load_config()
    if image_b64:
        content = [
            {"type": "text", "text": text},
            {"type": "image_url", "image_url": {"url": image_b64}},
        ]
    else:
        content = text
    messages = [{"role": "user", "content": content}]

    candidates = [
        (cfg.get("api_base"), cfg.get("api_key"), cfg.get("model") or "gpt-4o-mini"),
        (cfg.get("fallback_api_base"), cfg.get("fallback_api_key"), cfg.get("fallback_model") or "gpt-4o-mini"),
    ]
    for base, key, model in candidates:
        if not base or not key:
            continue
        try:
            return _post_chat_completions(base, key, model, messages, timeout=15)
        except Exception:
            continue
    return None


def t_add_items(items):
    """F-01 批量入库（单次最多 20 项）。"""
    added = []
    duplicates = []
    for it in (items or [])[:20]:
        name = str(it.get("name", "")).strip()
        if not name:
            continue
        qty = float(it.get("quantity") or it.get("qty") or 1)
        if qty <= 0:
            qty = 1.0
        cat = str(it.get("category") or "其他").strip() or "其他"
        rule = db.one("SELECT default_shelf_life_days, default_zone FROM category WHERE name=?", (cat,))
        if it.get("expire_at"):
            exp = str(it["expire_at"])[:10]
        else:
            life = int(it.get("expire_days") or (rule or {}).get("default_shelf_life_days") or 7)
            exp = (date.today() + timedelta(days=life)).isoformat()
        zone = str(it.get("zone") or (rule or {}).get("default_zone") or "冷藏")
        existing_cnt = db.one("SELECT COUNT(*) AS n FROM item WHERE name=? AND status='in_stock'", (name,))["n"]
        if existing_cnt > 0:
            duplicates.append(f"{name}（已有 {existing_cnt} 批，已按新批次入库）")
        iid = db.uid()
        unit = str(it.get("unit") or "份")
        price = float(it.get("unit_price") or 0)
        source = str(it.get("source") or "manual")
        db.execute(
            "INSERT INTO item VALUES(?,?,?,?,?,?,?,?,?,?,?)",
            (iid, name, cat, qty, unit, exp, zone, price, "in_stock", source, db.today()),
        )
        db.execute(
            "INSERT INTO txn VALUES(?,?,?,?,?,?)",
            (db.uid(), iid, "in", qty, f"{source}入库", db.today()),
        )
        added.append({"id": iid, "name": name, "qty": qty, "unit": unit, "expire_at": exp, "zone": zone})
    if added:
        db.log("批量入库", f"新增 {len(added)} 项：" + "、".join(a["name"] for a in added[:5]))
    return {"added": len(added), "items": added, "duplicates": duplicates}


def t_query_inventory(keyword=None, zone=None, category=None, expiring_within_days=None, include_all=False):
    """F-02 查询库存，读时计算 days_left 与红/黄/绿/已过期分级。"""
    sql = "SELECT * FROM item WHERE 1=1"
    args = []
    if not include_all:
        sql += " AND status='in_stock'"
    if keyword:
        sql += " AND name LIKE ?"
        args.append(f"%{keyword}%")
    if zone:
        sql += " AND zone=?"
        args.append(zone)
    if category:
        sql += " AND category=?"
        args.append(category)
    if expiring_within_days is not None:
        limit = (date.today() + timedelta(days=int(expiring_within_days))).isoformat()
        sql += " AND expire_at<=?"
        args.append(limit)
    sql += " ORDER BY expire_at ASC, name ASC"
    out = []
    for r in db.rows(sql, tuple(args)):
        dleft = db.days_left(r["expire_at"])
        r["days_left"] = dleft
        r["level"] = _item_level(dleft)
        out.append(r)
    return out


def t_consume(item_id, qty):
    """F-02 消耗食材，记录 consume 流水（不算浪费）。"""
    item = db.one("SELECT * FROM item WHERE id=?", (item_id,))
    if not item:
        return {"ok": False, "error": "食材不存在"}
    qty = float(qty)
    if qty <= 0:
        return {"ok": False, "error": "消耗数量须大于 0"}
    if qty > float(item["qty"]) + 1e-6:
        return {"ok": False, "error": "库存不足"}
    new_qty = round(max(0.0, float(item["qty"]) - qty), 4)
    new_status = "used_up" if new_qty <= 1e-6 else "in_stock"
    db.execute("UPDATE item SET qty=?, status=? WHERE id=?", (new_qty, new_status, item_id))
    db.execute("INSERT INTO txn VALUES(?,?,?,?,?,?)", (db.uid(), item_id, "consume", qty, "日常消耗", db.today()))
    db.log("消耗食材", f"{item['name']} {qty}{item.get('unit') or ''}")
    return {"ok": True, "id": item_id, "name": item["name"], "qty": qty, "remaining": new_qty}


def t_discard(item_id, qty, reason="过期丢弃"):
    """F-02 丢弃食材，记录 discard 流水与原因（计入浪费）。"""
    item = db.one("SELECT * FROM item WHERE id=?", (item_id,))
    if not item:
        return {"ok": False, "error": "食材不存在"}
    qty = float(qty)
    if qty <= 0:
        return {"ok": False, "error": "丢弃数量须大于 0"}
    if qty > float(item["qty"]) + 1e-6:
        return {"ok": False, "error": "丢弃数量超过现有库存"}
    new_qty = round(max(0.0, float(item["qty"]) - qty), 4)
    new_status = "discarded" if new_qty <= 1e-6 else "in_stock"
    reason = str(reason or "过期丢弃").strip()
    db.execute("UPDATE item SET qty=?, status=? WHERE id=?", (new_qty, new_status, item_id))
    db.execute("INSERT INTO txn VALUES(?,?,?,?,?,?)", (db.uid(), item_id, "discard", qty, reason, db.today()))
    db.log("丢弃食材", f"{item['name']} {qty}{item.get('unit') or ''}（{reason}）", level="warn")
    return {"ok": True, "id": item_id, "name": item["name"], "qty": qty, "reason": reason, "remaining": new_qty}


def _inventory_totals():
    totals = {}
    for r in db.rows("SELECT name, qty, expire_at FROM item WHERE status='in_stock'"):
        n = r["name"]
        totals[n] = totals.get(n, 0.0) + float(r["qty"])
    return totals


def _dish_evaluate(rec, totals, urgency_map, avoid_set):
    """确定性可行性与紧急度评估：忌口检测、时长校验、调料豁免、缺料比对。"""
    ings = json.loads(rec.get("ingredients") or "[]")
    dish_name = rec.get("name", "")
    # 忌口检查（菜名 + 所有食材名）
    for av in avoid_set:
        if av and av in dish_name:
            return None
    parsed_ings = []
    missing = []
    covered_urgent = set()
    urgency_score = 0.0

    for entry in ings:
        name, need, unit = _parse_ingredient(entry)
        if not name:
            continue
        for av in avoid_set:
            if av and av in name:
                return None
        parsed_ings.append((name, need, unit))
        if _is_seasoning(name):
            continue
        have = 0.0
        for inv_name, inv_qty in totals.items():
            if name == inv_name or name in inv_name or inv_name in name:
                have += inv_qty
                if inv_name in urgency_map and urgency_map[inv_name]["is_urgent"]:
                    covered_urgent.add(inv_name)
                urgency_score += urgency_map.get(inv_name, {}).get("urgency", 0.0)
        if have + 1e-6 < need:
            missing.append({"name": name, "need": round(need - have, 2), "unit": unit})

    return {
        "recipe": rec,
        "feasible": len(missing) == 0,
        "missing": missing,
        "covered_urgent": covered_urgent,
        "urgency_score": round(urgency_score, 4),
    }


def _ask_model_candidate_names(seed_names, avoid_list, max_cook_minutes):
    """向模型请求 2-3 组候选菜名（仅用于辅助排序与匹配，不改变确定性校验）。"""
    if not seed_names:
        return []
    prompt = (
        f"现有临期食材：{','.join(seed_names)}。"
        f"忌口：{','.join(avoid_list) if avoid_list else '无'}；"
        f"单道菜时长上限 {max_cook_minutes} 分钟。"
        "请推荐 2 组（每组 3 个）中文家常菜名，仅返回 JSON 字符串数组。"
    )
    raw = call_model(prompt)
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(x).strip() for x in parsed if isinstance(x, str)]
    except Exception:
        pass
    return []


def t_plan_menu(days=3, max_cook_minutes=None):
    """
    F-03 菜单编排（需求文档 v4.0 六步流程）：
    1. 计算紧急度 urgency = 1 - daysLeft / shelfLife
    2. 降序取临期与 Top-K 为必须消耗种子集合
    3. 以种子为引导让模型给候选菜名（降级时纯用本地菜谱库）
    4. 确定性可行性校验（库存、时长、忌口、调料豁免）
    5. 贪心选择覆盖未消耗紧急食材最多且时长最优的组合
    6. 补全做法与推荐理由，确保同输入连续调用食材组合 100% 一致
    """
    cfg = db.load_config()
    days = max(1, min(int(days or 3), 7))
    max_cook_minutes = int(max_cook_minutes or cfg.get("max_cook_minutes") or 25)
    avoid_set = {str(a).strip() for a in (cfg.get("avoid_foods") or []) if str(a).strip()}

    cat_life = {c["name"]: max(int(c.get("default_shelf_life_days") or 7), 1) for c in db.rows("SELECT name, default_shelf_life_days FROM category")}
    inv = t_query_inventory()
    urgency_map = {}
    for item in inv:
        life = cat_life.get(item.get("category"), 7)
        urg = round(1.0 - float(item["days_left"]) / float(life), 4)
        cur = urgency_map.get(item["name"])
        is_urg = item["days_left"] <= 3
        if not cur or urg > cur["urgency"]:
            urgency_map[item["name"]] = {"urgency": urg, "days_left": item["days_left"], "is_urgent": is_urg}

    # Step 2: Top-K 种子集合
    sorted_seeds = sorted(urgency_map.items(), key=lambda kv: (-kv[1]["urgency"], kv[1]["days_left"], kv[0]))
    urgent_names = {k for k, v in sorted_seeds if v["is_urgent"]}
    top_k_seeds = [k for k, _ in sorted_seeds[:8]]
    if not urgent_names:
        urgent_names = set(top_k_seeds[:4])

    # Step 3: 模型候选菜名（仅当有密钥时尝试）+ 本地菜谱库
    model_names = _ask_model_candidate_names(top_k_seeds, sorted(avoid_set), max_cook_minutes)
    recipes = db.rows("SELECT * FROM recipe ORDER BY cook_minutes ASC, name ASC")

    # Step 4: 确定性可行性评估
    totals = _inventory_totals()
    evaluated = []
    for rec in recipes:
        if int(rec.get("cook_minutes") or 20) > max_cook_minutes:
            continue
        ev = _dish_evaluate(rec, totals, urgency_map, avoid_set)
        if ev is not None:
            ev["model_hint"] = 1 if rec["name"] in model_names else 0
            evaluated.append(ev)

    # 若受时长限制导致候选为空，放宽时长上限重评一次以防空菜单
    if not evaluated:
        for rec in recipes:
            ev = _dish_evaluate(rec, totals, urgency_map, avoid_set)
            if ev is not None:
                ev["model_hint"] = 0
                evaluated.append(ev)

    # Step 5: 贪心覆盖求解（days * 2 餐）
    total_meals = days * 2
    remaining_urgent = set(urgent_names)
    used_recipe_ids = set()
    chosen = []
    for _ in range(total_meals):
        if not evaluated:
            break
        def score_fn(ev):
            rec = ev["recipe"]
            uncovered_hits = len(ev["covered_urgent"] & remaining_urgent)
            not_used = 1 if rec["id"] not in used_recipe_ids else 0
            return (
                -not_used,
                0 if ev["feasible"] else 1,
                -uncovered_hits,
                -len(ev["covered_urgent"]),
                -ev["urgency_score"],
                int(rec.get("cook_minutes") or 20),
                rec["name"],
            )
        evaluated.sort(key=score_fn)
        best = evaluated[0]
        chosen.append(best)
        used_recipe_ids.add(best["recipe"]["id"])
        remaining_urgent -= best["covered_urgent"]

    # Step 6: 写入 menu_plan（先清重叠日期的 planned 计划）
    plan_days = [(date.today() + timedelta(days=i)).isoformat() for i in range(days)]
    for d in plan_days:
        db.execute("DELETE FROM menu_plan WHERE day=? AND status='planned'", (d,))

    plan = []
    for idx in range(total_meals):
        d = plan_days[idx // 2]
        meal = "lunch" if idx % 2 == 0 else "dinner"
        pick = chosen[idx] if idx < len(chosen) else None
        if pick:
            rec = pick["recipe"]
            cov = sorted(pick["covered_urgent"])
            if pick["feasible"]:
                reason = f"优先消耗临期食材（{'、'.join(cov)}），主料齐全" if cov else "主料齐全，耗时短"
            else:
                miss_txt = "、".join(m["name"] for m in pick["missing"])
                reason = f"优先消耗临期食材，缺料：{miss_txt}" if cov else f"缺料：{miss_txt}"
            row = {
                "id": db.uid(),
                "day": d,
                "meal": meal,
                "dish_name": rec["name"],
                "recipe_id": rec["id"],
                "item_ids": rec["ingredients"],
                "servings": int(rec.get("default_servings") or 2),
                "reason": reason,
                "status": "planned",
                "created_at": db.today(),
                "cook_minutes": int(rec.get("cook_minutes") or 20),
                "missing": pick["missing"],
                "covered_urgent": cov,
                "can_cook": pick["feasible"],
                "steps": json.loads(rec.get("steps") or "[]"),
            }
        else:
            row = {
                "id": db.uid(),
                "day": d,
                "meal": meal,
                "dish_name": "暂无匹配菜谱（请调整忌口或补充菜谱）",
                "recipe_id": None,
                "item_ids": "[]",
                "servings": 2,
                "reason": "当前库存或忌口约束下无可选菜谱",
                "status": "planned",
                "created_at": db.today(),
                "cook_minutes": 0,
                "missing": [],
                "covered_urgent": [],
                "can_cook": False,
                "steps": [],
            }
        db.execute(
            "INSERT INTO menu_plan VALUES(?,?,?,?,?,?,?,?,?,?)",
            (row["id"], row["day"], row["meal"], row["dish_name"], row["recipe_id"],
             row["item_ids"], row["servings"], row["reason"], row["status"], row["created_at"]),
        )
        plan.append(row)

    db.log("生成菜单", f"共 {len(plan)} 餐（{days} 天，上限 {max_cook_minutes} 分钟）")
    return plan


def _category_purchase_zone(name):
    item = db.one("SELECT category FROM item WHERE name LIKE ? LIMIT 1", (f"%{name}%",))
    if item:
        cat = db.one("SELECT purchase_zone FROM category WHERE name=?", (item["category"],))
        if cat and cat.get("purchase_zone"):
            return cat["purchase_zone"]
    return "蔬果"


def t_make_shopping_list(plan_ids=None):
    """F-04 购物清单：按菜单人份换算需料减去现有库存 + 低库存常备品，自动清理已满足项。"""
    if plan_ids:
        placeholders = ",".join("?" for _ in plan_ids)
        plans = db.rows(f"SELECT * FROM menu_plan WHERE id IN ({placeholders})", tuple(plan_ids))
    else:
        plans = db.rows("SELECT * FROM menu_plan WHERE status='planned'")

    # 汇总菜单所需非调料食材（按人份换算）
    needed = {}
    for p in plans:
        rec = db.one("SELECT default_servings FROM recipe WHERE id=?", (p["recipe_id"],)) if p.get("recipe_id") else None
        base_serv = max(int((rec or {}).get("default_servings") or 2), 1)
        scale = float(p.get("servings") or base_serv) / float(base_serv)
        for entry in json.loads(p.get("item_ids") or "[]"):
            name, qty, unit = _parse_ingredient(entry)
            if not name or _is_seasoning(name):
                continue
            cur = needed.get(name, {"qty": 0.0, "unit": unit})
            cur["qty"] += qty * scale
            needed[name] = cur

    totals = _inventory_totals()
    # 先移除未勾选且非手动的旧清单项，重新按实时缺口同步（满足 A-06 消耗/补齐自动联动）
    db.execute("DELETE FROM shopping_list WHERE checked=0 AND source IN ('recipe','menu','staple')")

    added = 0
    for name, info in needed.items():
        have = 0.0
        for inv_name, inv_qty in totals.items():
            if name == inv_name or name in inv_name or inv_name in name:
                have += inv_qty
        shortage = round(info["qty"] - have, 2)
        if shortage > 1e-6:
            qty_str = f"{math.ceil(shortage) if shortage == int(shortage) else shortage}"
            existing = db.one("SELECT id FROM shopping_list WHERE name=? AND checked=0", (name,))
            if not existing:
                db.execute(
                    "INSERT INTO shopping_list VALUES(?,?,?,?,?,?)",
                    (db.uid(), name, qty_str, _category_purchase_zone(name), "recipe", 0),
                )
                added += 1

    # 低于阈值的常备品
    for cat in db.rows("SELECT name, purchase_zone, staple_threshold FROM category WHERE staple_threshold>0"):
        row = db.one("SELECT SUM(qty) AS q FROM item WHERE category=? AND status='in_stock'", (cat["name"],))
        have_cat = float((row or {}).get("q") or 0.0)
        if have_cat + 1e-6 < float(cat["staple_threshold"]):
            label = f"{cat['name']}常备补货"
            if not db.one("SELECT id FROM shopping_list WHERE name=? AND checked=0", (label,)):
                need_qty = max(1, math.ceil(float(cat["staple_threshold"]) - have_cat))
                db.execute(
                    "INSERT INTO shopping_list VALUES(?,?,?,?,?,?)",
                    (db.uid(), label, str(need_qty), cat.get("purchase_zone") or "其他", "staple", 0),
                )
                added += 1

    db.log("生成购物清单", f"更新待买 {added} 项")
    items = db.rows("SELECT * FROM shopping_list ORDER BY checked, zone, name")
    return {"added": added, "items": items}


def _range_start_date(range_):
    td = date.today()
    if range_ in ("this_week", "week"):
        return (td - timedelta(days=td.weekday())).isoformat()
    if range_ == "7d":
        return (td - timedelta(days=6)).isoformat()
    if range_ == "30d":
        return (td - timedelta(days=29)).isoformat()
    return td.replace(day=1).isoformat()


def t_waste_report(range_="month"):
    """F-05 多周期采购、下厨与浪费统计。"""
    since = _range_start_date(range_)
    discard_logs = db.rows(
        "SELECT t.qty, t.created_at, i.unit_price, i.category, i.name "
        "FROM txn t LEFT JOIN item i ON t.item_id=i.id "
        "WHERE t.kind='discard' AND t.created_at>=?",
        (since,),
    )
    in_logs = db.rows(
        "SELECT t.qty, t.created_at, i.unit_price "
        "FROM txn t LEFT JOIN item i ON t.item_id=i.id "
        "WHERE t.kind='in' AND t.created_at>=?",
        (since,),
    )
    cook_notes = db.rows(
        "SELECT DISTINCT note FROM txn WHERE kind='cook' AND created_at>=?",
        (since,),
    )
    undo_notes = db.rows(
        "SELECT DISTINCT note FROM txn WHERE kind='undo_cook' AND created_at>=?",
        (since,),
    )
    consume_cnt = db.one(
        "SELECT COUNT(*) AS n FROM txn WHERE kind='consume' AND created_at>=?",
        (since,),
    )["n"]

    # 按 menu_id 去重计算净下厨次数（撤销后不重复计入）
    cooked_ids = {n["note"].split(":")[1] for n in cook_notes if n.get("note") and ":" in n["note"]}
    undone_ids = {n["note"].split(":")[1] for n in undo_notes if n.get("note") and ":" in n["note"]}
    net_cooks = max(0, len(cooked_ids - undone_ids)) + (len(cook_notes) - len(cooked_ids))

    discard_amount = round(sum(float(r["qty"] or 0) * float(r["unit_price"] or 0) for r in discard_logs), 2)
    purchase_amount = round(sum(float(r["qty"] or 0) * float(r["unit_price"] or 0) for r in in_logs), 2)
    waste_rate = round((discard_amount / purchase_amount) * 100, 1) if purchase_amount > 0 else 0.0

    by_cat = {}
    trend_map = {}
    for r in discard_logs:
        val = float(r["qty"] or 0) * float(r["unit_price"] or 0)
        c = r["category"] or "其他"
        by_cat[c] = round(by_cat.get(c, 0.0) + val, 2)
        d = str(r["created_at"])[:10]
        entry = trend_map.setdefault(d, {"date": d, "discard": 0.0, "purchase": 0.0})
        entry["discard"] = round(entry["discard"] + val, 2)

    for r in in_logs:
        val = float(r["qty"] or 0) * float(r["unit_price"] or 0)
        d = str(r["created_at"])[:10]
        entry = trend_map.setdefault(d, {"date": d, "discard": 0.0, "purchase": 0.0})
        entry["purchase"] = round(entry["purchase"] + val, 2)

    trend = [trend_map[k] for k in sorted(trend_map.keys())]
    if len(discard_logs) == 0:
        summary_text = f"周期内采购 {purchase_amount} 元、下厨/消耗 {net_cooks + consume_cnt} 次，本月还没有丢弃记录。"
    else:
        summary_text = f"周期内采购 {purchase_amount} 元，丢弃 {len(discard_logs)} 次共 {discard_amount} 元，浪费率 {waste_rate}%。"

    return {
        "range": range_,
        "since": since,
        "count": len(discard_logs),
        "amount": discard_amount,
        "purchase_amount": purchase_amount,
        "cook_count": net_cooks,
        "consume_count": consume_cnt,
        "waste_rate": waste_rate,
        "by_category": sorted(by_cat.items(), key=lambda x: -x[1]),
        "trend": trend,
        "summary_text": summary_text,
    }


def t_monthly_digest():
    """F-06 月度小结。"""
    waste = t_waste_report("month")
    if waste["count"] == 0:
        text = f"本月采购约 {waste['purchase_amount']} 元，下厨 {waste['cook_count']} 次，本月还没有丢弃记录。"
    else:
        text = f"本月丢弃 {waste['count']} 次，约 {waste['amount']} 元（浪费率 {waste['waste_rate']}%）；下厨 {waste['cook_count']} 次。"
    return {
        "waste_amount": waste["amount"],
        "waste_count": waste["count"],
        "purchase_amount": waste["purchase_amount"],
        "cook_count": waste["cook_count"],
        "waste_rate": waste["waste_rate"],
        "text": text,
    }


def t_remember_taboo(text_or_list):
    """记住用户忌口。"""
    cfg = db.load_config()
    avoid = set(cfg.get("avoid_foods") or [])
    if isinstance(text_or_list, list):
        tokens = [str(x).strip() for x in text_or_list]
    else:
        cleaned = str(text_or_list).replace("我不吃", ",").replace("不吃", ",").replace("忌口", ",")
        tokens = cleaned.replace("、", ",").replace("，", ",").replace("。", ",").split(",")
    for token in tokens:
        t = token.strip(" ：:;；")
        if t and len(t) < 12:
            avoid.add(t)
    cfg["avoid_foods"] = sorted(avoid)
    db.save_config(cfg)
    db.log("设置忌口", "、".join(cfg["avoid_foods"]))
    return {"avoid_foods": cfg["avoid_foods"]}


TOOL_MAP = {
    "add_items": lambda a: t_add_items(a.get("items", [])),
    "query_inventory": lambda a: t_query_inventory(
        a.get("keyword"), a.get("zone"), a.get("category"), a.get("expiring_within_days")
    ),
    "consume_item": lambda a: t_consume(a.get("item_id"), a.get("quantity", 1)),
    "discard_item": lambda a: t_discard(a.get("item_id"), a.get("quantity", 1), a.get("reason", "过期丢弃")),
    "plan_menu": lambda a: t_plan_menu(a.get("days", 3), a.get("max_cook_minutes", 25)),
    "generate_shopping_list": lambda a: t_make_shopping_list(a.get("plan_ids")),
    "waste_report": lambda a: t_waste_report(a.get("range", "month")),
    "monthly_digest": lambda a: t_monthly_digest(),
    "remember_preference": lambda a: t_remember_taboo(a.get("avoid_foods", [])),
}
