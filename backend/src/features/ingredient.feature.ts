import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthGuard } from '../common/auth';

@Injectable()
export class IngredientService {
  constructor(private prisma: PrismaService) {}

  list(keyword?: string) {
    return this.prisma.ingredient.findMany({
      where: keyword
        ? {
            OR: [
              { name: { contains: keyword } },
              { aliases: { contains: keyword } },
            ],
          }
        : undefined,
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  }

  async categories() {
    const rows = await this.prisma.ingredient.findMany({ select: { category: true }, distinct: ['category'] });
    return rows.map((r) => r.category);
  }

  private normalize(body: any) {
    const num = (value: any, fallback: number) => {
      if (value === undefined || value === null || value === '') return fallback;
      const n = Number(value);
      return Number.isFinite(n) ? n : fallback;
    };
    return {
      category: String(body.category || '其他').trim() || '其他',
      defaultUnit: String(body.defaultUnit || '份').trim() || '份',
      shelfLife: Math.max(0, Math.round(num(body.shelfLife, 7))),
      aliases: body.aliases ? String(body.aliases).trim() : null,
      icon: body.icon ? String(body.icon).trim() : '🥘',
      supermarketZone: String(body.supermarketZone || '其他').trim() || '其他',
      isStaple: !!body.isStaple,
    };
  }

  async create(body: any) {
    const name = String(body.name || '').trim();
    if (!name) throw new BadRequestException('食材名称不能为空');
    const exists = await this.prisma.ingredient.findUnique({ where: { name } });
    if (exists) throw new BadRequestException('该食材已存在');
    return this.prisma.ingredient.create({ data: { name, ...this.normalize(body) } });
  }

  async update(id: number, body: any) {
    const current = await this.prisma.ingredient.findUnique({ where: { id } });
    if (!current) throw new BadRequestException('食材不存在');

    const name = body.name === undefined ? current.name : String(body.name).trim();
    if (!name) throw new BadRequestException('食材名称不能为空');
    if (name !== current.name) {
      const dup = await this.prisma.ingredient.findUnique({ where: { name } });
      if (dup) throw new BadRequestException('该食材名称已被使用');
    }

    const patch: any = { name };
    const normalized = this.normalize({ ...current, ...body });
    const keys = [
      'category',
      'defaultUnit',
      'shelfLife',
      'aliases',
      'icon',
      'supermarketZone',
      'isStaple',
    ] as const;
    for (const key of keys) patch[key] = normalized[key];
    return this.prisma.ingredient.update({ where: { id }, data: patch });
  }

  async remove(id: number) {
    const current = await this.prisma.ingredient.findUnique({ where: { id } });
    if (!current) throw new BadRequestException('食材不存在');

    const [inventory, recipes, shopping, wastes] = await Promise.all([
      this.prisma.inventory.count({ where: { ingredientId: id } }),
      this.prisma.recipeIngredient.count({ where: { ingredientId: id } }),
      this.prisma.shoppingItem.count({ where: { ingredientId: id } }),
      this.prisma.wasteLog.count({ where: { ingredientId: id } }),
    ]);
    if (inventory || recipes || shopping || wastes) {
      throw new BadRequestException('该食材已被库存、菜谱或采购记录引用，无法直接删除');
    }
    await this.prisma.ingredient.delete({ where: { id } });
    return { ok: true };
  }
}

@UseGuards(AuthGuard)
@Controller('ingredients')
export class IngredientController {
  constructor(private service: IngredientService) {}

  @Get()
  list(@Query('keyword') keyword?: string) {
    return this.service.list(keyword);
  }

  @Get('categories')
  categories() {
    return this.service.categories();
  }

  @Post()
  create(@Body() body: any) {
    return this.service.create(body);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id);
  }
}

@Module({
  controllers: [IngredientController],
  providers: [IngredientService],
  exports: [IngredientService],
})
export class IngredientModule {}
