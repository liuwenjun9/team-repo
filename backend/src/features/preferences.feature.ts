import { Body, Controller, Get, Injectable, Module, Patch, UseGuards } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthGuard, CurrentUser, requireFamily } from '../common/auth';

function splitList(value: string) {
  return String(value || '')
    .split(/[,，、;；\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

@Injectable()
export class PreferencesService {
  constructor(private prisma: PrismaService) {}

  async get(familyId: number) {
    let row = await this.prisma.preference.findUnique({ where: { familyId } });
    if (!row) {
      row = await this.prisma.preference.create({ data: { familyId, dislikes: '', tastes: '' } });
    }
    return {
      ...row,
      dislikesList: splitList(row.dislikes),
      tastesList: splitList(row.tastes),
    };
  }

  async update(familyId: number, body: any) {
    const dislikes = Array.isArray(body.dislikes) ? body.dislikes.join(',') : String(body.dislikes ?? '');
    const tastes = Array.isArray(body.tastes) ? body.tastes.join(',') : String(body.tastes ?? '');
    await this.prisma.preference.upsert({
      where: { familyId },
      update: { dislikes: splitList(dislikes).join(','), tastes: splitList(tastes).join(',') },
      create: { familyId, dislikes: splitList(dislikes).join(','), tastes: splitList(tastes).join(',') },
    });
    return this.get(familyId);
  }
}

@UseGuards(AuthGuard)
@Controller('preferences')
export class PreferencesController {
  constructor(private service: PreferencesService) {}

  @Get()
  get(@CurrentUser() user: any) {
    return this.service.get(requireFamily(user));
  }

  @Patch()
  update(@CurrentUser() user: any, @Body() body: any) {
    return this.service.update(requireFamily(user), body);
  }
}

@Module({
  controllers: [PreferencesController],
  providers: [PreferencesService],
  exports: [PreferencesService],
})
export class PreferencesModule {}
