import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthGuard, CurrentUser, requireFamily } from '../common/auth';
import { expiryInfo, startOfDay } from './inventory.feature';
import { AiService } from './ai.service';
import { PreferencesModule, PreferencesService } from './preferences.feature';
import { MenuModule, MenuService } from './menu.feature';
import { ShoppingModule, ShoppingService } from './shopping.feature';
import { StatsModule, StatsService } from './stats.feature';
import { InventoryModule, InventoryService } from './inventory.feature';

type ChatTurn = { role: 'user' | 'assistant'; content: string };

const TOOL_DEFS = [
  {
    type: 'function',
    function: {
      name: 'query_inventory',
      description: '查询当前冰箱里有什么食材、数量、存放位置和保质期。',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'query_expiring',
      description: '查询快过期/临期食材，默认查 3 天内到期的。用户问「还有什么快坏了」「先吃什么」时调用。',
      parameters: {
        type: 'object',
        properties: { days: { type: 'number', description: '临期天数，默认 3' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'plan_menu',
      description:
        '按库存、保质期和用户要求生成菜单。会硬性保证：3 天内到期食材全部排入、每道菜库存满足率≥90%、每天总烹饪时长不超上限。' +
        '用户说「未来三天，每天做饭不超过 25 分钟」「随便吃点清淡的」时调用。',
      parameters: {
        type: 'object',
        properties: {
          days: { type: 'number', description: '排几天，默认 3，最多 7' },
          maxMinutesPerDay: { type: 'number', description: '每天午餐+晚餐总烹饪时长上限（分钟）' },
          taste: { type: 'string', description: '口味或模糊要求，例如：清淡、微辣、素食、随便吃点' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'query_shopping_list',
      description: '查询当前采购清单。',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'generate_shopping_list',
      description:
        '生成或补充采购清单。用户说「再买点鸡蛋」时把 items 传进来；用户说「按菜单生成采购清单」时不传 items，会按菜单缺料生成。',
      parameters: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            description: '用户明确要买的物品，为空则按菜单缺料生成',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                quantity: { type: 'number' },
                unit: { type: 'string' },
              },
              required: ['name'],
            },
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'waste_report',
      description: '查询浪费情况。用户问「上周扔了多少」「本月浪费多少钱」时调用。',
      parameters: {
        type: 'object',
        properties: {
          period: { type: 'string', enum: ['week', 'month'], description: 'week=近7天，month=本月，默认 month' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'add_items',
      description:
        '把食材加入冰箱库存。用户说「买了 2 个鸡蛋」「这些都按 5 天保质期入库」时调用。',
      parameters: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                quantity: { type: 'number' },
                unit: { type: 'string' },
                location: { type: 'string', description: '冷藏/冷冻/常温' },
                expireDays: { type: 'number', description: '还有几天过期' },
                price: { type: 'number' },
              },
              required: ['name', 'quantity'],
            },
          },
          shelfLifeDays: { type: 'number', description: '统一保质期天数，items 没写 expireDays 时使用' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'remember_preference',
      description: '记住用户的忌口和口味偏好。用户说「我不吃香菜」「记住我口味清淡」时调用。',
      parameters: {
        type: 'object',
        properties: {
          dislikes: { type: 'array', items: { type: 'string' }, description: '不吃的食材' },
          tastes: { type: 'array', items: { type: 'string' }, description: '口味，例如清淡、微辣' },
          text: { type: 'string', description: '用户原话，便于从自然语言中提取' },
        },
      },
    },
  },
];

const TOOL_LABELS: Record<string, string> = {
  query_inventory: '查询库存',
  query_expiring: '查询临期',
  plan_menu: '编排菜单',
  query_shopping_list: '查看采购清单',
  generate_shopping_list: '生成采购清单',
  waste_report: '浪费报告',
  add_items: '食材入库',
  remember_preference: '记住偏好',
};

const TOOL_INTENTS: Record<string, RegExp> = {
  query_inventory: /库存|有什么|还有多少|剩多少|冰箱里/,
  query_expiring: /快坏|临期|先吃|到期|过期/,
  plan_menu: /菜单|吃什么|做菜|做饭|菜谱|排.*(餐|菜|天)|三天|未来.*天|随便吃|清淡|微辣|素食/,
  query_shopping_list: /采购清单|购物清单|清单里/,
  generate_shopping_list: /再买|买点|买一些|采购|要买|加.*清单/,
  waste_report: /浪费|扔掉|扔了|丢掉|丢了|坏了多少/,
  add_items: /入库|放进冰箱|加到冰箱|买了|补货|囤了/,
  remember_preference: /我不吃|不吃|忌口|过敏|记住.*(口味|喜欢|不吃)|以后.*(不吃|少放)/,
};

const CN_NUM: Record<string, number> = {
  一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function parseNumber(value: any, fallback: number) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function parseChineseNumber(value: string) {
  if (/^\d+(\.\d+)?$/.test(value)) return Number(value);
  if (value === '十') return 10;
  if (value.length === 1) return CN_NUM[value] || 0;
  if (value.startsWith('十')) return 10 + (CN_NUM[value[1]] || 0);
  if (value.endsWith('十')) return (CN_NUM[value[0]] || 0) * 10;
  if (value.includes('十')) {
    const [a, b] = value.split('十');
    return (CN_NUM[a] || 1) * 10 + (CN_NUM[b] || 0);
  }
  return 0;
}

function parseDays(text: string) {
  const match = String(text || '').match(/(?:未来|接下来|后面|连续)?\s*([一二三四五六七八九十两\d]+)\s*天/);
  if (!match) return 3;
  const n = parseChineseNumber(match[1]);
  return n ? clamp(n, 1, 7) : 3;
}

function parseMaxMinutes(text: string) {
  const source = String(text || '');
  const strict = source.match(/(?:不超过|少于|低于|最多|控制在|每天(?:做饭|烹饪|做菜)?(?:不超过)?)\s*(\d+)\s*分钟/);
  if (strict) return clamp(Number(strict[1]), 5, 240);
  if (/做饭|烹饪|做菜|下厨|时间/.test(source)) {
    const loose = source.match(/(\d+)\s*分钟/);
    if (loose) return clamp(Number(loose[1]), 5, 240);
  }
  return null;
}

function parseTaste(text: string) {
  const source = String(text || '');
  for (const taste of ['清淡', '微辣', '不辣', '重口', '少油', '少盐', '素食', '偏甜']) {
    if (source.includes(taste)) return taste;
  }
  return '';
}

function cleanItemName(value: string) {
  return String(value || '')
    .replace(/^(一些|一点|点儿|点|些|的)+/, '')
    .replace(/(吧|呀|啊|呢|哦|一下)$/, '')
    .trim();
}

function parseItemsFromText(text: string) {
  const raw = String(text || '')
    .replace(/再买点|再买一些|再买|买点|买一些|要买|采购|帮我加|加到清单里?|加入清单|入库|放进冰箱|加到冰箱|补充|补点|囤了|买了/g, ' ')
    .replace(/保质期.*$/g, '')
    .trim();
  const segments = raw
    .split(/[、，,；;和跟与]|\s+and\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const units = '个|颗|盒|袋|瓶|块|根|斤|公斤|克|g|kg|毫升|ml|份|把|只|条|包';
  const items: any[] = [];
  for (const segment of segments) {
    let quantity = 1;
    let unit = '';
    let name = segment;
    const front = segment.match(new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*(${units})?\\s*(.+)$`, 'i'));
    const back = segment.match(new RegExp(`^(.+?)\\s*(\\d+(?:\\.\\d+)?)\\s*(${units})?$`, 'i'));
    if (front) {
      quantity = Number(front[1]);
      unit = front[2] || '';
      name = front[3];
    } else if (back) {
      name = back[1];
      quantity = Number(back[2]);
      unit = back[3] || '';
    }
    name = cleanItemName(name);
    if (!name || name.length > 12) continue;
    items.push({ name, quantity: quantity > 0 ? quantity : 1, unit: unit || '份' });
  }
  return items;
}

function detectIntent(text: string): string | null {
  const source = String(text || '');
  if (!source.trim()) return null;
  // 「清淡」既可能出现在偏好里，也可能只是这一顿的要求；有「记住/我不吃/忌口」才当偏好。
  if (TOOL_INTENTS.remember_preference.test(source) && !/随便吃|今天吃|这顿/.test(source)) {
    return 'remember_preference';
  }
  if (TOOL_INTENTS.waste_report.test(source) && /多少|金额|上周|本月|最近|丢了|扔了/.test(source)) {
    return 'waste_report';
  }
  if (TOOL_INTENTS.query_expiring.test(source)) return 'query_expiring';
  if (TOOL_INTENTS.generate_shopping_list.test(source) && !TOOL_INTENTS.add_items.test(source)) {
    return 'generate_shopping_list';
  }
  if (TOOL_INTENTS.add_items.test(source)) return 'add_items';
  if (TOOL_INTENTS.plan_menu.test(source)) return 'plan_menu';
  if (TOOL_INTENTS.query_shopping_list.test(source)) return 'query_shopping_list';
  if (TOOL_INTENTS.query_inventory.test(source)) return 'query_inventory';
  return null;
}

function systemPrompt() {
  const today = new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
  return (
    `你是「冰箱管家」的家庭饮食智能体，嵌在冰箱食材管理应用里。今天是 ${today}。\n` +
    '规则：\n' +
    '1. 库存、菜单、金额、浪费数据必须通过工具读取，绝不编造。\n' +
    '2. 用户要菜单时调用 plan_menu；把「未来三天」「每天不超过 25 分钟」「清淡」解析到 days、maxMinutesPerDay、taste。\n' +
    '3. 用户说「随便吃点」「清淡的」这类模糊要求时，直接结合偏好和库存做决定，不要反问。\n' +
    '4. 用户表达忌口或口味偏好时调用 remember_preference；用户说买了什么、要入库时调用 add_items。\n' +
    '5. 用户问临期、浪费、库存、采购清单时，调用对应查询或写入工具。\n' +
    '6. 需要多个动作时可以连续调用多个工具。最终回答用自然、简短的中文（120 字以内），说明你做了什么、关键结论即可，不要输出 JSON、工具名或大段表格。'
  );
}

@Injectable()
export class AgentService {
  constructor(
    private prisma: PrismaService,
    private ai: AiService,
    private preferences: PreferencesService,
    private menu: MenuService,
    private shopping: ShoppingService,
    private stats: StatsService,
    private inventory: InventoryService,
  ) {}

  tools() {
    return TOOL_DEFS;
  }

  getPreferences(familyId: number) {
    return this.preferences.get(familyId);
  }

  private planArgs(args: any, text: string) {
    const days = clamp(Number(args?.days) || parseDays(text), 1, 7);
    const maxMinutesPerDay =
      Number(args?.maxMinutesPerDay) > 0 ? Number(args.maxMinutesPerDay) : parseMaxMinutes(text);
    const taste = String(args?.taste || '').trim() || parseTaste(text);
    return { days, maxMinutesPerDay, taste };
  }

  async runTool(name: string, args: any, familyId: number, userText = ''): Promise<any> {
    if (name === 'query_inventory') {
      const rows = await this.prisma.inventory.findMany({
        where: { familyId, quantity: { gt: 0 } },
        include: { ingredient: true },
        orderBy: { expireDate: 'asc' },
      });
      return rows.map((row) => {
        const info = expiryInfo(row.expireDate);
        return {
          name: row.ingredient.name,
          quantity: Number(row.quantity.toFixed(2)),
          unit: row.unit,
          location: row.location,
          daysLeft: info.daysLeft,
          level: info.level,
          category: row.ingredient.category,
        };
      });
    }

    if (name === 'query_expiring') {
      const days = clamp(Number(args?.days) || 3, 0, 30);
      const limit = startOfDay(new Date());
      limit.setDate(limit.getDate() + days);
      limit.setHours(23, 59, 59, 999);
      const rows = await this.prisma.inventory.findMany({
        where: { familyId, quantity: { gt: 0 }, expireDate: { lte: limit } },
        include: { ingredient: true },
        orderBy: { expireDate: 'asc' },
      });
      return rows.map((row) => {
        const info = expiryInfo(row.expireDate);
        return {
          name: row.ingredient.name,
          quantity: Number(row.quantity.toFixed(2)),
          unit: row.unit,
          daysLeft: info.daysLeft,
          level: info.level,
        };
      });
    }

    if (name === 'plan_menu') {
      return this.menu.plan(familyId, this.planArgs(args, userText));
    }

    if (name === 'query_shopping_list') {
      return this.shopping.list(familyId);
    }

    if (name === 'generate_shopping_list') {
      const items = Array.isArray(args?.items) ? args.items : [];
      if (items.length) {
        const added = [];
        for (const item of items) {
          const name = String(item?.name || '').trim();
          if (!name) continue;
          added.push(
            await this.shopping.add(familyId, 1, {
              name,
              quantity: parseNumber(item?.quantity, 1),
              unit: item?.unit || '份',
              source: 'agent',
            }),
          );
        }
        return { mode: 'explicit', addedCount: added.length, items: await this.shopping.list(familyId) };
      }
      const result = await this.shopping.generateFromMenu(familyId, 1);
      return { mode: 'menu', ...result };
    }

    if (name === 'waste_report') {
      const period = args?.period === 'week' ? 'week' : 'month';
      if (period === 'month') {
        const month = await this.stats.wasteMonth(familyId);
        return { period, ...month };
      }
      const since = startOfDay(new Date());
      since.setDate(since.getDate() - 6);
      const logs = await this.prisma.wasteLog.findMany({
        where: { familyId, createdAt: { gte: since } },
        include: { ingredient: true },
        orderBy: { createdAt: 'desc' },
      });
      const amount = logs.reduce((sum, log) => sum + (log.amount || 0), 0);
      const quantity = logs.reduce((sum, log) => sum + log.quantity, 0);
      const byItem = new Map<string, { name: string; quantity: number; amount: number; unit: string }>();
      for (const log of logs) {
        const key = log.ingredient.name;
        const current = byItem.get(key) || { name: key, quantity: 0, amount: 0, unit: log.unit };
        current.quantity += log.quantity;
        current.amount += log.amount || 0;
        byItem.set(key, current);
      }
      return {
        period,
        label: '近 7 天',
        totalAmount: Number(amount.toFixed(2)),
        totalQty: Number(quantity.toFixed(2)),
        count: logs.length,
        items: Array.from(byItem.values()).sort((a, b) => b.amount - a.amount).slice(0, 8),
      };
    }

    if (name === 'add_items') {
      const rawItems = Array.isArray(args?.items) ? args.items : parseItemsFromText(userText);
      if (!rawItems.length) throw new BadRequestException('没有识别到要入库的食材，请说明名称和数量');
      const shelfLifeDays = parseNumber(args?.shelfLifeDays, 0);
      const added = [];
      for (const item of rawItems) {
        const itemName = String(item?.name || '').trim();
        if (!itemName) continue;
        const location = ['冷藏', '冷冻', '常温'].includes(item?.location) ? item.location : '冷藏';
        const expireDays = parseNumber(item?.expireDays, shelfLifeDays);
        const expireDate = expireDays
          ? (() => {
              const date = startOfDay(new Date());
              date.setDate(date.getDate() + expireDays);
              return date;
            })()
          : undefined;
        added.push(
          await this.inventory.add(familyId, 1, {
            name: itemName,
            quantity: parseNumber(item?.quantity, 1),
            unit: item?.unit || '份',
            location,
            expireDate,
            price: item?.price,
            source: 'agent',
          }),
        );
      }
      return { addedCount: added.length, items: added };
    }

    if (name === 'remember_preference') {
      const current = await this.preferences.get(familyId);
      const text = String(args?.text || userText || '').trim();
      if (text && !args?.dislikes?.length && !args?.tastes?.length) {
        return this.parsePreferences(familyId, text);
      }
      const dislikes = new Set([...current.dislikesList, ...(args?.dislikes || []).map(String)].filter(Boolean));
      const tastes = new Set([...current.tastesList, ...(args?.tastes || []).map(String)].filter(Boolean));
      return this.preferences.update(familyId, {
        dislikes: Array.from(dislikes),
        tastes: Array.from(tastes),
      });
    }

    throw new BadRequestException(`未知工具：${name}`);
  }

  async parsePreferences(familyId: number, text: string) {
    const current = await this.preferences.get(familyId);
    let parsed = this.fallbackPreference(text);
    let provider = 'rule';

    const content = await this.ai.chat(
      '你是家庭饮食偏好提取器。只返回 JSON，不要解释。格式：{"dislikes":["香菜"],"tastes":["微辣"]}。只提取用户明确表达的忌口和口味，不要猜测。',
      String(text || ''),
    );
    if (content) {
      try {
        const json = this.ai.parseJson(content);
        parsed = {
          dislikes: Array.isArray(json.dislikes) ? json.dislikes.map(String) : [],
          tastes: Array.isArray(json.tastes) ? json.tastes.map(String) : [],
        };
        provider = 'ai';
      } catch {
        // 保留规则解析结果
      }
    }

    const dislikes = new Set([...current.dislikesList, ...parsed.dislikes].filter(Boolean));
    const tastes = new Set([...current.tastesList, ...parsed.tastes].filter(Boolean));
    const saved = await this.preferences.update(familyId, {
      dislikes: Array.from(dislikes),
      tastes: Array.from(tastes),
    });
    return { ...saved, parsed, provider };
  }

  private fallbackPreference(text: string) {
    const dislikes = new Set<string>();
    const tastes = new Set<string>();
    const segments = String(text || '').split(/[，,。；;、\s]+/).filter(Boolean);
    for (const segment of segments) {
      const dislikeMatch = segment.match(/(?:不吃|不喜欢|忌口|过敏于?|对)(.+?)(?:过敏|$)/);
      if (dislikeMatch) {
        const value = dislikeMatch[1]
          .replace(/^(吃|了|的)+/, '')
          .replace(/(食物|东西|这类菜)$/, '')
          .trim();
        if (value && value.length <= 8) dislikes.add(value);
      }
      for (const taste of ['微辣', '不辣', '清淡', '重口', '少油', '少盐', '偏甜', '偏咸', '素食']) {
        if (segment.includes(taste)) tastes.add(taste);
      }
    }
    return { dislikes: Array.from(dislikes), tastes: Array.from(tastes) };
  }

  async writeSteps(familyId: number, recipeId: number) {
    const recipe = await this.prisma.recipe.findUnique({
      where: { id: recipeId },
      include: { items: { include: { ingredient: true } }, steps: { orderBy: { stepNo: 'asc' } } },
    });
    if (!recipe) throw new NotFoundException('食谱不存在');

    const ingredients = recipe.items
      .map((i) => `${i.ingredient.name} ${i.amount}${i.unit}`)
      .join('、');
    const content = await this.ai.chat(
      '你是家常菜厨师。请只返回 JSON 数组，例如 ["第一步","第二步"]，不要 Markdown，不要解释。步骤要具体、可执行，控制在 4–6 步。',
      `请为「${recipe.name}」写做法。所需食材：${ingredients}。`,
    );
    if (content) {
      try {
        const steps = this.ai.parseJson(content);
        if (Array.isArray(steps) && steps.length) {
          return {
            provider: 'ai',
            steps: steps.map((s: any, index: number) => ({ stepNo: index + 1, content: String(s) })),
          };
        }
      } catch {
        // 回退到数据库里的步骤
      }
    }
    return { provider: 'local', steps: recipe.steps };
  }

  private normalizeMessages(body: any): ChatTurn[] {
    const source = Array.isArray(body?.messages)
      ? body.messages
      : typeof body?.instruction === 'string' || typeof body?.message === 'string'
        ? [{ role: 'user', content: String(body.instruction ?? body.message) }]
        : [];
    return source
      .filter((m: any) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map((m: any) => ({ role: m.role, content: String(m.content).slice(0, 2000) }))
      .slice(-12);
  }

  /** 没有模型 / 模型失败时的确定性兜底，保证演示时也能真的操作数据。 */
  private async ruleAct(familyId: number, text: string) {
    const name = detectIntent(text) || 'query_inventory';
    let args: any = {};
    if (name === 'plan_menu') {
      args = this.planArgs({}, text);
    } else if (name === 'waste_report') {
      args = { period: /上周|近 7 天|近7天|这周/.test(text) ? 'week' : 'month' };
    } else if (name === 'add_items') {
      args = { items: parseItemsFromText(text) };
    } else if (name === 'generate_shopping_list') {
      args = { items: parseItemsFromText(text) };
    } else if (name === 'remember_preference') {
      args = { text };
    } else if (name === 'query_expiring') {
      args = { days: /7 天|七天|一周/.test(text) ? 7 : 3 };
    }

    const toolCalls = [{ name, args, label: TOOL_LABELS[name] || name, ok: true }];
    const results = [{ name, result: await this.runTool(name, args, familyId, text), ok: true }];
    return { toolCalls, results, primary: name };
  }

  private localAnswer(primary: string, result: any, fallbackText = ''): string {
    if (!result) return fallbackText || '我没有查到可用的数据。';

    if (primary === 'plan_menu') {
      const meals = (result.daysPlan || [])
        .map((day: any) => {
          const names = (day.meals || [])
            .filter((m: any) => !m.empty)
            .map((m: any) => `${m.mealLabel}${m.recipe.name}`)
            .join('、');
          return names ? `${day.label} ${names}` : '';
        })
        .filter(Boolean)
        .join('；');
      const flags = (result.constraints || [])
        .map((c: any) => `${c.ok ? '✅' : '⚠️'} ${c.label}`)
        .join('；');
      return `菜单排好了：${meals || '暂时没有合适的菜'}。${flags}。${
        result.constraintOk ? '三个硬条件都满足。' : '有约束未完全满足，我已经在菜单里标出来了。'
      }`;
    }

    if (primary === 'query_expiring') {
      const rows = Array.isArray(result) ? result : [];
      if (!rows.length) return '近 3 天没有临期食材，冰箱状态不错。';
      const names = rows
        .slice(0, 6)
        .map((row: any) => `${row.name}（${row.daysLeft < 0 ? `已过期 ${-row.daysLeft} 天` : row.daysLeft === 0 ? '今天到期' : `${row.daysLeft} 天后到期`}）`)
        .join('、');
      return `优先处理这些：${names}。要我把它们排进菜单吗？`;
    }

    if (primary === 'waste_report') {
      if (!result.count) return `${result.label || '本月'}还没有记录到浪费，保持得不错。`;
      const top = result.topCategory?.category || result.items?.[0]?.name;
      return `${result.label || '本月'}共浪费 ${result.count} 次，合计 ${result.totalQty} 份${
        result.totalAmount ? `、约 ${result.totalAmount} 元` : ''
      }${top ? `，最多的是${top}` : ''}。`;
    }

    if (primary === 'add_items') {
      const names = (result.items || [])
        .map((item: any) => `${item.name} ${item.quantity}${item.unit}`)
        .join('、');
      return `已经入库 ${result.addedCount} 样：${names}。`;
    }

    if (primary === 'generate_shopping_list') {
      if (result.mode === 'explicit') {
        const names = (result.items || [])
          .filter((item: any) => item.source === 'agent')
          .map((item: any) => `${item.name} ${item.quantity}${item.unit}`)
          .join('、');
        return `已经加到采购清单：${names || '（没有新物品）'}。`;
      }
      return result.added ? `按菜单缺料生成了采购清单，新增 ${result.added} 样。` : '采购清单已经是最新的了，没有新增缺料。';
    }

    if (primary === 'query_shopping_list') {
      const rows = Array.isArray(result) ? result : [];
      if (!rows.length) return '采购清单现在是空的。';
      return `采购清单里有 ${rows.length} 样：${rows
        .slice(0, 8)
        .map((item: any) => item.name)
        .join('、')}。`;
    }

    if (primary === 'remember_preference') {
      const dislikes = result.dislikesList || [];
      const tastes = result.tastesList || [];
      return `记住了${dislikes.length ? `：不吃 ${dislikes.join('、')}` : ''}${
        tastes.length ? `${dislikes.length ? '，' : '：'}口味 ${tastes.join('、')}` : ''
      }。以后排菜单会避开。`;
    }

    if (primary === 'query_inventory') {
      const rows = Array.isArray(result) ? result : [];
      if (!rows.length) return '冰箱现在是空的，先拍照或手动入库吧。';
      const soon = rows.filter((row: any) => row.level === 'red').slice(0, 4);
      return `冰箱里有 ${rows.length} 批食材。${
        soon.length ? `最先要处理的是 ${soon.map((row: any) => `${row.name}（${row.daysLeft} 天）`).join('、')}。` : '暂时没有临期食材。'
      }`;
    }

    return fallbackText || '操作完成了。';
  }

  async chat(familyId: number, body: any) {
    const messages = this.normalizeMessages(body);
    if (!messages.length) throw new BadRequestException('请输入内容');
    const userText = [...messages].reverse().find((m) => m.role === 'user')?.content || '';

    const toolCalls: any[] = [];
    const results: any[] = [];
    let provider = 'rule';
    let answer: string | null = null;

    if (this.ai.configured) {
      provider = 'ai';
      const convo: any[] = [
        { role: 'system', content: systemPrompt() },
        ...messages.map((m) => ({ role: m.role, content: m.content })),
      ];
      try {
        for (let round = 0; round < 4; round++) {
          const message = await this.ai.chatWithTools(convo, TOOL_DEFS);
          if (!message) break;

          if (message.tool_calls?.length) {
            convo.push({
              role: 'assistant',
              content: message.content || '',
              tool_calls: message.tool_calls,
            });
            for (const call of message.tool_calls) {
              const name = call?.function?.name;
              let args: any = {};
              try {
                args = JSON.parse(call?.function?.arguments || '{}');
              } catch {
                args = {};
              }
              let ok = true;
              let result: any;
              try {
                result = await this.runTool(name, args, familyId, userText);
              } catch (error: any) {
                ok = false;
                result = { error: error?.message || '工具执行失败' };
              }
              toolCalls.push({ name, args, ok, label: TOOL_LABELS[name] || name });
              results.push({ name, result, ok });
              convo.push({
                role: 'tool',
                tool_call_id: call.id,
                name,
                content: JSON.stringify(result).slice(0, 9000),
              });
            }
            continue;
          }

          answer = message.content?.trim() || null;
          break;
        }
      } catch {
        // 走下面的规则兜底
      }
    }

    // 模型直接闲聊时可以保留回答；但只要识别出明确意图，就一定要真正执行动作。
    const intent = detectIntent(userText);
    const smallTalk = /^(你好|您好|hi|hello|嗨|在吗|谢谢|你是谁|你能做什么|怎么用)/i.test(userText.trim());
    if (!toolCalls.length && !answer && !intent && smallTalk) {
      answer =
        '你好，我是冰箱管家 AI。你可以让我「排三天菜单」「查还有什么快坏了」「记住我不吃香菜」，或者直接说「再买点鸡蛋」。我会读取本机冰箱数据并真的去改。';
    }
    if ((!toolCalls.length && intent) || (!toolCalls.length && !answer)) {
      try {
        const fallback = await this.ruleAct(familyId, userText);
        toolCalls.push(...fallback.toolCalls);
        results.push(...fallback.results);
        provider = provider === 'ai' ? 'ai+rule' : 'rule';
        answer = null;
      } catch (error: any) {
        answer = `这个操作没能完成：${error?.message || '请稍后再试'}`;
      }
    }

    const primary = toolCalls[0]?.name;
    if (!answer) {
      answer = this.localAnswer(primary, results[0]?.result, '');
    }

    return { provider, answer, toolCalls, results };
  }

  async act(familyId: number, instruction: string) {
    return this.chat(familyId, { messages: [{ role: 'user', content: instruction }] });
  }
}

@UseGuards(AuthGuard)
@Controller('agent')
export class AgentController {
  constructor(private service: AgentService) {}

  @Get('tools')
  tools() {
    return this.service.tools();
  }

  @Post('chat')
  chat(@CurrentUser() user: any, @Body() body: any) {
    return this.service.chat(requireFamily(user), body);
  }

  @Post('act')
  act(@CurrentUser() user: any, @Body() body: any) {
    return this.service.act(requireFamily(user), body?.instruction);
  }

  @Get('preferences')
  preferences(@CurrentUser() user: any) {
    return this.service.getPreferences(requireFamily(user));
  }

  @Post('preferences/parse')
  parsePreferences(@CurrentUser() user: any, @Body() body: any) {
    return this.service.parsePreferences(requireFamily(user), body?.text);
  }

  @Post('recipes/:id/steps')
  steps(@CurrentUser() user: any, @Param('id', ParseIntPipe) id: number) {
    return this.service.writeSteps(requireFamily(user), id);
  }
}

@Module({
  imports: [PreferencesModule, MenuModule, ShoppingModule, StatsModule, InventoryModule],
  controllers: [AgentController],
  providers: [AgentService, AiService],
})
export class AgentModule {}
