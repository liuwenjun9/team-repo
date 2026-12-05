/* 冰箱管家 · 智能体增强版（仅前端，不改后端接口）
 * 通过 window.__AgentEnhanced 挂到 /agent 路由。
 */
(function () {
  "use strict";

  var STORAGE_KEY = "fridgebuddy.agent.pro.v1";
  var DRAFT_KEY = "fridgebuddy.agent.pro.draft";
  var STYLE_ID = "agent-pro-style";

  var TOOL_META = {
    add_items: { icon: "📥", label: "批量入库", desc: "把食材批量加入库存（写操作，需确认）" },
    query_inventory: { icon: "🧊", label: "查询库存", desc: "按关键词/分区/临期查询库存" },
    consume_item: { icon: "🍽️", label: "消耗食材", desc: "扣减指定食材库存（写操作，需确认）" },
    discard_item: { icon: "🗑️", label: "丢弃食材", desc: "记录丢弃并计入浪费统计（写操作，需确认）" },
    plan_menu: { icon: "🍱", label: "菜单编排", desc: "临期优先、避开忌口生成午晚餐" },
    generate_shopping_list: { icon: "🛒", label: "采购清单", desc: "按菜单缺料与低库存常备品补货" },
    waste_report: { icon: "📊", label: "浪费统计", desc: "查看多周期采购、下厨与浪费数据" },
    monthly_digest: { icon: "📝", label: "月度小结", desc: "生成本月消费与浪费小结" },
    remember_preference: { icon: "🚫", label: "记住忌口", desc: "记住不吃或忌口的食材" }
  };

  var WRITE_TOOLS = { add_items: 1, consume_item: 1, discard_item: 1 };
  var DATA_TOOLS = {
    query_inventory: 1,
    plan_menu: 1,
    generate_shopping_list: 1,
    waste_report: 1,
    monthly_digest: 1,
    remember_preference: 1,
    add_items: 1,
    consume_item: 1,
    discard_item: 1
  };

  var QUICK_PROMPTS = [
    { icon: "🌙", text: "今晚吃什么" },
    { icon: "⏰", text: "有哪些快坏的临期食材" },
    { icon: "🧊", text: "查一下库存" },
    { icon: "🍽️", text: "青椒用完了" },
    { icon: "📥", text: "入库西红柿2个、鸡蛋3个" },
    { icon: "🚫", text: "我不吃香菜" },
    { icon: "🛒", text: "生成购物清单" },
    { icon: "📊", text: "看看本月浪费统计" },
    { icon: "📝", text: "月度小结" }
  ];

  function E(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var value = attrs[key];
        if (value === null || value === undefined || value === false) return;
        if (key === "class") node.className = value;
        else if (key === "text") node.textContent = value;
        else if (key === "style" && typeof value === "object") {
          Object.keys(value).forEach(function (k) { node.style[k] = value[k]; });
        } else if (key === "dataset" && typeof value === "object") {
          Object.keys(value).forEach(function (k) { node.dataset[k] = value[k]; });
        } else if (key.slice(0, 2) === "on" && typeof value === "function") {
          node.addEventListener(key.slice(2).toLowerCase(), value);
        } else if (value === true) {
          node.setAttribute(key, "");
        } else {
          node.setAttribute(key, value);
        }
      });
    }
    if (children !== null && children !== undefined) appendChildren(node, children);
    return node;
  }

  function appendChildren(node, children) {
    if (Array.isArray(children)) {
      children.forEach(function (child) { appendChildren(node, child); });
      return;
    }
    if (children === null || children === undefined || children === false) return;
    if (children instanceof Node) node.appendChild(children);
    else node.appendChild(document.createTextNode(String(children)));
  }

  function badge(text, cls) {
    return E("span", { class: "badge " + (cls || "badge-gray"), text: text });
  }

  function fmtNum(value, digits) {
    var n = Number(value);
    if (!isFinite(n)) return "0";
    var fixed = n.toFixed(digits === undefined ? 1 : digits);
    return fixed.replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");
  }

  function fmtMoney(value) {
    var n = Number(value);
    return isFinite(n) ? n.toFixed(2).replace(/\.00$/, "") : "0";
  }

  function nowTime() {
    var d = new Date();
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  function dayLabel(iso) {
    if (!iso) return "";
    var today = new Date();
    var base = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
    if (iso === base) return "今天";
    var t = new Date(today.getTime());
    t.setDate(t.getDate() + 1);
    var tom = t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
    if (iso === tom) return "明天";
    var parts = String(iso).split("-");
    return parts.length === 3 ? Number(parts[1]) + "月" + Number(parts[2]) + "日" : iso;
  }

  function mealLabel(meal) {
    return meal === "lunch" ? "午餐" : meal === "dinner" ? "晚餐" : meal || "一餐";
  }

  function levelBadge(level, daysLeft) {
    if (level === "expired" || Number(daysLeft) < 0) return badge("已过期", "badge-red");
    if (level === "red") return badge("临期", "badge-red");
    if (level === "yellow") return badge("注意", "badge-yellow");
    if (level === "green") return badge("充足", "badge-green");
    return badge(String(level || "未知"), "badge-gray");
  }

  function toolMeta(name) {
    return TOOL_META[name] || { icon: "🔧", label: name || "工具", desc: "" };
  }

  function shortJson(value, max) {
    var text;
    try { text = JSON.stringify(value); } catch (_) { text = String(value); }
    if (!text) return "";
    var limit = max || 90;
    return text.length > limit ? text.slice(0, limit) + "…" : text;
  }

  function api(path, options) {
    options = options || {};
    var headers = Object.assign({}, options.headers || {});
    if (options.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
    return fetch(path, Object.assign({}, options, { headers: headers })).then(function (res) {
      return res.text().then(function (raw) {
        var data = null;
        if (raw) {
          try { data = JSON.parse(raw); } catch (_) { data = raw; }
        }
        if (!res.ok) {
          var msg = data && data.error ? data.error : "请求失败（HTTP " + res.status + "）";
          throw new Error(msg);
        }
        return data;
      });
    });
  }

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var css = [
      ".agent-pro{display:grid;grid-template-columns:minmax(0,1fr) 310px;gap:16px;align-items:start}",
      ".agent-pro *{box-sizing:border-box}",
      ".ap-hero{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;flex-wrap:wrap;background:linear-gradient(135deg,#2f6b52,#234f3c);color:#fff;border-radius:14px;padding:18px 20px;margin-bottom:16px;box-shadow:0 8px 24px rgba(47,107,82,.18)}",
      ".ap-hero-title{font-size:18px;font-weight:800;letter-spacing:.3px}",
      ".ap-hero-sub{font-size:12.5px;opacity:.88;margin-top:5px;line-height:1.6}",
      ".ap-hero-actions{display:flex;gap:8px;flex-wrap:wrap}",
      ".ap-hero .btn{background:rgba(255,255,255,.13);border-color:rgba(255,255,255,.32);color:#fff}",
      ".ap-hero .btn:hover{background:rgba(255,255,255,.22);border-color:#fff;color:#fff}",
      ".ap-chat{background:var(--card);border:1px solid var(--border);border-radius:14px;box-shadow:var(--shadow);overflow:hidden;display:flex;flex-direction:column;min-width:0}",
      ".ap-chat-top{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 16px;border-bottom:1px solid var(--border);background:#fff}",
      ".ap-chat-title{font-size:14px;font-weight:800;display:flex;align-items:center;gap:8px}",
      ".ap-chat-title .dot{width:8px;height:8px;border-radius:50%;background:var(--green);box-shadow:0 0 0 3px var(--green-bg)}",
      ".ap-chat-meta{font-size:12px;color:var(--muted);display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
      ".ap-messages{padding:16px;display:flex;flex-direction:column;gap:14px;height:calc(100vh - 330px);min-height:380px;max-height:760px;overflow-y:auto;scroll-behavior:smooth;background:linear-gradient(180deg,#fcfcfa 0%,#faf9f6 100%)}",
      ".ap-msg{display:flex;gap:10px;align-items:flex-start;max-width:100%}",
      ".ap-msg.user{justify-content:flex-end}",
      ".ap-avatar{width:32px;height:32px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800;flex:0 0 32px;background:var(--brand-soft);color:var(--brand);border:1px solid #dbe7df}",
      ".ap-msg.user .ap-avatar{background:var(--brand);color:#fff;border-color:var(--brand);order:2}",
      ".ap-body{min-width:0;max-width:calc(100% - 42px);display:flex;flex-direction:column;gap:7px}",
      ".ap-msg.user .ap-body{align-items:flex-end}",
      ".ap-bubble{background:#fff;border:1px solid var(--border);border-radius:12px;padding:10px 13px;line-height:1.65;box-shadow:0 1px 3px rgba(34,37,31,.03);white-space:pre-wrap;word-break:break-word}",
      ".ap-msg.user .ap-bubble{background:var(--brand);border-color:var(--brand);color:#fff}",
      ".ap-bubble.error{border-color:#fecaca;background:var(--red-bg);color:var(--red)}",
      ".ap-tool-row{display:flex;gap:6px;flex-wrap:wrap}",
      ".ap-tool-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:999px;background:#f1f5f9;border:1px solid #cbd5e1;color:#475569;font-size:11.5px;font-weight:700}",
      ".ap-tool-chip.ok{background:var(--green-bg);border-color:#a7f3d0;color:var(--green)}",
      ".ap-tool-chip.pending{background:var(--yellow-bg);border-color:#fde68a;color:var(--yellow)}",
      ".ap-tool-chip .args{font-weight:500;opacity:.72;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".ap-confirm{border:1px solid #fde68a;background:var(--yellow-bg);border-radius:12px;padding:12px;max-width:640px;box-shadow:var(--shadow)}",
      ".ap-confirm-title{font-weight:800;color:var(--yellow);font-size:13.5px;display:flex;align-items:center;gap:6px}",
      ".ap-confirm-summary{margin-top:5px;color:var(--text);font-size:13px;line-height:1.6}",
      ".ap-confirm details{margin-top:8px;font-size:12px;color:var(--muted)}",
      ".ap-confirm pre{margin:6px 0 0;padding:8px;background:#fff;border:1px solid #fde68a;border-radius:8px;overflow:auto;max-height:170px;font-size:11.5px;color:var(--text)}",
      ".ap-confirm-actions{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}",
      ".ap-result{border:1px solid var(--border);border-radius:12px;background:#fff;padding:12px;max-width:680px;box-shadow:0 1px 3px rgba(34,37,31,.03)}",
      ".ap-result-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:9px}",
      ".ap-result-title{font-size:13px;font-weight:800;color:var(--brand);display:flex;align-items:center;gap:6px}",
      ".ap-result-sub{font-size:11.5px;color:var(--muted)}",
      ".ap-stat-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}",
      ".ap-stat{background:var(--bg);border:1px solid var(--border);border-radius:10px;padding:8px 10px}",
      ".ap-stat b{display:block;font-size:17px;color:var(--brand);line-height:1.2}",
      ".ap-stat span{font-size:11px;color:var(--muted)}",
      ".ap-list{display:flex;flex-direction:column;gap:7px;margin-top:2px}",
      ".ap-list-row{display:flex;align-items:center;gap:8px;justify-content:space-between;border-bottom:1px dashed var(--border);padding:6px 0;font-size:12.5px}",
      ".ap-list-row:last-child{border-bottom:none;padding-bottom:0}",
      ".ap-list-row .name{font-weight:700;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".ap-list-row .qty{color:var(--muted);white-space:nowrap}",
      ".ap-menu-day{border:1px solid var(--border);border-radius:10px;padding:8px;margin-bottom:8px;background:var(--bg)}",
      ".ap-menu-day:last-child{margin-bottom:0}",
      ".ap-menu-day-title{font-size:12px;font-weight:800;color:var(--brand);margin-bottom:6px}",
      ".ap-menu-row{display:flex;gap:8px;align-items:flex-start;padding:6px 0;border-top:1px dashed var(--border)}",
      ".ap-menu-row:first-of-type{border-top:none;padding-top:0}",
      ".ap-meal{flex:0 0 40px;font-size:11px;font-weight:800;color:var(--muted);padding-top:2px}",
      ".ap-dish{font-weight:800;font-size:12.5px}",
      ".ap-dish-reason{font-size:11.5px;color:var(--muted);margin-top:2px;line-height:1.5}",
      ".ap-bar{height:7px;border-radius:999px;background:#eef1ec;overflow:hidden;margin-top:5px}",
      ".ap-bar>i{display:block;height:100%;border-radius:999px;background:var(--brand)}",
      ".ap-pref{display:flex;gap:6px;flex-wrap:wrap}",
      ".ap-chip{display:inline-flex;align-items:center;padding:3px 9px;border-radius:999px;background:var(--brand-soft);border:1px solid #dbe7df;color:var(--brand);font-size:12px;font-weight:700}",
      ".ap-meta{display:flex;align-items:center;gap:8px;font-size:11px;color:var(--muted);flex-wrap:wrap}",
      ".ap-link{color:var(--brand);font-weight:700;font-size:12px;text-decoration:none;cursor:pointer}",
      ".ap-link:hover{text-decoration:underline}",
      ".ap-composer-wrap{border-top:1px solid var(--border);padding:12px 14px;background:#fff}",
      ".ap-composer{display:flex;gap:10px;align-items:flex-end}",
      ".ap-composer textarea{flex:1;min-height:42px;max-height:130px;resize:none;padding:10px 12px;border:1px solid var(--border);border-radius:10px;background:var(--bg);outline:none;line-height:1.55}",
      ".ap-composer textarea:focus{border-color:var(--brand);background:#fff}",
      ".ap-composer .send{height:42px;padding:0 18px;white-space:nowrap}",
      ".ap-composer-tip{font-size:11px;color:var(--muted);margin-top:6px}",
      ".ap-typing{display:inline-flex;gap:4px;align-items:center;padding:12px 14px}",
      ".ap-typing i{width:6px;height:6px;border-radius:50%;background:var(--brand-light);animation:apBlink 1.2s infinite ease-in-out}",
      ".ap-typing i:nth-child(2){animation-delay:.15s}.ap-typing i:nth-child(3){animation-delay:.3s}",
      "@keyframes apBlink{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-2px)}}",
      ".ap-side{display:flex;flex-direction:column;gap:14px;min-width:0}",
      ".ap-side-card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:14px;box-shadow:var(--shadow)}",
      ".ap-side-title{font-size:13px;font-weight:800;display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;color:var(--text)}",
      ".ap-side-title .btn{padding:2px 7px;font-size:11px}",
      ".ap-side-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px}",
      ".ap-side-stat{background:var(--bg);border:1px solid var(--border);border-radius:10px;padding:8px}",
      ".ap-side-stat b{display:block;font-size:18px;color:var(--brand);line-height:1.2}",
      ".ap-side-stat span{font-size:11px;color:var(--muted)}",
      ".ap-mode{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;background:var(--brand-soft);border:1px solid #dbe7df;border-radius:10px;font-size:12px;margin-bottom:9px}",
      ".ap-mode b{color:var(--brand)}",
      ".ap-quick{display:flex;flex-direction:column;gap:6px}",
      ".ap-quick button{display:flex;align-items:center;gap:8px;width:100%;text-align:left;border:1px solid var(--border);background:#fff;border-radius:9px;padding:7px 9px;cursor:pointer;font-size:12.5px;color:var(--text);transition:all .15s}",
      ".ap-quick button:hover{border-color:var(--brand);background:var(--brand-soft);color:var(--brand)}",
      ".ap-tool-list{display:flex;flex-direction:column;gap:7px}",
      ".ap-tool-item{display:flex;gap:8px;align-items:flex-start;padding:6px 0;border-bottom:1px dashed var(--border)}",
      ".ap-tool-item:last-child{border-bottom:none;padding-bottom:0}",
      ".ap-tool-icon{width:26px;height:26px;border-radius:8px;background:var(--brand-soft);display:flex;align-items:center;justify-content:center;flex:0 0 26px;font-size:13px}",
      ".ap-tool-name{font-size:12px;font-weight:800;line-height:1.3}",
      ".ap-tool-desc{font-size:10.5px;color:var(--muted);line-height:1.4;margin-top:1px}",
      ".ap-empty{color:var(--muted);font-size:12px;text-align:center;padding:8px 0}",
      ".ap-expiring{display:flex;flex-direction:column;gap:5px;margin-top:9px}",
      ".ap-expiring-row{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;color:var(--muted)}",
      ".ap-expiring-row b{color:var(--text);font-size:12px}",
      ".ap-unchecked{opacity:.6;text-decoration:line-through}",
      "@media(max-width:980px){.agent-pro{grid-template-columns:minmax(0,1fr)}.ap-messages{height:auto;max-height:62vh}.ap-side{order:2}}",
      "@media(max-width:640px){.ap-hero{padding:14px}.ap-messages{padding:12px;max-height:58vh}.ap-stat-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.ap-chat-top{padding:10px 12px}.ap-composer-wrap{padding:10px 12px}}"
    ].join("\n");
    var style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = css;
    document.head.appendChild(style);
  }

  function initialState() {
    return {
      messages: [greeting()],
      busy: false,
      disposed: false,
      refs: {},
      root: null,
      messagesEl: null,
      textarea: null,
      sendBtn: null,
      clearBtn: null,
      refreshBtn: null
    };
  }

  function greeting() {
    return {
      id: uid(),
      role: "assistant",
      reply: "你好！我是冰箱管家智能体 👋\n可以帮你查库存、排菜单、列采购清单、看浪费统计，也能记住你不吃什么。\n\n要改库存的操作（入库 / 消耗 / 丢弃）我会先弹确认卡片，你确认后才会执行。",
      tool: "none",
      tool_calls: [],
      time: Date.now()
    };
  }

  function uid() {
    return "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function loadHistory(state) {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || !parsed.length) return;
      state.messages = parsed.filter(function (m) {
        return m && (m.role === "user" || m.role === "assistant") && typeof m.reply === "string";
      }).slice(-40);
      if (!state.messages.length) state.messages = [greeting()];
    } catch (_) {
      state.messages = [greeting()];
    }
  }

  function persist(state) {
    try {
      var keep = state.messages.slice(-40).map(function (m) {
        return {
          id: m.id,
          role: m.role,
          reply: m.reply,
          tool: m.tool,
          tool_calls: m.tool_calls,
          requires_confirmation: m.requires_confirmation,
          pending_action: m.pending_action,
          data: m.data,
          handled: m.handled,
          error: m.error,
          retryText: m.retryText,
          time: m.time
        };
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(keep));
    } catch (_) {}
  }

  function saveDraft(state, text) {
    try {
      if (text) localStorage.setItem(DRAFT_KEY, text);
      else localStorage.removeItem(DRAFT_KEY);
    } catch (_) {}
  }

  function loadDraft() {
    try { return localStorage.getItem(DRAFT_KEY) || ""; } catch (_) { return ""; }
  }

  function buildUI(state) {
    var root = state.root;
    root.textContent = "";

    var hero = E("div", { class: "ap-hero" }, [
      E("div", null, [
        E("div", { class: "ap-hero-title", text: "💬 冰箱管家智能体" }),
        E("div", { class: "ap-hero-sub", text: "9 个工具直连 · 写操作先确认 · 库存 / 菜单 / 采购 / 统计 / 忌口一站式处理" })
      ]),
      E("div", { class: "ap-hero-actions" }, [
        E("button", {
          class: "btn btn-sm",
          type: "button",
          text: "🧹 清空对话",
          onclick: function () { clearChat(state); }
        })
      ])
    ]);

    var grid = E("div", { class: "agent-pro" });

    // ---------------- 聊天区 ----------------
    var chat = E("section", { class: "ap-chat" });
    var chatTop = E("div", { class: "ap-chat-top" }, [
      E("div", { class: "ap-chat-title" }, [
        E("span", { class: "dot" }),
        E("span", { text: "对话" }),
        badge("9 工具直连", "badge-green")
      ]),
      E("div", { class: "ap-chat-meta" }, [
        E("span", { id: "ap-chat-status", text: "已就绪" })
      ])
    ]);
    state.refs.chatStatus = chatTop.querySelector("#ap-chat-status");

    var messagesEl = E("div", { class: "ap-messages", id: "ap-messages" });
    state.messagesEl = messagesEl;

    var textarea = E("textarea", {
      rows: "1",
      placeholder: "例如：今晚吃什么 / 青椒用完了 / 入库西红柿2个、鸡蛋3个 / 我不吃香菜",
      "aria-label": "给智能体发送消息"
    });
    state.textarea = textarea;

    var sendBtn = E("button", { class: "btn btn-primary send", type: "submit", text: "发送" });
    state.sendBtn = sendBtn;

    var form = E("form", { class: "ap-composer" }, [textarea, sendBtn]);
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      sendText(state, textarea.value);
    });
    textarea.addEventListener("keydown", function (event) {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendText(state, textarea.value);
      }
    });
    textarea.addEventListener("input", function () {
      autoGrow(textarea);
      saveDraft(state, textarea.value);
    });

    var composer = E("div", { class: "ap-composer-wrap" }, [
      form,
      E("div", { class: "ap-composer-tip", text: "Enter 发送，Shift + Enter 换行 · 写操作会先出现确认卡片，取消不会改动库存" })
    ]);

    appendChildren(chat, [chatTop, messagesEl, composer]);
    grid.appendChild(chat);

    // ---------------- 侧栏 ----------------
    var side = E("aside", { class: "ap-side" });

    var overview = E("div", { class: "ap-side-card" });
    overview.appendChild(E("div", { class: "ap-side-title" }, [
      E("span", { text: "📌 实时概览" }),
      E("button", {
        class: "btn",
        type: "button",
        text: "刷新",
        onclick: function () { loadStats(state); }
      })
    ]));
    var mode = E("div", { class: "ap-mode" }, [
      E("span", { text: "运行模式" }),
      E("b", { id: "ap-mode", text: "读取中…" })
    ]);
    overview.appendChild(mode);
    state.refs.mode = mode.querySelector("#ap-mode");

    var sideStats = E("div", { class: "ap-side-stats" });
    state.refs.stock = E("div", { class: "ap-side-stat" }, [E("b", { text: "–" }), E("span", { text: "在库食材" })]);
    state.refs.expiring = E("div", { class: "ap-side-stat" }, [E("b", { text: "–" }), E("span", { text: "临期/过期" })]);
    state.refs.shopping = E("div", { class: "ap-side-stat" }, [E("b", { text: "–" }), E("span", { text: "待买清单" })]);
    state.refs.menu = E("div", { class: "ap-side-stat" }, [E("b", { text: "–" }), E("span", { text: "计划餐数" })]);
    appendChildren(sideStats, [state.refs.stock, state.refs.expiring, state.refs.shopping, state.refs.menu]);
    overview.appendChild(sideStats);

    state.refs.expiringList = E("div", { class: "ap-expiring" });
    overview.appendChild(state.refs.expiringList);
    side.appendChild(overview);

    var quick = E("div", { class: "ap-side-card" });
    quick.appendChild(E("div", { class: "ap-side-title" }, [E("span", { text: "⚡ 快捷指令" })]));
    var quickList = E("div", { class: "ap-quick" });
    QUICK_PROMPTS.forEach(function (item) {
      quickList.appendChild(E("button", {
        type: "button",
        onclick: function () {
          if (state.busy) return;
          state.textarea.value = item.text;
          saveDraft(state, item.text);
          autoGrow(state.textarea);
          state.textarea.focus();
          sendText(state, item.text);
        }
      }, [E("span", { text: item.icon }), E("span", { text: item.text })]));
    });
    quick.appendChild(quickList);
    side.appendChild(quick);

    var tools = E("div", { class: "ap-side-card" });
    tools.appendChild(E("div", { class: "ap-side-title" }, [
      E("span", { text: "🔧 工具能力" }),
      badge("9 项", "badge-gray")
    ]));
    var toolList = E("div", { class: "ap-tool-list" });
    Object.keys(TOOL_META).forEach(function (name) {
      var meta = TOOL_META[name];
      toolList.appendChild(E("div", { class: "ap-tool-item" }, [
        E("div", { class: "ap-tool-icon", text: meta.icon }),
        E("div", null, [
          E("div", { class: "ap-tool-name", text: meta.label }),
          E("div", { class: "ap-tool-desc", text: meta.desc })
        ])
      ]));
    });
    tools.appendChild(toolList);
    side.appendChild(tools);

    grid.appendChild(side);
    root.appendChild(hero);
    root.appendChild(grid);

    var draft = loadDraft();
    if (draft) {
      textarea.value = draft;
      autoGrow(textarea);
    }
  }

  function autoGrow(textarea) {
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = Math.min(textarea.scrollHeight || 42, 130) + "px";
  }

  function updateComposer(state) {
    if (!state.sendBtn) return;
    state.sendBtn.disabled = state.busy;
    state.sendBtn.textContent = state.busy ? "处理中…" : "发送";
    if (state.textarea) state.textarea.disabled = false;
    if (state.refs.chatStatus) state.refs.chatStatus.textContent = state.busy ? "智能体思考中…" : "已就绪";
  }

  function renderMessages(state) {
    var container = state.messagesEl;
    if (!container) return;
    container.textContent = "";
    state.messages.forEach(function (msg) {
      container.appendChild(renderMessage(state, msg));
    });
    if (state.busy) {
      container.appendChild(E("div", { class: "ap-msg" }, [
        E("div", { class: "ap-avatar", text: "AI" }),
        E("div", { class: "ap-body" }, [
          E("div", { class: "ap-bubble" }, [
            E("span", { class: "ap-typing" }, [E("i"), E("i"), E("i")])
          ])
        ])
      ]));
    }
    requestAnimationFrame(function () {
      if (container) container.scrollTop = container.scrollHeight;
    });
  }

  function renderMessage(state, msg) {
    var isUser = msg.role === "user";
    var row = E("div", { class: "ap-msg " + (isUser ? "user" : "assistant") });
    var avatar = E("div", { class: "ap-avatar", text: isUser ? "你" : "AI" });
    var body = E("div", { class: "ap-body" });

    var bubble = E("div", { class: "ap-bubble" + (msg.error ? " error" : ""), text: msg.reply || "" });
    body.appendChild(bubble);

    if (!isUser) {
      var chips = renderToolChips(msg);
      if (chips) body.appendChild(chips);

      var rich = renderRichData(state, msg);
      if (rich) body.appendChild(rich);

      if (msg.requires_confirmation && msg.pending_action && !msg.handled) {
        body.appendChild(renderConfirmation(state, msg));
      }

      var meta = E("div", { class: "ap-meta" }, [
        E("span", { text: msg.time ? formatTime(msg.time) : nowTime() }),
        msg.tool && msg.tool !== "none" ? E("span", { text: "· " + toolMeta(msg.tool).label }) : null,
        msg.data && msg.data.degraded ? badge("本地模板模式", "badge-yellow") : null,
        msg.error && msg.retryText ? E("button", {
          class: "btn btn-sm",
          type: "button",
          text: "重试",
          onclick: function () { sendText(state, msg.retryText); }
        }) : null,
        E("button", {
          class: "btn btn-sm",
          type: "button",
          text: "复制",
          onclick: function () { copyText(msg.reply || ""); }
        })
      ]);
      body.appendChild(meta);
    }

    appendChildren(row, [avatar, body]);
    return row;
  }

  function formatTime(ts) {
    var d = new Date(ts);
    if (isNaN(d.getTime())) return nowTime();
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  function renderToolChips(msg) {
    var calls = Array.isArray(msg.tool_calls) ? msg.tool_calls.slice() : [];
    if (!calls.length && msg.tool && msg.tool !== "none") {
      calls = [{ tool: msg.tool, args: null }];
    }
    if (!calls.length) return null;
    var row = E("div", { class: "ap-tool-row" });
    calls.forEach(function (call) {
      var name = call && call.tool ? call.tool : "unknown";
      var meta = toolMeta(name);
      var status = call && call.status === "pending_confirm" ? "pending" : (call && call.confirmed ? "ok" : "");
      var chip = E("span", { class: "ap-tool-chip " + status });
      chip.appendChild(E("span", { text: meta.icon + " " + meta.label }));
      if (call && call.args) {
        chip.appendChild(E("span", { class: "args", text: shortJson(call.args, 70) }));
      }
      if (status === "pending") chip.appendChild(E("span", { text: "待确认" }));
      row.appendChild(chip);
    });
    return row;
  }

  function renderRichData(state, msg) {
    var data = msg.data;
    if (!data || typeof data !== "object") return null;
    if (msg.tool && !DATA_TOOLS[msg.tool]) return null;

    var body = null;
    switch (msg.tool) {
      case "query_inventory": body = renderInventory(data); break;
      case "plan_menu": body = renderMenu(data); break;
      case "generate_shopping_list": body = renderShopping(state, data); break;
      case "waste_report": body = renderWaste(data); break;
      case "monthly_digest": body = renderDigest(data); break;
      case "remember_preference": body = renderPreference(data); break;
      case "add_items": body = renderAddResult(data); break;
      case "consume_item":
      case "discard_item": body = renderItemActionResult(data); break;
      default: return null;
    }

    if (!body) return null;

    var card = E("div", { class: "ap-result" });
    card.appendChild(body);
    var detail = E("details", { style: { marginTop: "8px", fontSize: "11px", color: "var(--muted)" } }, [
      E("summary", { text: "查看原始数据", style: { cursor: "pointer" } }),
      E("pre", {
        text: JSON.stringify(data, null, 2),
        style: {
          margin: "6px 0 0",
          padding: "8px",
          background: "var(--bg)",
          border: "1px solid var(--border)",
          borderRadius: "8px",
          maxHeight: "180px",
          overflow: "auto",
          whiteSpace: "pre-wrap",
          wordBreak: "break-all",
          fontSize: "11px"
        }
      })
    ]);
    card.appendChild(detail);
    return card;
  }

  function resultHead(icon, title, sub) {
    return E("div", { class: "ap-result-head" }, [
      E("div", { class: "ap-result-title" }, [E("span", { text: icon }), E("span", { text: title })]),
      sub ? E("div", { class: "ap-result-sub", text: sub }) : null
    ]);
  }

  function renderInventory(data) {
    if (!Array.isArray(data)) return null;
    var wrap = document.createDocumentFragment();
    wrap.appendChild(resultHead("🧊", "库存查询结果", "共 " + data.length + " 批在库食材"));
    if (!data.length) {
      wrap.appendChild(E("div", { class: "ap-empty", text: "当前没有匹配的库存。" }));
      return wrap;
    }
    var list = E("div", { class: "ap-list" });
    data.slice(0, 10).forEach(function (item) {
      var days = Number(item.days_left);
      list.appendChild(E("div", { class: "ap-list-row" }, [
        E("div", { style: { minWidth: "0" } }, [
          E("div", { class: "name", text: (item.name || "未知") + " · " + fmtNum(item.qty) + (item.unit || "") }),
          E("div", { class: "qty", text: (item.zone || "冷藏") + " · 到期 " + (item.expire_at || "–") })
        ]),
        E("div", { style: { display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" } }, [
          levelBadge(item.level, days),
          E("span", { class: "qty", text: isFinite(days) ? (days < 0 ? "已过期 " + Math.abs(days) + " 天" : "剩 " + days + " 天") : "" })
        ])
      ]));
    });
    wrap.appendChild(list);
    if (data.length > 10) {
      wrap.appendChild(E("div", { class: "ap-result-sub", text: "仅展示前 10 项，完整列表请到「我的冰箱」查看。" }));
    }
    wrap.appendChild(E("a", { class: "ap-link", href: "#/inventory", text: "打开我的冰箱 →" }));
    return wrap;
  }

  function renderMenu(data) {
    var rows = Array.isArray(data) ? data : (data && Array.isArray(data.plan) ? data.plan : []);
    if (!rows.length) return null;
    var wrap = document.createDocumentFragment();
    wrap.appendChild(resultHead("🍱", "菜单编排结果", "共 " + rows.length + " 餐 · 临期优先"));
    var byDay = {};
    rows.forEach(function (row) {
      var key = row.day || "未定日期";
      if (!byDay[key]) byDay[key] = [];
      byDay[key].push(row);
    });
    Object.keys(byDay).sort().forEach(function (day) {
      var dayBox = E("div", { class: "ap-menu-day" });
      dayBox.appendChild(E("div", { class: "ap-menu-day-title", text: dayLabel(day) + " · " + day }));
      byDay[day].forEach(function (row) {
        var dish = E("div", null, [
          E("div", { class: "ap-dish", text: row.dish_name || "暂无匹配菜谱" }),
          E("div", { class: "ap-dish-reason", text: row.reason || "" })
        ]);
        var meta = E("div", { style: { display: "flex", gap: "5px", flexWrap: "wrap", marginTop: "4px" } }, [
          row.can_cook ? badge("主料齐全", "badge-green") : badge("有缺料", "badge-yellow"),
          row.cook_minutes ? badge(row.cook_minutes + " 分钟", "badge-gray") : null
        ]);
        if (Array.isArray(row.missing) && row.missing.length) {
          meta.appendChild(badge("缺 " + row.missing.map(function (m) { return m.name; }).join("、"), "badge-red"));
        }
        dish.appendChild(meta);
        dayBox.appendChild(E("div", { class: "ap-menu-row" }, [
          E("div", { class: "ap-meal", text: mealLabel(row.meal) }),
          dish
        ]));
      });
      wrap.appendChild(dayBox);
    });
    wrap.appendChild(E("a", { class: "ap-link", href: "#/menu", text: "打开菜单编排 →" }));
    return wrap;
  }

  function renderShopping(state, data) {
    if (!data || typeof data !== "object") return null;
    var items = Array.isArray(data.items) ? data.items : [];
    var wrap = document.createDocumentFragment();
    wrap.appendChild(resultHead("🛒", "采购清单", "本次新增 " + (data.added || 0) + " 项 · 待买 " + items.filter(function (i) { return !i.checked; }).length + " 项"));
    if (!items.length) {
      wrap.appendChild(E("div", { class: "ap-empty", text: "当前没有待买项。" }));
      return wrap;
    }
    var list = E("div", { class: "ap-list" });
    items.slice(0, 15).forEach(function (item) {
      var checked = !!item.checked;
      var row = E("div", { class: "ap-list-row" + (checked ? " ap-unchecked" : "") });
      var left = E("div", { style: { display: "flex", alignItems: "center", gap: "8px", minWidth: "0" } });
      var cb = E("input", { type: "checkbox", "aria-label": "勾选 " + (item.name || "") });
      cb.checked = checked;
      cb.addEventListener("change", function () {
        var next = cb.checked;
        cb.disabled = true;
        api("/shopping/" + encodeURIComponent(item.id), {
          method: "PATCH",
          body: JSON.stringify({ checked: next })
        }).then(function (updated) {
          item.checked = updated && updated.checked !== undefined ? updated.checked : (next ? 1 : 0);
          row.classList.toggle("ap-unchecked", !!item.checked);
          if (state) loadStats(state);
        }).catch(function (err) {
          cb.checked = !next;
          alert("更新清单失败：" + err.message);
        }).finally(function () { cb.disabled = false; });
      });
      left.appendChild(cb);
      left.appendChild(E("span", { class: "name", text: item.name || "未命名" }));
      row.appendChild(left);
      row.appendChild(E("span", { class: "qty", text: (item.qty || "1") + " · " + (item.zone || "蔬果") }));
      list.appendChild(row);
    });
    wrap.appendChild(list);
    if (items.length > 15) {
      wrap.appendChild(E("div", { class: "ap-result-sub", text: "仅展示前 15 项，完整清单请到「采购清单」查看。" }));
    }
    wrap.appendChild(E("a", { class: "ap-link", href: "#/shopping", text: "打开采购清单 →" }));
    return wrap;
  }

  function renderWaste(data) {
    if (!data || typeof data !== "object") return null;
    var wrap = document.createDocumentFragment();
    wrap.appendChild(resultHead("📊", "浪费统计", "统计区间：" + (data.since || "–") + " 起"));
    wrap.appendChild(E("div", { class: "ap-stat-grid" }, [
      statBox("采购金额", "¥" + fmtMoney(data.purchase_amount), "周期内入库"),
      statBox("丢弃金额", "¥" + fmtMoney(data.amount), (data.count || 0) + " 次丢弃"),
      statBox("浪费率", fmtNum(data.waste_rate, 1) + "%", "丢弃 / 采购"),
      statBox("下厨次数", fmtNum(data.cook_count, 0), "净下厨")
    ]));
    var cats = Array.isArray(data.by_category) ? data.by_category : [];
    if (cats.length) {
      var max = 0;
      cats.forEach(function (pair) { max = Math.max(max, Number(pair[1]) || 0); });
      var list = E("div", { class: "ap-list", style: { marginTop: "10px" } });
      cats.slice(0, 5).forEach(function (pair) {
        var value = Number(pair[1]) || 0;
        list.appendChild(E("div", null, [
          E("div", { class: "ap-list-row", style: { borderBottom: "none", paddingBottom: "0" } }, [
            E("span", { class: "name", text: pair[0] || "其他" }),
            E("span", { class: "qty", text: "¥" + fmtMoney(value) })
          ]),
          E("div", { class: "ap-bar" }, [E("i", { style: { width: (max > 0 ? Math.max(6, value / max * 100) : 0) + "%" } })])
        ]));
      });
      wrap.appendChild(list);
    }
    if (data.summary_text) wrap.appendChild(E("div", { class: "ap-result-sub", text: data.summary_text, style: { marginTop: "8px" } }));
    wrap.appendChild(E("a", { class: "ap-link", href: "#/stats", text: "打开数据统计 →" }));
    return wrap;
  }

  function renderDigest(data) {
    if (!data || typeof data !== "object") return null;
    var wrap = document.createDocumentFragment();
    wrap.appendChild(resultHead("📝", "月度小结", "本月冰箱消费与浪费"));
    wrap.appendChild(E("div", { class: "ap-stat-grid" }, [
      statBox("采购金额", "¥" + fmtMoney(data.purchase_amount), "本月入库"),
      statBox("浪费金额", "¥" + fmtMoney(data.waste_amount), (data.waste_count || 0) + " 次丢弃"),
      statBox("浪费率", fmtNum(data.waste_rate, 1) + "%", "丢弃 / 采购"),
      statBox("下厨次数", fmtNum(data.cook_count, 0), "本月下厨")
    ]));
    if (data.text) wrap.appendChild(E("div", { class: "ap-result-sub", text: data.text, style: { marginTop: "8px" } }));
    return wrap;
  }

  function statBox(label, value, sub) {
    return E("div", { class: "ap-stat" }, [
      E("b", { text: value }),
      E("span", { text: label }),
      sub ? E("span", { text: " · " + sub, style: { display: "block", opacity: ".8" } }) : null
    ]);
  }

  function renderPreference(data) {
    var avoid = Array.isArray(data.avoid_foods) ? data.avoid_foods : [];
    var wrap = document.createDocumentFragment();
    wrap.appendChild(resultHead("🚫", "忌口设置", "已记住 " + avoid.length + " 项"));
    if (!avoid.length) {
      wrap.appendChild(E("div", { class: "ap-empty", text: "目前没有忌口，试试说「我不吃香菜」。" }));
    } else {
      var chips = E("div", { class: "ap-pref" });
      avoid.forEach(function (food) { chips.appendChild(E("span", { class: "ap-chip", text: food })); });
      wrap.appendChild(chips);
    }
    return wrap;
  }

  function renderAddResult(data) {
    var wrap = document.createDocumentFragment();
    var ok = data && data.ok !== false;
    wrap.appendChild(resultHead(ok ? "📥" : "⚠️", ok ? "批量入库完成" : "入库失败", ok ? "新增 " + (data.added || 0) + " 项" : (data.error || "")));
    var items = data && Array.isArray(data.items) ? data.items : [];
    if (items.length) {
      var list = E("div", { class: "ap-list" });
      items.forEach(function (item) {
        list.appendChild(E("div", { class: "ap-list-row" }, [
          E("span", { class: "name", text: item.name || "未知" }),
          E("span", { class: "qty", text: fmtNum(item.qty) + (item.unit || "") + " · " + (item.expire_at || "") })
        ]));
      });
      wrap.appendChild(list);
    }
    if (data && Array.isArray(data.duplicates) && data.duplicates.length) {
      wrap.appendChild(E("div", { class: "ap-result-sub", text: "提示：" + data.duplicates.join("；"), style: { marginTop: "8px" } }));
    }
    return wrap;
  }

  function renderItemActionResult(data) {
    if (!data || typeof data !== "object") return null;
    var ok = data.ok !== false;
    var isDiscard = data.reason !== undefined;
    var wrap = document.createDocumentFragment();
    wrap.appendChild(resultHead(ok ? (isDiscard ? "🗑️" : "🍽️") : "⚠️", ok ? (isDiscard ? "丢弃完成" : "消耗完成") : "操作失败",
      ok ? (data.name || "") + " · 剩余 " + fmtNum(data.remaining) : (data.error || "")));
    if (ok) {
      wrap.appendChild(E("div", { class: "ap-result-sub", text: (isDiscard ? "已记录丢弃 " : "已消耗 ") + fmtNum(data.qty) + (data.reason ? " · 原因：" + data.reason : "") }));
    }
    return wrap;
  }

  function renderConfirmation(state, msg) {
    var action = msg.pending_action || {};
    var card = E("div", { class: "ap-confirm" });
    card.appendChild(E("div", { class: "ap-confirm-title", text: "⚠️ " + (action.title || "确认执行") }));
    card.appendChild(E("div", { class: "ap-confirm-summary", text: action.summary || "" }));
    if (action.args) {
      card.appendChild(E("details", null, [
        E("summary", { text: "查看将要执行的参数" }),
        E("pre", { text: JSON.stringify(action.args, null, 2) })
      ]));
    }
    var actions = E("div", { class: "ap-confirm-actions" });
    var confirmBtn = E("button", {
      class: "btn btn-primary btn-sm",
      type: "button",
      text: "确认执行",
      onclick: function () { confirmPending(state, msg, true); }
    });
    var cancelBtn = E("button", {
      class: "btn btn-sm",
      type: "button",
      text: "取消",
      onclick: function () { confirmPending(state, msg, false); }
    });
    actions.appendChild(confirmBtn);
    actions.appendChild(cancelBtn);
    card.appendChild(actions);
    return card;
  }

  function sendText(state, rawText) {
    var text = String(rawText || "").trim();
    if (!text || state.busy || state.disposed) return;
    state.textarea.value = "";
    saveDraft(state, "");
    autoGrow(state.textarea);

    state.messages.push({ id: uid(), role: "user", reply: text, time: Date.now() });
    persist(state);
    state.busy = true;
    updateComposer(state);
    renderMessages(state);

    api("/agent/chat", { method: "POST", body: JSON.stringify({ text: text }) })
      .then(function (res) {
        if (state.disposed) return;
        var msg = normalizeAssistant(res);
        state.messages.push(msg);
        persist(state);
        if (shouldRefresh(msg.tool)) loadStats(state);
      })
      .catch(function (err) {
        if (state.disposed) return;
        state.messages.push({
          id: uid(),
          role: "assistant",
          error: true,
          reply: "请求失败：" + (err && err.message ? err.message : "未知错误") + "\n请确认后端已启动（http://127.0.0.1:8765）。",
          retryText: text,
          tool: "none",
          tool_calls: [],
          time: Date.now()
        });
        persist(state);
      })
      .finally(function () {
        if (state.disposed) return;
        state.busy = false;
        updateComposer(state);
        renderMessages(state);
        if (state.textarea) state.textarea.focus();
      });
  }

  function normalizeAssistant(res) {
    res = res || {};
    return {
      id: uid(),
      role: "assistant",
      reply: res.reply || "操作完成。",
      tool: res.tool || "none",
      tool_calls: Array.isArray(res.tool_calls) ? res.tool_calls : [],
      requires_confirmation: !!res.requires_confirmation,
      pending_action: res.pending_action || null,
      data: res.data || null,
      handled: false,
      time: Date.now()
    };
  }

  function shouldRefresh(tool) {
    return tool === "add_items" || tool === "consume_item" || tool === "discard_item" ||
      tool === "plan_menu" || tool === "generate_shopping_list" || tool === "remember_preference";
  }

  function confirmPending(state, msg, yes) {
    if (state.busy || state.disposed) return;
    msg.handled = true;
    persist(state);

    if (!yes) {
      state.messages.push({
        id: uid(),
        role: "assistant",
        reply: "已取消本次写操作，库存不会发生变更。",
        tool: "none",
        tool_calls: [],
        time: Date.now()
      });
      persist(state);
      renderMessages(state);
      return;
    }

    state.busy = true;
    updateComposer(state);
    renderMessages(state);

    api("/agent/chat", {
      method: "POST",
      body: JSON.stringify({ confirm: true, pending_action: msg.pending_action })
    }).then(function (res) {
      if (state.disposed) return;
      var data = res && res.data ? res.data : null;
      var reply = res && res.reply ? res.reply : "已执行。";
      if (data && data.ok === false) {
        reply = "执行失败：" + (data.error || "未知原因");
      } else if (data && typeof data.added === "number") {
        reply = "已入库 " + data.added + " 项食材。";
      } else if (data && data.name && data.remaining !== undefined) {
        reply = "已处理「" + data.name + "」，剩余 " + fmtNum(data.remaining) + (data.reason ? "，原因：" + data.reason : "") + "。";
      }
      var assistant = normalizeAssistant(res);
      assistant.reply = reply;
      state.messages.push(assistant);
      persist(state);
      if (shouldRefresh(assistant.tool)) loadStats(state);
    }).catch(function (err) {
      if (state.disposed) return;
      state.messages.push({
        id: uid(),
        role: "assistant",
        error: true,
        reply: "执行失败：" + (err && err.message ? err.message : "未知错误"),
        tool: "none",
        tool_calls: [],
        time: Date.now()
      });
      persist(state);
    }).finally(function () {
      if (state.disposed) return;
      state.busy = false;
      updateComposer(state);
      renderMessages(state);
    });
  }

  function clearChat(state) {
    if (state.busy) return;
    if (!window.confirm("确定清空当前对话记录吗？")) return;
    state.messages = [greeting()];
    persist(state);
    renderMessages(state);
    state.textarea.value = "";
    saveDraft(state, "");
    autoGrow(state.textarea);
    state.textarea.focus();
  }

  function copyText(text) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast("已复制");
      }).catch(function () { toast("复制失败"); });
    } else {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); toast("已复制"); } catch (_) { toast("复制失败"); }
      document.body.removeChild(ta);
    }
  }

  function toast(message) {
    var box = E("div", {
      text: message,
      style: {
        position: "fixed",
        right: "22px",
        bottom: "22px",
        zIndex: "9999",
        background: "#22251f",
        color: "#fff",
        padding: "9px 14px",
        borderRadius: "9px",
        fontSize: "12px",
        boxShadow: "0 6px 20px rgba(0,0,0,.2)",
        opacity: "0",
        transition: "opacity .18s ease"
      }
    });
    document.body.appendChild(box);
    requestAnimationFrame(function () { box.style.opacity = "1"; });
    setTimeout(function () {
      box.style.opacity = "0";
      setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 220);
    }, 1600);
  }

  function setStat(ref, value) {
    if (!ref) return;
    var b = ref.querySelector("b");
    if (b) b.textContent = value;
  }

  function loadStats(state) {
    if (!state.refs || state.disposed) return;
    var tasks = [
      api("/config").catch(function () { return null; }),
      api("/stats/overview").catch(function () { return null; }),
      api("/items?level=red&sort=days").catch(function () { return []; }),
      api("/menu").catch(function () { return []; }),
      api("/shopping").catch(function () { return []; })
    ];
    Promise.all(tasks).then(function (results) {
      if (state.disposed) return;
      var cfg = results[0];
      var stats = results[1];
      var redItems = Array.isArray(results[2]) ? results[2] : [];
      var menu = Array.isArray(results[3]) ? results[3] : [];
      var shopping = Array.isArray(results[4]) ? results[4] : [];

      if (cfg) {
        var demo = cfg.mode === "demo" || !cfg.has_api_key;
        state.refs.mode.textContent = demo ? "演示模式" : "真实模型";
        state.refs.mode.style.color = demo ? "var(--yellow)" : "var(--green)";
      } else {
        state.refs.mode.textContent = "后端未连接";
        state.refs.mode.style.color = "var(--red)";
      }

      if (stats) {
        setStat(state.refs.stock, fmtNum(stats.stock_count || 0, 0));
        setStat(state.refs.expiring, fmtNum(stats.expiring || 0, 0));
      } else {
        setStat(state.refs.stock, "–");
        setStat(state.refs.expiring, "–");
      }
      var pendingMenu = menu.filter(function (m) { return m.status !== "cooked"; }).length;
      setStat(state.refs.menu, fmtNum(pendingMenu, 0));
      var pendingShopping = shopping.filter(function (s) { return !s.checked; }).length;
      setStat(state.refs.shopping, fmtNum(pendingShopping, 0));

      var expiringList = state.refs.expiringList;
      if (expiringList) {
        expiringList.textContent = "";
        var sorted = redItems.slice().sort(function (a, b) { return Number(a.days_left) - Number(b.days_left); });
        if (!sorted.length) {
          expiringList.appendChild(E("div", { class: "ap-empty", text: "暂无临期食材 👍" }));
        } else {
          expiringList.appendChild(E("div", { class: "ap-result-sub", text: "临期 TOP" + Math.min(3, sorted.length), style: { marginTop: "8px" } }));
          sorted.slice(0, 3).forEach(function (item) {
            var days = Number(item.days_left);
            expiringList.appendChild(E("div", { class: "ap-expiring-row" }, [
              E("b", { text: (item.name || "未知") + " · " + fmtNum(item.qty) + (item.unit || "") }),
              E("span", { text: days < 0 ? "已过期" : "剩 " + days + " 天" })
            ]));
          });
        }
      }
    });
  }

  function mountAgent(vm) {
    injectStyle();
    var state = initialState();
    state.vm = vm;
    state.disposed = false;

    var anchor = vm && vm.$el;
    var parent = anchor && anchor.parentNode;
    var root = document.createElement("div");
    root.className = "agent-pro-root";
    state.root = root;

    if (parent) parent.insertBefore(root, anchor.nextSibling);
    else {
      var page = document.querySelector(".page-content");
      if (page) page.appendChild(root);
    }

    buildUI(state);
    loadHistory(state);
    renderMessages(state);
    updateComposer(state);
    loadStats(state);
    state.textarea.focus();
    vm.__agentState = state;
  }

  function unmountAgent(vm) {
    var state = vm && vm.__agentState;
    if (!state) return;
    state.disposed = true;
    if (state.root && state.root.parentNode) state.root.parentNode.removeChild(state.root);
    vm.__agentState = null;
  }

  window.__AgentEnhanced = {
    name: "AgentProView",
    render: function () { return null; },
    mounted: function () {
      try { mountAgent(this); }
      catch (err) { if (window.console) console.error("[agent-pro] mount failed", err); }
    },
    unmounted: function () {
      unmountAgent(this);
    }
  };
})();
