# 冰箱管家 · AI 家庭食材管理

一个单机版家庭食材管理 Web 应用：拍照识别食材 → 建立库存 → 根据库存推荐菜谱 → 烹饪后扣减库存 → 统计浪费。

> 课程项目 · Vue 3 + Element Plus + NestJS + Prisma + SQLite

---

## 一、功能概览

| 模块 | 功能 |
|---|---|
| 我的冰箱 | 食材入库、批次管理、冷藏/冷冻/常温分区、搜索筛选、红黄绿到期分级、临期置顶、修改/删除/消耗/丢弃 |
| 拍照入库 | 上传图片、AI 多模态识别、低置信度标黄、勾选后批量入库；未配置 API Key 时使用内置演示数据 |
| 菜单编排 | 按库存、到期日、忌口生成菜单，说明选择理由，支持更换与生成采购清单；**内置 DeepSeek 风格 AI 对话面板**，一句话出菜单、查临期、记口味、改库存 |
| 菜谱详情 | 食材用量、烹饪步骤、按人份扣减库存、撤销扣减 |
| 采购清单 | 手动添加、菜谱缺料、菜单缺料 + 低库存常备品汇总、按超市分区排序、勾选已买、一键入库 |
| 数据统计 | 采购、下厨次数、浪费率、库存估值、分类占比、7 天消耗、常做菜品、本月浪费结算 |
| 管理后台 | 数据总览、食材库、菜谱库、识别记录、操作日志 |

---

## 二、技术栈

- **前端**：Vue 3、Vite、Vue Router、Pinia、Element Plus、ECharts、Axios
- **后端**：NestJS、Prisma
- **数据库**：SQLite（项目内 `backend/prisma/dev.db`，无需单独安装数据库）
- **原型交付**：`modao-html/冰箱管家-可点击原型.html`，可导入墨刀演示

---

## 三、快速启动

### 环境要求

- Node.js **20.19+**（推荐 22 / 24）
- npm 10+

### 一键启动

1. 双击项目根目录的 **`启动项目.bat`**。
2. 脚本会自动安装依赖、创建 `backend/.env`、建表、写入演示数据并启动前后端。
3. 浏览器访问 <http://localhost:5173>。

### 手动启动

```bash
# 1. 安装依赖
npm run install:all

# 2. 准备环境变量
copy backend\.env.example backend\.env     # Windows
# cp backend/.env.example backend/.env     # macOS / Linux

# 3. 建表 + 演示数据
npm run db:push
npm run db:seed

# 4. 同时启动前后端
npm run dev
```

- 前端：<http://localhost:5173>
- 后端：<http://localhost:3000/api>

停止项目：在运行 `npm run dev` 的终端按两次 `Ctrl + C`。

---

## 四、管理后台

入口：前台右下角「⚙ 管理后台」，或直接访问 <http://localhost:5173/admin>。

| 页面 | 路径 | 说明 |
|---|---|---|
| 数据总览 | `/admin` | 库存健康度、临期预警、消耗趋势、分类占比、最近识别与操作日志 |
| 食材库 | `/admin/ingredients` | 食材分类、图标、保质期、采购分区、常备品、低库存阈值 |
| 菜谱库 | `/admin/recipes` | 菜谱基础信息、所需食材、烹饪步骤与预览 |
| 识别记录 | `/admin/scans` | 拍照上传记录、识别状态与 AI 能力说明 |
| 操作日志 | `/admin/logs` | 关键操作留痕，筛选、清空、导出 CSV |

说明：

- 当前为单机版，后台无需登录，直接访问 `/admin` 即可。
- 操作日志保存在浏览器 `localStorage`；食材库与菜谱库的增删改会写入 SQLite。

---

## 五、目录结构

```text
team-repo/
├─ backend/
│  ├─ prisma/
│  │  ├─ schema.prisma
│  │  ├─ seed.ts
│  │  └─ dev.db
│  ├─ src/
│  │  ├─ common/
│  │  │  ├─ auth.ts
│  │  │  └─ units.ts
│  │  ├─ features/
│  │  │  ├─ agent.feature.ts
│  │  │  ├─ ai.service.ts
│  │  │  ├─ ingredient.feature.ts
│  │  │  ├─ inventory.feature.ts
│  │  │  ├─ menu.feature.ts
│  │  │  ├─ preferences.feature.ts
│  │  │  ├─ recipe.feature.ts
│  │  │  ├─ scan.feature.ts
│  │  │  ├─ shopping.feature.ts
│  │  │  └─ stats.feature.ts
│  │  ├─ prisma/
│  │  │  ├─ prisma.module.ts
│  │  │  └─ prisma.service.ts
│  │  ├─ app.module.ts
│  │  └─ main.ts
│  ├─ uploads/
│  │  ├─ .gitkeep
│  │  └─ *.jpg
│  ├─ .env
│  ├─ .env.example
│  ├─ nest-cli.json
│  ├─ package.json
│  ├─ package-lock.json
│  ├─ tsconfig.json
│  └─ tsconfig.tsbuildinfo
│
├─ frontend/
│  ├─ public/
│  │  └─ logo.png
│  ├─ src/
│  │  ├─ admin/
│  │  │  ├─ admin.css
│  │  │  └─ store.ts
│  │  ├─ api/
│  │  │  └─ index.ts
│  │  ├─ components/
│  │  │  ├─ AgentChat.vue
│  │  │  ├─ AgentPanel.vue
│  │  │  ├─ naiwa1.jpg
│  │  │  └─ naiwa2.png
│  │  ├─ composables/
│  │  │  └─ agentBridge.ts
│  │  ├─ layouts/
│  │  │  ├─ AdminLayout.vue
│  │  │  └─ MainLayout.vue
│  │  ├─ router/
│  │  │  └─ index.ts
│  │  ├─ stores/
│  │  ├─ utils/
│  │  │  └─ date.ts
│  │  ├─ views/
│  │  │  ├─ admin/
│  │  │  │  ├─ AdminDashboard.vue
│  │  │  │  ├─ AdminIngredients.vue
│  │  │  │  ├─ AdminLogs.vue
│  │  │  │  ├─ AdminRecipes.vue
│  │  │  │  └─ AdminScans.vue
│  │  │  ├─ Home.vue
│  │  │  ├─ Inventory.vue
│  │  │  ├─ RecipeDetail.vue
│  │  │  ├─ Recipes.vue
│  │  │  ├─ Scan.vue
│  │  │  ├─ Shopping.vue
│  │  │  └─ Stats.vue
│  │  ├─ App.vue
│  │  ├─ env.d.ts
│  │  ├─ main.ts
│  │  └─ styles.css
│  ├─ index.html
│  ├─ package.json
│  ├─ package-lock.json
│  ├─ tsconfig.json
│  ├─ tsconfig.tsbuildinfo
│  └─ vite.config.ts
│
├─ .gitignore
├─ README.md
├─ logo.png
├─ package.json
├─ package-lock.json
├─ 使用说明.txt
└─ 启动项目.bat
```


---

## 六、数据库说明

默认使用项目内的 SQLite 文件：

```env
DATABASE_URL="file:./dev.db"
```

数据库位置：`backend/prisma/dev.db`。

重置数据：停止项目，删除 `backend/prisma/dev.db`，然后执行：

```bash
npm run db:push
npm run db:seed
```

> `dev.db` 和 `backend/uploads/` 属于本地运行数据，不包含在源码包中。

---

## 七、AI 拍照识别（可选）

默认**不需要 API Key**，上传图片后使用内置演示识别结果。

要接入真实多模态模型，在 `backend/.env` 中配置：

```env
AI_API_KEY=sk-你的Key
AI_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
AI_VISION_MODEL=DeepSeek V4.1 Flash 1017
```

修改后重启后端即可。识别失败会自动回退到演示数据。

> 仓库中的 `.env` 已清空真实 Key；请勿把个人 Key 提交到公开仓库。

---


## 八、核心业务规则

1. **批次库存**：同一种食材买两次会生成两条记录，各自有到期日。
2. **临期判断**：剩余 ≤ 3 天为临期，< 0 天为已过期。
3. **先到期先扣**：烹饪扣减按到期日从早到晚，跨批次自动拆分。
4. **调料不计入匹配**：油盐酱醋属于家庭常备，不影响“食材是否齐全”，也不参与扣减。
5. **浪费只算主动丢弃**：正常消耗不算浪费，必须选择丢弃原因才计入浪费率。
6. **撤销烹饪**：恢复库存并删除本次消耗流水，统计不会重复计算。

---

## 九、AI 智能体对话（菜单编排页）

菜单编排页顶部内置 DeepSeek 风格的对话面板，Agent 不是独立聊天窗口，而是直接操作应用内数据：

| 你可以说 | Agent 会做什么 | 调用工具 |
|---|---|---|
| 未来三天，每天做饭不超过 25 分钟 | 生成 3 天菜单，并校验三个硬条件：3 天内到期食材全部排入、每道菜库存满足率 ≥ 90%、每天总时长不超上限 | `plan_menu` |
| 随便吃点清淡的 | 理解模糊口味，结合库存和忌口直接排菜单，并给出一句话推荐理由 | `plan_menu` |
| 还有什么快坏了？ | 查临期食材并按到期日排序 | `query_expiring` |
| 上周扔了多少东西？ | 汇总浪费次数、数量、金额和主要品类 | `waste_report` |
| 记住：我不吃香菜 | 写入忌口偏好，后续菜单自动避开 | `remember_preference` |
| 买了 2 个鸡蛋和 1 盒牛奶，保质期 5 天 | 直接批量入库 | `add_items` |
| 再买点鸡蛋 | 把口语转成采购清单项 | `generate_shopping_list` |
| 按菜单生成采购清单 | 汇总菜单缺料和低库存常备品 | `generate_shopping_list` |

实现说明：

- 后端接口 `POST /api/agent/chat`，支持多轮历史和工具调用；未配置 `AI_API_KEY` 时使用确定性规则兜底，演示环境无需 Key 也能真正改数据。
- 菜单生成会返回 `constraints`（三个硬条件逐条校验）和 `unmetExpiring`，对话卡片和下方菜单都会标出未满足项。
- 需要真实大模型时，在 `backend/.env` 配置 `AI_API_KEY`、`AI_BASE_URL`、`AI_TEXT_MODEL` 即可；修改后需重启后端。

---

## 十、打包说明

源码包已排除以下内容：

- `node_modules/`、`dist/`、`*.tsbuildinfo`
- `backend/.env`（只保留 `.env.example`）
- `backend/prisma/dev.db`
- `backend/uploads/` 中的个人图片
- `.vscode/`、临时文件、旧版重复目录

接收方解压后按「快速启动」操作即可。
