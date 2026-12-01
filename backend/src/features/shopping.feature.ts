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
  UseGuards,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthGuard, CurrentUser, requireFamily } from '../common/auth';
import { startOfDay } from './inventory.feature';
import { MenuModule, MenuService } from './menu.feature';

const ZONE_ORDER = ['蔬果区', '肉蛋奶区', '粮油调味区', '其他'];

@Injectable()
export class ShoppingService {
  constructor(private prisma: PrismaService, private menu: MenuService) {}

  async list(familyId: number) {
    const rows = await this.prisma.shoppingItem.findMany({
      where: { familyId },
      include: { ingredient: true },
    });
    return rows
      .map((row) => ({
        ...row,
        icon: row.ingredient?.icon || '🛒',
        zone: row.ingredient?.supermarketZone || '其他',
        isStaple: !!row.ingredient?.isStaple,
      }))
      .sort((a, b) => {
        if (a.checked !== b.checked) return a.checked ? 1 : -1;
        const za = ZONE_ORDER.indexOf(a.zone);
        const zb = ZONE_ORDER.indexOf(b.zone);
        if (za !== zb) return za - zb;
        return a.name.localeCompare(b.name, 'zh-CN');
      });
  }

  private async resolveIngredientId(name: string, ingredientId?: number) {
    if (ingredientId) return Number(ingredientId);
    const all = await this.prisma.ingredient.findMany();
    const found =
      all.find((i) => i.name === name) ||
      all.find((i) => (i.aliases || '').split(',').includes(name));
    return found?.id;
  }

  async add(familyId: number, userId: number, body: any) {
    const name = String(body.name || '').trim();
    if (!name) throw new BadRequestException('请填写物品名称');
    const quantity = Number(body.quantity) || 1;
    const unit = String(body.unit || '份');
    const ingredientId = await this.resolveIngredientId(name, body.ingredientId);

    const existing = await this.prisma.shoppingItem.findFirst({
      where: { familyId, name, checked: false },
    });
    if (existing && !body.forceNew) {
      return this.prisma.shoppingItem.update({
        where: { id: existing.id },
        data: { quantity: Number((existing.quantity + quantity).toFixed(2)) },
      });
    }

    return this.prisma.shoppingItem.create({
      data: {
        familyId, ingredientId, name, quantity, unit,
        source: body.source || 'manual', createdBy: userId,
      },
    });
  }

  async update(familyId: number, id: number, body: any) {
    const item = await this.prisma.shoppingItem.findFirst({ where: { id, familyId } });
    if (!item) throw new NotFoundException('清单项不存在');
    const data: any = {};
    if (body.checked !== undefined) data.checked = !!body.checked;
    if (body.quantity !== undefined) data.quantity = Math.max(0.1, Number(body.quantity));
    if (body.name) data.name = String(body.name);
    if (body.unit) data.unit = String(body.unit);
    return this.prisma.shoppingItem.update({ where: { id }, data });
  }

  async remove(familyId: number, id: number) {
    const item = await this.prisma.shoppingItem.findFirst({ where: { id, familyId } });
    if (!item) throw new NotFoundException('清单项不存在');
    await this.prisma.shoppingItem.delete({ where: { id } });
    return { ok: true };
  }

  async fromRecipe(familyId: number, userId: number, body: any) {
    const recipeId = Number(body.recipeId);
    const recipe = await this.prisma.recipe.findUnique({
      where: { id: recipeId },
      include: { items: { include: { ingredient: true } } },
    });
    if (!recipe) throw new NotFoundException('食谱不存在');

    const servings = Math.max(1, Number(body.servings) || recipe.servings);
    const scale = servings / recipe.servings;

    const stockRows = await this.prisma.inventory.findMany({
      where: { familyId, quantity: { gt: 0 } },
    });
    const stock = new Map<number, number>();
    for (const row of stockRows) {
      stock.set(row.ingredientId, (stock.get(row.ingredientId) || 0) + row.quantity);
    }

    let added = 0;
    for (const item of recipe.items) {
      if (item.optional || item.ingredient.category === '调料') continue;
      const need = Number((item.amount * scale).toFixed(2));
      const have = stock.get(item.ingredientId) || 0;
      const missing = Number((need - have).toFixed(2));
      if (missing <= 0) continue;

      const existing = await this.prisma.shoppingItem.findFirst({
        where: { familyId, name: item.ingredient.name, checked: false },
      });
      if (existing) {
        await this.prisma.shoppingItem.update({
          where: { id: existing.id },
          data: { quantity: Number((existing.quantity + missing).toFixed(2)) },
        });
      } else {
        await this.prisma.shoppingItem.create({
          data: {
            familyId, ingredientId: item.ingredientId, name: item.ingredient.name,
            quantity: missing, unit: item.unit, source: 'recipe',
            recipeId, createdBy: userId,
          },
        });
      }
      added++;
    }
    return { ok: true, added };
  }

  async generateFromMenu(familyId: number, userId: number) {
    const { groups } = await this.menu.shoppingFromMenu(familyId);
    let added = 0;
    for (const group of groups) {
      for (const item of group.items) {
        const existing = await this.prisma.shoppingItem.findFirst({
          where: { familyId, name: item.name, checked: false },
        });
        if (existing) {
          if (item.quantity > existing.quantity) {
            await this.prisma.shoppingItem.update({
              where: { id: existing.id },
              data: { quantity: item.quantity, unit: item.unit },
            });
          }
        } else {
          await this.prisma.shoppingItem.create({
            data: {
              familyId,
              ingredientId: item.ingredientId || null,
              name: item.name,
              quantity: item.quantity,
              unit: item.unit,
              source: item.source,
              createdBy: userId,
            },
          });
          added++;
        }
      }
    }
    return { ok: true, added, items: await this.list(familyId) };
  }

  async checkout(familyId: number, userId: number, ids?: number[]) {
    const selectedIds = Array.isArray(ids)
      ? ids.map(Number).filter((id) => Number.isInteger(id) && id > 0)
      : [];
    const where: any = { familyId };
    if (selectedIds.length) {
      where.id = { in: selectedIds };
    } else {
      // 兼容旧调用：没有传 ids 时仍按已勾选状态入库
      where.checked = true;
    }
    const items = await this.prisma.shoppingItem.findMany({
      where,
      include: { ingredient: true },
    });
    if (!items.length) throw new BadRequestException('请先选择要入库的物品');

    for (const item of items) {
      let ingredient = item.ingredient;
      if (!ingredient) {
        ingredient = await this.prisma.ingredient.findUnique({ where: { name: item.name } });
      }
      if (!ingredient) {
        ingredient = await this.prisma.ingredient.create({
          data: { name: item.name, category: '其他', defaultUnit: item.unit, aliases: '' },
        });
      }
      const expire = startOfDay(new Date());
      expire.setDate(expire.getDate() + (ingredient.shelfLife || 7));

      const inv = await this.prisma.inventory.create({
        data: {
          familyId, ingredientId: ingredient.id, quantity: item.quantity,
          unit: item.unit || ingredient.defaultUnit, location: '冷藏', expireDate: expire,
          source: 'purchase', createdBy: userId,
        },
      });
      await this.prisma.inventoryLog.create({
        data: {
          familyId, inventoryId: inv.id, ingredientId: ingredient.id, ingredientName: ingredient.name,
          action: 'add', delta: item.quantity, beforeQty: 0, afterQty: item.quantity,
          operatorId: userId, reason: '采购清单入库',
        },
      });
    }

    await this.prisma.shoppingItem.deleteMany({ where: { id: { in: items.map((i) => i.id) } } });
    return { ok: true, count: items.length };
  }
}

@UseGuards(AuthGuard)
@Controller('shopping')
export class ShoppingController {
  constructor(private service: ShoppingService) {}

  @Get()
  list(@CurrentUser() user: any) {
    return this.service.list(requireFamily(user));
  }

  @Post()
  add(@CurrentUser() user: any, @Body() body: any) {
    return this.service.add(requireFamily(user), user.id, body);
  }

  @Post('from-recipe')
  fromRecipe(@CurrentUser() user: any, @Body() body: any) {
    return this.service.fromRecipe(requireFamily(user), user.id, body);
  }

  @Post('from-menu')
  fromMenu(@CurrentUser() user: any) {
    return this.service.generateFromMenu(requireFamily(user), user.id);
  }

  @Post('checkout')
  checkout(@CurrentUser() user: any, @Body() body: any) {
    return this.service.checkout(requireFamily(user), user.id, body?.ids);
  }

  @Patch(':id')
  update(@CurrentUser() user: any, @Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.service.update(requireFamily(user), id, body);
  }

  @Delete(':id')
  remove(@CurrentUser() user: any, @Param('id', ParseIntPipe) id: number) {
    return this.service.remove(requireFamily(user), id);
  }
}

@Module({
  imports: [MenuModule],
  controllers: [ShoppingController],
  providers: [ShoppingService],
  exports: [ShoppingService],
})
export class ShoppingModule {}
