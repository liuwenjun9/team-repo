import { Controller, Get, Injectable, Module, Query, UseGuards } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthGuard, CurrentUser, requireFamily } from '../common/auth';
import { convertQty } from '../common/units';
import { expiryInfo, startOfDay } from './inventory.feature';
import { PreferencesModule, PreferencesService } from './preferences.feature';

type StockEntry = {
  ingredientId: number;
  name: string;
  unit: string;
  quantity: number;
  earliest: Date;
  level: string;
  daysLeft: number;
  category: string;
  zone: string;
  icon: string;
};

export type PlanOptions = {
  days?: number;
  /** 每天做饭时间上限（午餐 + 晚餐合计），单位分钟 */
  maxMinutesPerDay?: number | null;
  /** 口语化口味要求，例如：清淡、微辣、素食 */
  taste?: string | null;
  /** 需要排的餐次，默认午餐 + 晚餐 */
  mealTypes?: string[];
};

const ALL_MEALS = [
  { type: 'lunch', label: '午餐' },
  { type: 'dinner', label: '晚餐' },
  { type: 'breakfast', label: '早餐' },
];

/** 每道菜至少要有 90% 的主料在库存里，否则视为库存满足率不达标。 */
const MIN_COVERAGE = 0.9;
/** 临期硬约束：3 天内到期的食材必须全部排进菜单。 */
const EXPIRING_WINDOW_DAYS = 3;

const ZONE_ORDER = ['蔬果区', '肉蛋奶区', '粮油调味区', '其他'];

function dateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

@Injectable()
export class MenuService {
  constructor(private prisma: PrismaService, private preferences: PreferencesService) {}

  private async stockMap(familyId: number) {
    const rows = await this.prisma.inventory.findMany({
      where: { familyId, quantity: { gt: 0 } },
      include: { ingredient: true },
      orderBy: { expireDate: 'asc' },
    });
    const map = new Map<number, StockEntry>();
    for (const row of rows) {
      const info = expiryInfo(row.expireDate);
      const current = map.get(row.ingredientId);
      if (!current) {
        map.set(row.ingredientId, {
          ingredientId: row.ingredientId,
          name: row.ingredient.name,
          unit: row.unit,
          quantity: row.quantity,
          earliest: row.expireDate,
          level: info.level,
          daysLeft: info.daysLeft,
          category: row.ingredient.category || '其他',
          zone: row.ingredient.supermarketZone || '其他',
          icon: row.ingredient.icon || '🥘',
        });
      } else {
        current.quantity += convertQty(row.quantity, row.unit, current.unit);
        if (row.expireDate < current.earliest) {
          current.earliest = row.expireDate;
          current.level = info.level;
          current.daysLeft = info.daysLeft;
        }
      }
    }
    return map;
  }

  private async recipes() {
    return this.prisma.recipe.findMany({
      include: {
        items: { include: { ingredient: true } },
        steps: { orderBy: { stepNo: 'asc' } },
      },
      orderBy: { id: 'asc' },
    });
  }

  private isDisliked(name: string, aliases: string, dislikes: string[]) {
    return dislikes.some((d) => name.includes(d) || (aliases || '').includes(d) || d.includes(name));
  }

  private tasteScore(recipe: any, taste?: string | null) {
    const value = String(taste || '').trim();
    if (!value) return 0;
    const text = [recipe.name, recipe.tags, recipe.description, recipe.cuisine].filter(Boolean).join(' ');
    if (/清淡|少油|少盐|健康/.test(value)) {
      if (/清淡|低脂|蔬菜|汤|凉菜|蒸|素/.test(text)) return 0.18;
      if (/辣|重口|炖|硬菜|红烧/.test(text)) return -0.16;
      return 0;
    }
    if (/辣/.test(value)) return /辣|下饭|重口/.test(text) ? 0.16 : -0.02;
    if (/素/.test(value)) return /素菜|蔬菜|凉菜|豆腐/.test(text) ? 0.16 : -0.12;
    if (/重口|下饭/.test(value)) return /下饭|硬菜|红烧|炖/.test(text) ? 0.14 : 0;
    return 0;
  }

  private evaluate(
    recipe: any,
    stock: Map<number, StockEntry>,
    dislikes: string[],
    mealType: string,
    recent: Set<string>,
    taste?: string | null,
  ) {
    const required = recipe.items.filter((i: any) => !i.optional && i.ingredient.category !== '调料');
    if (!required.length) return null;
    if (required.some((i: any) => this.isDisliked(i.ingredient.name, i.ingredient.aliases || '', dislikes))) return null;

    let haveCount = 0;
    const missing: any[] = [];
    const expiringUsed: any[] = [];
    for (const ri of required) {
      const entry = stock.get(ri.ingredientId);
      const available = entry ? convertQty(entry.quantity, entry.unit, ri.unit) : 0;
      if (available + 1e-6 >= ri.amount) {
        haveCount++;
      } else {
        missing.push({
          ingredientId: ri.ingredientId,
          name: ri.ingredient.name,
          amount: Number((ri.amount - available).toFixed(2)),
          unit: ri.unit,
          zone: ri.ingredient.supermarketZone || '其他',
        });
      }
      if (entry && entry.quantity > 1e-6 && entry.level === 'red' && entry.daysLeft >= 0) {
        expiringUsed.push({ name: ri.ingredient.name, daysLeft: entry.daysLeft });
      }
    }

    const coverage = haveCount / required.length;
    const expiringScore = expiringUsed.length / required.length;
    const mealScore = recipe.mealType === mealType ? 1 : 0.35;
    const timeScore = Math.max(0, 1 - recipe.minutes / 90);
    const overlap = required.filter((i: any) => recent.has(i.ingredient.name)).length;
    const varietyPenalty = overlap ? Math.min(0.25, overlap * 0.1) : 0;
    const missingPenalty = missing.length * 0.25;
    const score =
      coverage * 0.55 +
      expiringScore * 0.25 +
      mealScore * 0.1 +
      timeScore * 0.05 +
      this.tasteScore(recipe, taste) -
      varietyPenalty -
      missingPenalty;

    return {
      recipe,
      required,
      coverage,
      haveCount,
      missing,
      expiringUsed,
      score: Number(score.toFixed(4)),
    };
  }

  private reasonOf(candidate: any, mealLabel: string) {
    const parts: string[] = [];
    if (candidate.expiringUsed.length) {
      parts.push(`优先用掉临期的${candidate.expiringUsed.slice(0, 2).map((i: any) => i.name).join('、')}`);
    }
    if (candidate.coverage >= 1) {
      parts.push('主料齐全');
    } else if (candidate.missing.length) {
      parts.push(`已有 ${candidate.haveCount}/${candidate.required.length} 样主料，缺${candidate.missing.map((i: any) => i.name).join('、')}`);
    }
    if (!candidate.expiringUsed.length) parts.push(`适合${mealLabel}`);
    parts.push(`约 ${candidate.recipe.minutes} 分钟`);
    return parts.join('；');
  }

  async plan(familyId: number, options: number | PlanOptions = {}) {
    const opts: PlanOptions = typeof options === 'number' ? { days: options } : options || {};
    const days = Math.min(7, Math.max(1, Number(opts.days) || 3));
    const maxMinutes = Number(opts.maxMinutesPerDay) > 0 ? Number(opts.maxMinutesPerDay) : null;
    const taste = String(opts.taste || '').trim() || null;
    const requestedMeals = Array.isArray(opts.mealTypes) && opts.mealTypes.length
      ? ALL_MEALS.filter((m) => opts.mealTypes!.includes(m.type))
      : [];
    const mealsOfDay = requestedMeals.length ? requestedMeals : ALL_MEALS.filter((m) => m.type !== 'breakfast');

    const [stock, recipes, pref] = await Promise.all([
      this.stockMap(familyId),
      this.recipes(),
      this.preferences.get(familyId),
    ]);
    const dislikes = pref.dislikesList;
    const usedRecipes = new Set<number>();
    const recent = new Set<string>();
    const start = startOfDay(new Date());
    const planDays: any[] = [];

    // 临期硬约束目标：3 天内到期（不含已经过期）的食材，在模拟扣减前记录。
    const urgentTargets = Array.from(stock.values()).filter(
      (s) => s.category !== '调料' && s.level === 'red' && s.daysLeft >= 0 && s.daysLeft <= EXPIRING_WINDOW_DAYS,
    );
    const plannedIngredientIds = new Set<number>();

    for (let d = 0; d < days; d++) {
      const date = new Date(start);
      date.setDate(date.getDate() + d);
      const meals: any[] = [];
      let dayMinutes = 0;

      for (const meal of mealsOfDay) {
        const remaining = maxMinutes ? Math.max(0, maxMinutes - dayMinutes) : null;
        const candidates = recipes
          .filter((r) => !usedRecipes.has(r.id))
          .map((r) => this.evaluate(r, stock, dislikes, meal.type, recent, taste))
          .filter(Boolean) as any[];

        // 硬约束：单日总时长不能超过用户给的上限。时间不够就宁可留空，也不超时。
        let feasible = remaining !== null
          ? candidates.filter((c) => c.recipe.minutes <= remaining)
          : candidates.slice();
        if (!feasible.length) {
          if (remaining !== null) {
            meals.push({
              mealType: meal.type,
              mealLabel: meal.label,
              empty: true,
              reason: `今天已排 ${dayMinutes} 分钟，剩余时间不够再做一道菜`,
            });
            continue;
          }
          feasible = candidates;
        }

        // 临期硬约束优先：还有没排进去的临期食材时，先只在能覆盖它们的菜里选；
        // 如果这些菜无法同时满足 90% 满足率，也优先保证临期食材不被浪费，约束结果里会如实标出。
        const unplannedUrgent = urgentTargets.filter((u) => !plannedIngredientIds.has(u.ingredientId));
        const coverUrgent = (c: any) =>
          c.required.filter((ri: any) => unplannedUrgent.some((u) => u.ingredientId === ri.ingredientId)).length;
        const urgentCandidates = feasible.filter((c) => coverUrgent(c) > 0);
        if (urgentCandidates.length) feasible = urgentCandidates;

        // 硬约束：每道菜库存满足率 ≥ 90%。有达标的就只在达标菜里选。
        const compliant = feasible.filter((c) => c.coverage + 1e-9 >= MIN_COVERAGE);
        if (compliant.length) feasible = compliant;

        feasible.sort((a, b) => {
          const urgentDiff = coverUrgent(b) - coverUrgent(a);
          if (urgentDiff !== 0) return urgentDiff;
          if (Math.abs(b.score - a.score) > 1e-9) return b.score - a.score;
          return a.recipe.id - b.recipe.id;
        });

        const chosen = feasible[0];
        if (!chosen) {
          meals.push({ mealType: meal.type, mealLabel: meal.label, empty: true, reason: '暂时没有可排的菜' });
          continue;
        }

        // 模拟扣减，后续餐次不会重复使用同一批库存。
        for (const ri of chosen.required) {
          plannedIngredientIds.add(ri.ingredientId);
          const entry = stock.get(ri.ingredientId);
          if (!entry) continue;
          const take = Math.min(convertQty(ri.amount, ri.unit, entry.unit), entry.quantity);
          entry.quantity = Number((entry.quantity - take).toFixed(4));
        }
        usedRecipes.add(chosen.recipe.id);
        for (const ri of chosen.required) recent.add(ri.ingredient.name);
        dayMinutes += chosen.recipe.minutes;

        meals.push({
          mealType: meal.type,
          mealLabel: meal.label,
          empty: false,
          recipe: {
            id: chosen.recipe.id,
            name: chosen.recipe.name,
            cover: chosen.recipe.cover,
            cuisine: chosen.recipe.cuisine,
            minutes: chosen.recipe.minutes,
            difficulty: chosen.recipe.difficulty,
            servings: chosen.recipe.servings,
            tags: chosen.recipe.tags,
            description: chosen.recipe.description,
          },
          coverage: Number(chosen.coverage.toFixed(2)),
          haveCount: chosen.haveCount,
          totalCount: chosen.required.length,
          expiringUsed: chosen.expiringUsed,
          missing: chosen.missing,
          reason: this.reasonOf(chosen, meal.label),
        });
      }

      planDays.push({
        day: d + 1,
        label: `第 ${d + 1} 天`,
        date: dateKey(date),
        minutes: dayMinutes,
        meals,
      });
    }

    const allMeals = planDays.flatMap((d) => d.meals).filter((m) => !m.empty);
    const missingNames = new Set<string>();
    for (const m of allMeals) {
      m.missing.forEach((i: any) => missingNames.add(i.name));
    }

    const plannedUrgent = urgentTargets.filter((u) => plannedIngredientIds.has(u.ingredientId));
    const unmetUrgent = urgentTargets.filter((u) => !plannedIngredientIds.has(u.ingredientId));
    const coverageMin = allMeals.length ? Math.min(...allMeals.map((m) => m.coverage)) : 0;
    const expiringOk = unmetUrgent.length === 0;
    const coverageOk = allMeals.length > 0 && allMeals.every((m) => m.coverage + 1e-9 >= MIN_COVERAGE);
    const timeOk = !maxMinutes || planDays.every((d) => d.minutes <= maxMinutes);

    const constraints = [
      {
        key: 'expiring',
        label: `3 天内到期的食材全部排进菜单`,
        ok: expiringOk,
        detail: urgentTargets.length
          ? expiringOk
            ? `已全部排入：${plannedUrgent.map((u) => u.name).join('、')}`
            : `未排入：${unmetUrgent.map((u) => `${u.name}（${u.daysLeft} 天）`).join('、')}`
          : '近 3 天没有临期食材，无需处理',
      },
      {
        key: 'coverage',
        label: '每道菜所需食材库存满足率 ≥ 90%',
        ok: coverageOk,
        detail: allMeals.length
          ? `最低满足率 ${Math.round(coverageMin * 100)}%${coverageOk ? '' : '，部分菜需要补料'}`
          : '没有排出可用菜品',
      },
      {
        key: 'time',
        label: maxMinutes ? `每天烹饪总时长 ≤ ${maxMinutes} 分钟` : '每天烹饪总时长不超上限',
        ok: timeOk,
        detail: `${planDays.map((d) => `${d.label} ${d.minutes} 分钟`).join('，')}${
          maxMinutes ? '' : '（未指定上限）'
        }`,
      },
    ];

    const summaryParts = [
      `按到期日优先排了 ${days} 天菜单，共 ${allMeals.length} 顿`,
      expiringOk ? '3 天内到期的食材已全部排进菜单' : `还有 ${unmetUrgent.length} 样临期食材没排进去`,
      coverageOk ? '每道菜库存满足率都在 90% 以上' : '部分菜需要补料',
    ];
    if (maxMinutes) summaryParts.push(`每天控制在 ${maxMinutes} 分钟内`);
    else if (missingNames.size) summaryParts.push(`还需补 ${missingNames.size} 样食材`);

    return {
      days,
      generatedFor: dateKey(start),
      options: { days, maxMinutesPerDay: maxMinutes, taste, mealTypes: mealsOfDay.map((m) => m.type) },
      daysPlan: planDays,
      preferences: { dislikes: pref.dislikesList, tastes: pref.tastesList },
      constraints,
      constraintOk: constraints.every((c) => c.ok),
      urgentTargets: urgentTargets.map((u) => ({ name: u.name, daysLeft: u.daysLeft, quantity: u.quantity, unit: u.unit })),
      unmetExpiring: unmetUrgent.map((u) => ({ name: u.name, daysLeft: u.daysLeft })),
      coverageMin: Number(coverageMin.toFixed(2)),
      totalMinutes: planDays.reduce((sum, d) => sum + d.minutes, 0),
      summary: `${summaryParts.join('；')}。`,
    };
  }

  async shoppingFromMenu(familyId: number) {
    const plan = await this.plan(familyId);
    const merged = new Map<string, any>();

    const push = (item: any, source: 'menu' | 'staple') => {
      const key = `${item.ingredientId ?? item.name}-${item.unit}`;
      const current = merged.get(key);
      if (current) {
        current.quantity = Number((current.quantity + item.quantity).toFixed(2));
        if (!current.reason && item.reason) current.reason = item.reason;
      } else {
        merged.set(key, { ...item, source });
      }
    };

    for (const day of plan.daysPlan) {
      for (const meal of day.meals) {
        if (meal.empty) continue;
        for (const miss of meal.missing) {
          push({ ...miss, quantity: miss.amount, reason: `${day.label}${meal.mealLabel}：${meal.recipe.name}` }, 'menu');
        }
      }
    }

    const items = Array.from(merged.values()).sort((a, b) => {
      const za = ZONE_ORDER.indexOf(a.zone);
      const zb = ZONE_ORDER.indexOf(b.zone);
      if (za !== zb) return za - zb;
      return a.name.localeCompare(b.name, 'zh-CN');
    });

    const groups = ZONE_ORDER.map((zone) => ({
      zone,
      items: items.filter((i) => i.zone === zone),
    })).filter((g) => g.items.length);

    return { groups, items, planSummary: plan.summary };
  }
}

@UseGuards(AuthGuard)
@Controller('menu')
export class MenuController {
  constructor(private service: MenuService) {}

  @Get('plan')
  plan(@CurrentUser() user: any, @Query() query: any) {
    const n = Math.min(7, Math.max(1, Number(query?.days) || 3));
    return this.service.plan(requireFamily(user), {
      days: n,
      maxMinutesPerDay: Number(query?.maxMinutes) > 0 ? Number(query.maxMinutes) : null,
      taste: query?.taste || null,
    });
  }

  @Get('shopping')
  shopping(@CurrentUser() user: any) {
    return this.service.shoppingFromMenu(requireFamily(user));
  }
}

@Module({
  imports: [PreferencesModule],
  controllers: [MenuController],
  providers: [MenuService],
  exports: [MenuService],
})
export class MenuModule {}
