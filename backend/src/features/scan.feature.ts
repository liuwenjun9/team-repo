import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Param,
  ParseIntPipe,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { existsSync, mkdirSync, unlinkSync } from 'fs';
import { join, extname, basename } from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from './ai.service';
import { AuthGuard, CurrentUser, requireFamily } from '../common/auth';
import { startOfDay } from './inventory.feature';

const UPLOAD_DIR = join(process.cwd(), 'uploads');
if (!existsSync(UPLOAD_DIR)) mkdirSync(UPLOAD_DIR, { recursive: true });

@Injectable()
export class ScanService {
  constructor(private prisma: PrismaService, private ai: AiService) {}

  private async enrich(items: any[]) {
    const ingredients = await this.prisma.ingredient.findMany();
    const byName = new Map(ingredients.map((i) => [i.name, i]));
    const byAlias = new Map<string, any>();
    for (const i of ingredients) {
      for (const alias of (i.aliases || '').split(',').filter(Boolean)) byAlias.set(alias, i);
    }

    return items.map((item) => {
      const ing = byName.get(item.name) || byAlias.get(item.name);
      const days = item.expireDays || ing?.shelfLife || 7;
      const expireDate = startOfDay(new Date());
      expireDate.setDate(expireDate.getDate() + Number(days));
      return {
        ...item,
        ingredientId: ing?.id || null,
        category: ing?.category || '其他',
        icon: ing?.icon || '🥘',
        matched: !!ing,
        needsReview: !ing || Number(item.confidence ?? 0.8) < 0.75,
        expireDate,
        unit: item.unit || ing?.defaultUnit || '份',
      };
    });
  }

  async scan(familyId: number, userId: number, file: Express.Multer.File) {
    if (!file) throw new BadRequestException('请上传图片');
    const result = await this.ai.recognize(file.path);
    const items = await this.enrich(result.items);
    const imageUrl = `/uploads/${file.filename}`;

    await this.prisma.scanRecord.create({
      data: {
        familyId,
        imageUrl,
        resultJson: JSON.stringify(items),
        status: 'done',
        createdBy: userId,
      },
    });

    return {
      imageUrl,
      items,
      provider: result.provider,
      warning: result.warning,
      count: items.length,
    };
  }

  history(familyId: number) {
    return this.prisma.scanRecord.findMany({
      where: { familyId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, imageUrl: true, status: true, createdAt: true },
    });
  }

  private removeImage(imageUrl?: string) {
    if (!imageUrl) return;
    const fullPath = join(UPLOAD_DIR, basename(imageUrl));
    try {
      if (existsSync(fullPath)) unlinkSync(fullPath);
    } catch {
      /* 图片文件可能已被清理，忽略删除失败 */
    }
  }

  async remove(familyId: number, id: number) {
    const record = await this.prisma.scanRecord.findFirst({ where: { id, familyId } });
    if (!record) throw new BadRequestException('识别记录不存在');
    await this.prisma.scanRecord.delete({ where: { id } });
    this.removeImage(record.imageUrl);
    return { ok: true };
  }

  async clear(familyId: number) {
    const records = await this.prisma.scanRecord.findMany({
      where: { familyId },
      select: { imageUrl: true },
    });
    await this.prisma.scanRecord.deleteMany({ where: { familyId } });
    for (const record of records) this.removeImage(record.imageUrl);
    return { ok: true, count: records.length };
  }
}

@UseGuards(AuthGuard)
@Controller('scan')
export class ScanController {
  constructor(private service: ScanService) {}

  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: UPLOAD_DIR,
        filename: (_req, file, cb) => {
          const ext = extname(file.originalname || '.jpg') || '.jpg';
          cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
        },
      }),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  scan(@CurrentUser() user: any, @UploadedFile() file: Express.Multer.File) {
    return this.service.scan(requireFamily(user), user.id, file);
  }

  @Get('history')
  history(@CurrentUser() user: any) {
    return this.service.history(requireFamily(user));
  }

  @Delete(':id')
  remove(@CurrentUser() user: any, @Param('id', ParseIntPipe) id: number) {
    return this.service.remove(requireFamily(user), id);
  }

  @Delete()
  clear(@CurrentUser() user: any) {
    return this.service.clear(requireFamily(user));
  }
}

@Module({
  controllers: [ScanController],
  providers: [ScanService, AiService],
})
export class ScanModule {}
