import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { IngredientModule } from './features/ingredient.feature';
import { InventoryModule } from './features/inventory.feature';
import { RecipeModule } from './features/recipe.feature';
import { ShoppingModule } from './features/shopping.feature';
import { StatsModule } from './features/stats.feature';
import { ScanModule } from './features/scan.feature';
import { PreferencesModule } from './features/preferences.feature';
import { MenuModule } from './features/menu.feature';
import { AgentModule } from './features/agent.feature';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    IngredientModule,
    InventoryModule,
    RecipeModule,
    ShoppingModule,
    StatsModule,
    ScanModule,
    PreferencesModule,
    MenuModule,
    AgentModule,
  ],
})
export class AppModule {}
