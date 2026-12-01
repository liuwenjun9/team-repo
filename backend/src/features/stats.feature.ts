import { Controller, Get, Injectable, Module, Query, UseGuards } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthGuard, CurrentUser, requireFamily } from '../common/auth';
import { expiryInfo, startOfDay } from './inventory.feature';

function weekStartOf(date = new Date()) {
  const d = startOfDay(date);
  const day = d.getDay();
  const diff = (day + 6) % 7;
  d.setDate(d.getDate() - diff);
  return d;
}

function dateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

@Injectable()
export class StatsService {
  constructor(private prisma: PrismaService) {}

  async overview(familyId: number) {
    const now = new Date();
    const weekStart = weekStartOf(now);

    const [inventory, cookingWeek, purchaseWeek, purchaseWeekCount] = await Promise.all([
      this.prisma.inventory.findMany({ where: { familyId, quantity: { gt: 0 } }, include: { ingredient: true } }),
      this.prisma.cookingRecord.count({ where: { familyId, createdAt: { gte: weekStart } } }),
      this.prisma.inventory.aggregate({
        where: { familyId, createdAt: { gte: weekStart }, price: { not: null } },
        _sum: { price: true },
      }),
      this.prisma.inventory.count({ where: { familyId, createdAt: { gte: weekStart } } }),
    ]);

    const infos = inventory.map((i) => ({ ...i, ...expiryInfo(i.expireDate) }));
    const expiring = infos.filter((i) => i.status === 'expiring');
    const expired = infos.filter((i) => i.status === 'expired');

    return {
      inventoryCount: inventory.length,
      inventoryKinds: new Set(inventory.map((i) => i.ingredientId)).size,
      inventoryValue: Number(inventory.reduce((s, i) => s + (i.price || 0), 0).toFixed(2)),
      expiringCount: expiring.length,
      expiredCount: expired.length,
      expiringNames: [...expiring, ...expired].slice(0, 6).map((i) => ({
        name: i.ingredient.name,
        daysLeft: i.daysLeft,
        quantity: i.quantity,
        unit: i.unit,
        status: i.status,
      })),
      cookingThisWeek: cookingWeek,
      purchaseThisWeek: Number((purchaseWeek._sum.price || 0).toFixed(2)),
      purchaseCountThisWeek: purchaseWeekCount,
    };
  }

  async wasteMonth(familyId: number, month?: string) {
    const now = new Date();
    let year = now.getFullYear();
    let monthIndex = now.getMonth();
    if (month && /^\d{4}-\d{2}$/.test(month)) {
      const [y, m] = month.split('-').map(Number);
      year = y;
      monthIndex = m - 1;
    }
    const start = new Date(year, monthIndex, 1);
    const end = new Date(year, monthIndex + 1, 1);

    const logs = await this.prisma.wasteLog.findMany({
      where: { familyId, createdAt: { gte: start, lt: end } },
      include: { ingredient: true },
      orderBy: { createdAt: 'asc' },
    });

    const amount = logs.reduce((s, w) => s + (w.amount || 0), 0);
    const qty = logs.reduce((s, w) => s + w.quantity, 0);
    const categoryMap = new Map<string, { amount: number; qty: number; count: number }>();
    const reasonMap = new Map<string, { amount: number; count: number }>();
    for (const log of logs) {
      const category = log.ingredient.category || '其他';
      const c = categoryMap.get(category) || { amount: 0, qty: 0, count: 0 };
      c.amount += log.amount || 0;
      c.qty += log.quantity;
      c.count++;
      categoryMap.set(category, c);

      const r = reasonMap.get(log.reason) || { amount: 0, count: 0 };
      r.amount += log.amount || 0;
      r.count++;
      reasonMap.set(log.reason, r);
    }

    const byCategory = Array.from(categoryMap.entries())
      .map(([category, v]) => ({
        category,
        amount: Number(v.amount.toFixed(2)),
        qty: Number(v.qty.toFixed(2)),
        count: v.count,
      }))
      .sort((a, b) => b.amount - a.amount || b.qty - a.qty || a.category.localeCompare(b.category, 'zh-CN'));
    const topReason = Array.from(reasonMap.entries())
      .map(([reason, v]) => ({ reason, amount: Number(v.amount.toFixed(2)), count: v.count }))
      .sort((a, b) => b.count - a.count || b.amount - a.amount || a.reason.localeCompare(b.reason, 'zh-CN'))[0] || null;

    return {
      month: `${year}-${String(monthIndex + 1).padStart(2, '0')}`,
      label: `${year} 年 ${monthIndex + 1} 月`,
      totalAmount: Number(amount.toFixed(2)),
      totalQty: Number(qty.toFixed(2)),
      count: logs.length,
      topCategory: byCategory[0] || null,
      topReason,
      byCategory,
    };
  }

  async charts(familyId: number) {
    const inventory = await this.prisma.inventory.findMany({
      where: { familyId, quantity: { gt: 0 } },
      include: { ingredient: true },
    });
    const categoryMap = new Map<string, number>();
    for (const item of inventory) {
      const key = item.ingredient.category || '其他';
      categoryMap.set(key, (categoryMap.get(key) || 0) + 1);
    }

    const since = startOfDay(new Date());
    since.setDate(since.getDate() - 6);

    const logs = await this.prisma.inventoryLog.findMany({
      where: { familyId, action: 'consume', createdAt: { gte: since } },
    });
    const consumptionMap = new Map<string, number>();
    for (const log of logs) {
      const key = dateKey(log.createdAt);
      consumptionMap.set(key, (consumptionMap.get(key) || 0) + Math.abs(log.delta));
    }

    const wasteLogs = await this.prisma.wasteLog.findMany({
      where: { familyId, createdAt: { gte: since } },
    });
    const wasteMap = new Map<string, number>();
    for (const log of wasteLogs) {
      const key = dateKey(log.createdAt);
      wasteMap.set(key, (wasteMap.get(key) || 0) + log.quantity);
    }

    const days: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(since);
      d.setDate(d.getDate() + i);
      days.push(dateKey(d));
    }

    const cookGroup = await this.prisma.cookingRecord.groupBy({
      by: ['recipeId'],
      where: { familyId },
      _count: { recipeId: true },
      orderBy: { _count: { recipeId: 'desc' } },
      take: 5,
    });
    const recipeIds = cookGroup.map((c) => c.recipeId);
    const recipes = recipeIds.length
      ? await this.prisma.recipe.findMany({ where: { id: { in: recipeIds } }, select: { id: true, name: true } })
      : [];
    const recipeName = new Map(recipes.map((r) => [r.id, r.name]));

    return {
      categories: Array.from(categoryMap.entries()).map(([name, value]) => ({ name, value })),
      consumption: days.map((day) => ({ day, value: Number((consumptionMap.get(day) || 0).toFixed(2)) })),
      waste: days.map((day) => ({ day, value: Number((wasteMap.get(day) || 0).toFixed(2)) })),
      topRecipes: cookGroup.map((c) => ({ name: recipeName.get(c.recipeId) || '未知菜品', count: c._count.recipeId })),
    };
  }
}

@UseGuards(AuthGuard)
@Controller('stats')
export class StatsController {
  constructor(private service: StatsService) {}

  @Get('overview')
  overview(@CurrentUser() user: any) {
    return this.service.overview(requireFamily(user));
  }

  @Get('charts')
  charts(@CurrentUser() user: any) {
    return this.service.charts(requireFamily(user));
  }

  @Get('waste/month')
  wasteMonth(@CurrentUser() user: any, @Query('month') month?: string) {
    return this.service.wasteMonth(requireFamily(user), month);
  }
}

@Module({
  controllers: [StatsController],
  providers: [StatsService],
  exports: [StatsService],
})
export class StatsModule {}
