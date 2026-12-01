import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthGuard, CurrentUser, requireFamily } from '../common/auth';
import { convertQty } from '../common/units';
import { expiryInfo } from './inventory.feature';

@Injectable()
export class RecipeService {
  constructor(private prisma: PrismaService) {}

  private async inventoryMap(familyId: number) {
    const rows = await this.prisma.inventory.findMany({
      where: { familyId, quantity: { gt: 0 } },
      orderBy: { expireDate: 'asc' },
    });
    const map = new Map<number, { quantity: number; unit: string; earliest: Date; expiring: boolean }>();
    for (const row of rows) {
      const info = expiryInfo(row.expireDate);
      const current = map.get(row.ingredientId);
      if (!current) {
        map.set(row.ingredientId, {
          quantity: row.quantity,
          unit: row.unit,
          earliest: row.expireDate,
          expiring: info.status === 'expiring' || info.status === 'expired',
        });
      } else {
        current.quantity += convertQty(row.quantity, row.unit, current.unit);
        if (row.expireDate < current.earliest) current.earliest = row.expireDate;
        if (info.status !== 'fresh') current.expiring = true;
      }
    }
    return map;
  }

  private decorate(recipe: any, inventory: Map<number, any>) {
    const items = recipe.items.map((ri: any) => {
      const stock = inventory.get(ri.ingredientId);
      const available = stock ? Number(convertQty(stock.quantity, stock.unit, ri.unit).toFixed(2)) : 0;
      // 调料属于家庭常备品，不参与“食材是否齐全”的判断，否则 1 瓶油永远凑不齐 15 毫升。
      const isSeasoning = ri.ingredient.category === '调料';
      const missingAmount = isSeasoning ? 0 : Math.max(0, ri.amount - available);
      return {
        ingredientId: ri.ingredientId,
        name: ri.ingredient.name,
        icon: ri.ingredient.icon,
        amount: ri.amount,
        unit: ri.unit,
        optional: ri.optional,
        seasoning: isSeasoning,
        available,
        enough: isSeasoning || available >= ri.amount,
        missingAmount: Number(missingAmount.toFixed(2)),
        expiring: !!stock?.expiring,
      };
    });

    const required = items.filter((i) => !i.optional && !i.seasoning);
    const haveCount = required.filter((i) => i.enough).length;
    const coverage = required.length ? haveCount / required.length : 0;
    const missing = items
      .filter((i) => !i.optional && i.missingAmount > 0)
      .map((i) => ({ name: i.name, amount: Number(i.missingAmount.toFixed(2)), unit: i.unit }));
    const expiringUsed = items.filter((i) => i.expiring && i.available > 0).map((i) => i.name);

    const timeScore = Math.max(0, 1 - recipe.minutes / 90);
    const expiringScore = required.length ? expiringUsed.length / required.length : 0;
    const score = Number((coverage * 0.6 + Math.min(expiringScore, 1) * 0.25 + timeScore * 0.15).toFixed(2));

    let reason = '冰箱里还缺少主要食材，可以先加入采购清单';
    if (coverage >= 1) reason = expiringUsed.length ? `${expiringUsed.slice(0, 2).join('、')}快到期了，正好用掉` : '食材齐全，随时可以开做';
    else if (coverage > 0) reason = `已有 ${haveCount}/${required.length} 样主料，还差 ${missing.length} 样`;

    return {
      id: recipe.id,
      name: recipe.name,
      cover: recipe.cover,
      cuisine: recipe.cuisine,
      mealType: recipe.mealType,
      minutes: recipe.minutes,
      difficulty: recipe.difficulty,
      servings: recipe.servings,
      tags: recipe.tags,
      description: recipe.description,
      items,
      steps: recipe.steps,
      match: { score, coverage: Number(coverage.toFixed(2)), haveCount, totalCount: required.length, missing, expiringUsed, reason },
    };
  }

  async list(familyId: number, query: any) {
    const recipes = await this.prisma.recipe.findMany({
      where: {
        ...(query.mealType ? { mealType: query.mealType } : {}),
        ...(query.cuisine ? { cuisine: query.cuisine } : {}),
        ...(query.keyword ? { name: { contains: query.keyword } } : {}),
      },
      include: {
        items: { include: { ingredient: true } },
        steps: { orderBy: { stepNo: 'asc' } },
      },
      orderBy: { id: 'asc' },
    });
    const inventory = await this.inventoryMap(familyId);
    const decorated = recipes.map((r) => this.decorate(r, inventory));
    if (query.match === '1' || query.match === 'true') {
      decorated.sort((a, b) => b.match.score - a.match.score);
    }
    return decorated;
  }

  async recommend(familyId: number, mealType?: string) {
    const list = await this.list(familyId, { match: '1', ...(mealType ? { mealType } : {}) });
    return list.filter((r) => r.match.coverage > 0).slice(0, 6);
  }

  async detail(familyId: number, id: number) {
    const recipe = await this.prisma.recipe.findUnique({
      where: { id },
      include: {
        items: { include: { ingredient: true } },
        steps: { orderBy: { stepNo: 'asc' } },
      },
    });
    if (!recipe) throw new NotFoundException('食谱不存在');
    const inventory = await this.inventoryMap(familyId);
    return this.decorate(recipe, inventory);
  }

  private recipeData(body: any) {
    const num = (value: any, fallback: number) => {
      if (value === undefined || value === null || value === '') return fallback;
      const n = Number(value);
      return Number.isFinite(n) ? n : fallback;
    };
    return {
      cover: body.cover ? String(body.cover).trim() : '#3a86c8',
      cuisine: String(body.cuisine || '家常菜').trim() || '家常菜',
      mealType: ['breakfast', 'lunch', 'dinner'].includes(body.mealType) ? body.mealType : 'dinner',
      minutes: Math.max(1, Math.round(num(body.minutes, 20))),
      difficulty: String(body.difficulty || '简单').trim() || '简单',
      servings: Math.max(1, Math.round(num(body.servings, 2))),
      tags: body.tags ? String(body.tags).trim() : null,
      description: body.description ? String(body.description).trim() : null,
    };
  }

  private async saveRelations(tx: any, recipeId: number, body: any) {
    await tx.recipeIngredient.deleteMany({ where: { recipeId } });
    await tx.recipeStep.deleteMany({ where: { recipeId } });

    const items = Array.isArray(body.items) ? body.items : [];
    const seen = new Set<number>();
    for (const raw of items) {
      const ingredientId = Number(raw.ingredientId);
      const amount = Number(raw.amount);
      if (!ingredientId || !Number.isFinite(amount) || amount <= 0 || seen.has(ingredientId)) continue;
      seen.add(ingredientId);
      await tx.recipeIngredient.create({
        data: {
          recipeId,
          ingredientId,
          amount,
          unit: String(raw.unit || '份').trim() || '份',
          optional: !!raw.optional,
        },
      });
    }

    const steps = (Array.isArray(body.steps) ? body.steps : [])
      .map((s: any) => (typeof s === 'string' ? s : s?.content))
      .map((s: any) => String(s || '').trim())
      .filter(Boolean);
    let stepNo = 1;
    for (const content of steps) {
      await tx.recipeStep.create({ data: { recipeId, stepNo: stepNo++, content } });
    }
  }

  async create(body: any) {
    const name = String(body.name || '').trim();
    if (!name) throw new BadRequestException('菜谱名称不能为空');
    const exists = await this.prisma.recipe.findUnique({ where: { name } });
    if (exists) throw new BadRequestException('该菜谱已存在');

    return this.prisma.$transaction(async (tx) => {
      const recipe = await tx.recipe.create({ data: { name, ...this.recipeData(body) } });
      await this.saveRelations(tx, recipe.id, body);
      return tx.recipe.findUnique({
        where: { id: recipe.id },
        include: { items: { include: { ingredient: true } }, steps: { orderBy: { stepNo: 'asc' } } },
      });
    });
  }

  async update(id: number, body: any) {
    const current = await this.prisma.recipe.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('菜谱不存在');

    const name = body.name === undefined ? current.name : String(body.name).trim();
    if (!name) throw new BadRequestException('菜谱名称不能为空');
    if (name !== current.name) {
      const dup = await this.prisma.recipe.findUnique({ where: { name } });
      if (dup) throw new BadRequestException('该菜谱名称已被使用');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.recipe.update({
        where: { id },
        data: { name, ...this.recipeData({ ...current, ...body }) },
      });
      if (body.items !== undefined || body.steps !== undefined) {
        await this.saveRelations(tx, id, body);
      }
      return tx.recipe.findUnique({
        where: { id },
        include: { items: { include: { ingredient: true } }, steps: { orderBy: { stepNo: 'asc' } } },
      });
    });
  }

  async remove(id: number) {
    const current = await this.prisma.recipe.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('菜谱不存在');
    const cookings = await this.prisma.cookingRecord.count({ where: { recipeId: id } });
    if (cookings) throw new BadRequestException('该菜谱已有烹饪记录，为保留统计请勿删除');
    await this.prisma.recipe.delete({ where: { id } });
    return { ok: true };
  }

  async cook(familyId: number, userId: number, id: number, body: any) {
    const recipe = await this.prisma.recipe.findUnique({
      where: { id },
      include: { items: { include: { ingredient: true } } },
    });
    if (!recipe) throw new NotFoundException('食谱不存在');

    const servings = Math.max(1, Number(body.servings) || recipe.servings);
    const scale = servings / recipe.servings;

    let usage: { ingredientId: number; quantity: number; unit: string; name: string }[];
    const seasoningIds = new Set(
      recipe.items.filter((i) => i.ingredient.category === '调料').map((i) => i.ingredientId),
    );
    if (Array.isArray(body.usage) && body.usage.length) {
      usage = body.usage
        .map((u: any) => ({
          ingredientId: Number(u.ingredientId),
          quantity: Number(u.quantity),
          unit: String(u.unit || '份'),
          name: String(u.name || ''),
        }))
        .filter((u) => u.ingredientId && u.quantity > 0 && !seasoningIds.has(u.ingredientId));
    } else {
      usage = recipe.items
        .filter((ri) => ri.ingredient.category !== '调料')
        .map((ri) => ({
          ingredientId: ri.ingredientId,
          quantity: Number((ri.amount * scale).toFixed(2)),
          unit: ri.unit,
          name: ri.ingredient.name,
        }));
    }
    if (!usage.length) throw new BadRequestException('没有可扣减的食材');

    const ingredientNames = new Map(recipe.items.map((i) => [i.ingredientId, i.ingredient.name]));

    return this.prisma.$transaction(async (tx) => {
      const cooking = await tx.cookingRecord.create({
        data: {
          familyId, recipeId: id, servings,
          usageJson: '[]', cookedBy: userId,
        },
      });

      const records: any[] = [];
      for (const use of usage) {
        const name = use.name || ingredientNames.get(use.ingredientId) || '食材';
        const batches = await tx.inventory.findMany({
          where: { familyId, ingredientId: use.ingredientId, quantity: { gt: 0 } },
          orderBy: { expireDate: 'asc' },
        });
        const available = batches.reduce((s, b) => s + convertQty(b.quantity, b.unit, use.unit), 0);
        if (available + 1e-6 < use.quantity) {
          throw new BadRequestException(`${name} 库存不足，需要 ${use.quantity}${use.unit}，当前只有 ${Number(available.toFixed(2))}${use.unit}`);
        }
        let remaining = use.quantity;
        const allocations: any[] = [];
        for (const batch of batches) {
          if (remaining <= 1e-6) break;
          const remainingInBatch = convertQty(remaining, use.unit, batch.unit);
          const take = Math.min(batch.quantity, remainingInBatch);
          const after = Number((batch.quantity - take).toFixed(2));
          await tx.inventory.update({
            where: { id: batch.id },
            data: { quantity: after, status: after <= 0 ? 'consumed' : 'fresh' },
          });
          await tx.inventoryLog.create({
            data: {
              familyId, inventoryId: batch.id, ingredientId: use.ingredientId, ingredientName: name,
              action: 'consume', delta: -take, beforeQty: batch.quantity, afterQty: after,
              operatorId: userId, recipeId: id, cookingId: cooking.id, reason: `烹饪：${recipe.name}`,
            },
          });
          allocations.push({ inventoryId: batch.id, quantity: Number(take.toFixed(2)) });
          remaining = Number((remaining - convertQty(take, batch.unit, use.unit)).toFixed(2));
        }
        records.push({
          ingredientId: use.ingredientId, name, quantity: use.quantity, unit: use.unit, allocations,
        });
      }

      await tx.cookingRecord.update({
        where: { id: cooking.id },
        data: { usageJson: JSON.stringify(records) },
      });
      return { ok: true, cookingId: cooking.id, usage: records, recipeName: recipe.name, servings };
    });
  }

  async undoCooking(familyId: number, userId: number, cookingId: number) {
    const record = await this.prisma.cookingRecord.findFirst({ where: { id: cookingId, familyId } });
    if (!record) throw new NotFoundException('烹饪记录不存在');
    const usage = JSON.parse(record.usageJson || '[]');

    await this.prisma.$transaction(async (tx) => {
      for (const item of usage) {
        for (const alloc of item.allocations || []) {
          const batch = await tx.inventory.findUnique({ where: { id: alloc.inventoryId } });
          if (!batch) continue;
          const after = Number((batch.quantity + alloc.quantity).toFixed(2));
          await tx.inventory.update({
            where: { id: batch.id },
            data: { quantity: after, status: 'fresh' },
          });
          await tx.inventoryLog.create({
            data: {
              familyId, inventoryId: batch.id, ingredientId: batch.ingredientId,
              ingredientName: item.name, action: 'undo', delta: alloc.quantity,
              beforeQty: batch.quantity, afterQty: after, operatorId: userId,
              cookingId, reason: '撤销烹饪扣减',
            },
          });
        }
      }
      // 撤销后删除这次烹饪产生的消耗流水，避免统计重复计算
      await tx.inventoryLog.deleteMany({ where: { familyId, cookingId, action: 'consume' } });
      await tx.cookingRecord.delete({ where: { id: cookingId } });
    });
    return { ok: true };
  }
}

@UseGuards(AuthGuard)
@Controller('recipes')
export class RecipeController {
  constructor(private service: RecipeService) {}

  @Get()
  list(@CurrentUser() user: any, @Query() query: any) {
    return this.service.list(requireFamily(user), query);
  }

  @Get('recommend')
  recommend(@CurrentUser() user: any, @Query('mealType') mealType?: string) {
    return this.service.recommend(requireFamily(user), mealType);
  }

  @Post()
  create(@Body() body: any) {
    return this.service.create(body);
  }

  @Get(':id')
  detail(@CurrentUser() user: any, @Param('id', ParseIntPipe) id: number) {
    return this.service.detail(requireFamily(user), id);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id);
  }

  @Post(':id/cook')
  cook(@CurrentUser() user: any, @Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.service.cook(requireFamily(user), user.id, id, body);
  }
}

@UseGuards(AuthGuard)
@Controller('cooking')
export class CookingController {
  constructor(private service: RecipeService) {}

  @Delete(':id')
  undo(@CurrentUser() user: any, @Param('id', ParseIntPipe) id: number) {
    return this.service.undoCooking(requireFamily(user), user.id, id);
  }
}

@Module({
  controllers: [RecipeController, CookingController],
  providers: [RecipeService],
  exports: [RecipeService],
})
export class RecipeModule {}
