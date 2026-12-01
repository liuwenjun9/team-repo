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

export function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function expiryInfo(expireDate: Date) {
  const today = startOfDay(new Date());
  const target = startOfDay(new Date(expireDate));
  const daysLeft = Math.round((target.getTime() - today.getTime()) / 86400000);
  let status = 'fresh';
  let level = 'green';
  if (daysLeft < 0) {
    status = 'expired';
    level = 'red';
  } else if (daysLeft <= 3) {
    status = 'expiring';
    level = 'red';
  } else if (daysLeft <= 7) {
    level = 'yellow';
  }
  return { daysLeft, status, level };
}

function mapItem(item: any) {
  const info = expiryInfo(item.expireDate);
  return {
    id: item.id,
    ingredientId: item.ingredientId,
    name: item.ingredient?.name || item.name,
    category: item.ingredient?.category || '其他',
    icon: item.ingredient?.icon || '🥘',
    quantity: item.quantity,
    unit: item.unit,
    location: item.location,
    productionDate: item.productionDate,
    expireDate: item.expireDate,
    price: item.price,
    source: item.source,
    supermarketZone: item.ingredient?.supermarketZone || '其他',
    isStaple: !!item.ingredient?.isStaple,
    createdAt: item.createdAt,
    ...info,
  };
}

@Injectable()
export class InventoryService {
  constructor(private prisma: PrismaService) {}

  private shelfDays(ingredient: any) {
    return ingredient.shelfLife || 7;
  }

  async list(familyId: number, query: any) {
    let items = await this.prisma.inventory.findMany({
      where: {
        familyId,
        quantity: { gt: 0 },
        ...(query.location ? { location: query.location } : {}),
        ...(query.ingredientId ? { ingredientId: Number(query.ingredientId) } : {}),
      },
      include: { ingredient: true },
      orderBy: [{ expireDate: 'asc' }, { createdAt: 'asc' }],
    });

    let mapped = items.map(mapItem);
    if (query.status) mapped = mapped.filter((i) => i.status === query.status);
    if (query.level) mapped = mapped.filter((i) => i.level === query.level);
    if (query.keyword) {
      const kw = String(query.keyword).toLowerCase();
      mapped = mapped.filter((i) => i.name.toLowerCase().includes(kw));
    }
    return mapped;
  }

  async summary(familyId: number, location?: string) {
    const items = await this.prisma.inventory.findMany({
      where: { familyId, quantity: { gt: 0 } },
      include: { ingredient: true },
    });
    const mapped = items.map(mapItem);
    const scoped = location ? mapped.filter((i) => i.location === location) : mapped;
    const totalQty = scoped.reduce((s, i) => s + i.quantity, 0);
    const value = scoped.reduce((s, i) => s + (i.price || 0), 0);
    return {
      count: scoped.length,
      total: mapped.length,
      totalQty,
      value,
      expiring: scoped.filter((i) => i.status === 'expiring').length,
      expired: scoped.filter((i) => i.status === 'expired').length,
      locations: {
        冷藏: mapped.filter((i) => i.location === '冷藏').length,
        冷冻: mapped.filter((i) => i.location === '冷冻').length,
        常温: mapped.filter((i) => i.location === '常温').length,
      },
    };
  }

  private async resolveIngredient(name?: string, ingredientId?: number) {
    if (ingredientId) {
      const ing = await this.prisma.ingredient.findUnique({ where: { id: Number(ingredientId) } });
      if (!ing) throw new NotFoundException('食材不存在');
      return ing;
    }
    const clean = String(name || '').trim();
    if (!clean) throw new BadRequestException('请填写食材名称');
    let ing = await this.prisma.ingredient.findUnique({ where: { name: clean } });
    if (!ing) {
      const all = await this.prisma.ingredient.findMany();
      ing = all.find((i) => (i.aliases || '').split(',').includes(clean)) || null;
    }
    if (!ing) {
      ing = await this.prisma.ingredient.create({
        data: { name: clean, category: '其他', defaultUnit: '份', aliases: '' },
      });
    }
    return ing;
  }

  async add(familyId: number, userId: number, body: any) {
    const ingredient = await this.resolveIngredient(body.name, body.ingredientId);
    const quantity = Number(body.quantity);
    if (!quantity || quantity <= 0) throw new BadRequestException('数量必须大于 0');

    const location = body.location || '冷藏';
    let expireDate: Date;
    if (body.expireDate) {
      expireDate = new Date(body.expireDate);
    } else {
      expireDate = startOfDay(new Date());
      expireDate.setDate(expireDate.getDate() + this.shelfDays(ingredient));
    }

    const item = await this.prisma.inventory.create({
      data: {
        familyId,
        ingredientId: ingredient.id,
        quantity,
        unit: body.unit || ingredient.defaultUnit,
        location,
        productionDate: body.productionDate ? new Date(body.productionDate) : null,
        expireDate,
        price: body.price !== undefined && body.price !== null && body.price !== '' ? Number(body.price) : null,
        source: body.source || 'manual',
        batchNo: Date.now().toString(36).toUpperCase(),
        createdBy: userId,
      },
      include: { ingredient: true },
    });

    await this.prisma.inventoryLog.create({
      data: {
        familyId,
        inventoryId: item.id,
        ingredientId: ingredient.id,
        ingredientName: ingredient.name,
        action: 'add',
        delta: quantity,
        beforeQty: 0,
        afterQty: quantity,
        operatorId: userId,
        reason: body.source === 'scan' ? '拍照识别入库' : '手动添加',
      },
    });

    return mapItem(item);
  }

  async bulk(familyId: number, userId: number, body: any) {
    const items = Array.isArray(body.items) ? body.items : [];
    if (!items.length) throw new BadRequestException('没有可入库的食材');
    const result = [];
    for (const item of items) {
      result.push(await this.add(familyId, userId, { ...item, source: 'scan' }));
    }
    return result;
  }

  private async findOwned(familyId: number, id: number) {
    const item = await this.prisma.inventory.findFirst({
      where: { id, familyId },
      include: { ingredient: true },
    });
    if (!item) throw new NotFoundException('库存记录不存在');
    return item;
  }

  async update(familyId: number, userId: number, id: number, body: any) {
    const item = await this.findOwned(familyId, id);
    const before = item.quantity;
    const data: any = {};
    if (body.quantity !== undefined) {
      const q = Number(body.quantity);
      if (!q || q <= 0) throw new BadRequestException('数量必须大于 0');
      data.quantity = q;
    }
    if (body.unit) data.unit = body.unit;
    if (body.location) data.location = body.location;
    if (body.expireDate) data.expireDate = new Date(body.expireDate);
    if (body.price !== undefined) data.price = body.price === null || body.price === '' ? null : Number(body.price);

    const updated = await this.prisma.inventory.update({ where: { id }, data, include: { ingredient: true } });
    if (data.quantity !== undefined && data.quantity !== before) {
      await this.prisma.inventoryLog.create({
        data: {
          familyId, inventoryId: id, ingredientId: item.ingredientId, ingredientName: item.ingredient.name,
          action: 'adjust', delta: data.quantity - before, beforeQty: before, afterQty: data.quantity,
          operatorId: userId, reason: '修改数量',
        },
      });
    }
    return mapItem(updated);
  }

  async remove(familyId: number, userId: number, id: number) {
    const item = await this.findOwned(familyId, id);
    await this.prisma.inventoryLog.create({
      data: {
        familyId, inventoryId: null, ingredientId: item.ingredientId, ingredientName: item.ingredient.name,
        action: 'delete', delta: -item.quantity, beforeQty: item.quantity, afterQty: 0,
        operatorId: userId, reason: '删除库存记录',
      },
    });
    await this.prisma.inventory.delete({ where: { id } });
    return { ok: true };
  }

  async consume(familyId: number, userId: number, id: number, body: any) {
    const item = await this.findOwned(familyId, id);
    const quantity = Number(body.quantity);
    if (!quantity || quantity <= 0) throw new BadRequestException('数量必须大于 0');
    if (quantity > item.quantity) throw new BadRequestException(`库存不足，当前只有 ${item.quantity}${item.unit}`);

    const after = item.quantity - quantity;
    await this.prisma.inventory.update({
      where: { id },
      data: { quantity: after, status: after <= 0 ? 'consumed' : 'fresh' },
    });
    await this.prisma.inventoryLog.create({
      data: {
        familyId, inventoryId: id, ingredientId: item.ingredientId, ingredientName: item.ingredient.name,
        action: 'consume', delta: -quantity, beforeQty: item.quantity, afterQty: after,
        operatorId: userId, reason: body.reason || '消耗食材',
      },
    });
    return { ok: true, quantity: after };
  }

  async waste(familyId: number, userId: number, id: number, body: any) {
    const item = await this.findOwned(familyId, id);
    const quantity = Number(body.quantity);
    const reason = String(body.reason || '').trim();
    if (!quantity || quantity <= 0) throw new BadRequestException('数量必须大于 0');
    if (!reason) throw new BadRequestException('请选择丢弃原因');
    if (quantity > item.quantity) throw new BadRequestException(`库存不足，当前只有 ${item.quantity}${item.unit}`);

    const after = item.quantity - quantity;
    const amount = item.price ? (item.price / item.quantity) * quantity : null;

    await this.prisma.$transaction([
      this.prisma.inventory.update({
        where: { id },
        data: { quantity: after, status: after <= 0 ? 'wasted' : 'fresh' },
      }),
      this.prisma.inventoryLog.create({
        data: {
          familyId, inventoryId: id, ingredientId: item.ingredientId, ingredientName: item.ingredient.name,
          action: 'waste', delta: -quantity, beforeQty: item.quantity, afterQty: after,
          operatorId: userId, reason,
        },
      }),
      this.prisma.wasteLog.create({
        data: {
          familyId, ingredientId: item.ingredientId, quantity, unit: item.unit,
          reason, amount,
        },
      }),
    ]);
    return { ok: true, quantity: after };
  }

  async expiring(familyId: number, days = 5) {
    const limit = startOfDay(new Date());
    limit.setDate(limit.getDate() + days);
    limit.setHours(23, 59, 59, 999);
    const items = await this.prisma.inventory.findMany({
      where: { familyId, quantity: { gt: 0 }, expireDate: { lte: limit } },
      include: { ingredient: true },
      orderBy: { expireDate: 'asc' },
    });
    return items.map(mapItem);
  }
}

@UseGuards(AuthGuard)
@Controller('inventory')
export class InventoryController {
  constructor(private service: InventoryService) {}

  @Get()
  list(@CurrentUser() user: any, @Query() query: any) {
    return this.service.list(requireFamily(user), query);
  }

  @Get('summary')
  summary(@CurrentUser() user: any, @Query('location') location?: string) {
    return this.service.summary(requireFamily(user), location || undefined);
  }

  @Get('expiring')
  expiring(@CurrentUser() user: any, @Query('days') days?: string) {
    return this.service.expiring(requireFamily(user), days ? Number(days) : 5);
  }

  @Post()
  add(@CurrentUser() user: any, @Body() body: any) {
    return this.service.add(requireFamily(user), user.id, body);
  }

  @Post('bulk')
  bulk(@CurrentUser() user: any, @Body() body: any) {
    return this.service.bulk(requireFamily(user), user.id, body);
  }

  @Patch(':id')
  update(@CurrentUser() user: any, @Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.service.update(requireFamily(user), user.id, id, body);
  }

  @Delete(':id')
  remove(@CurrentUser() user: any, @Param('id', ParseIntPipe) id: number) {
    return this.service.remove(requireFamily(user), user.id, id);
  }

  @Post(':id/consume')
  consume(@CurrentUser() user: any, @Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.service.consume(requireFamily(user), user.id, id, body);
  }

  @Post(':id/waste')
  waste(@CurrentUser() user: any, @Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.service.waste(requireFamily(user), user.id, id, body);
  }
}

@Module({
  controllers: [InventoryController],
  providers: [InventoryService],
  exports: [InventoryService],
})
export class InventoryModule {}
