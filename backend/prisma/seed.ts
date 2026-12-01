import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const HOUSEHOLD_ID = 1;

const ingredients = [
  // 蔬菜
  ['西红柿', '蔬菜', '个', 7, 60, 5, '番茄,tomato', '🍅'],
  ['西兰花', '蔬菜', '颗', 5, 60, 3, 'broccoli', '🥦'],
  ['青椒', '蔬菜', '个', 7, 60, 5, '柿子椒', '🫑'],
  ['土豆', '蔬菜', '个', 15, 90, 20, '马铃薯', '🥔'],
  ['黄瓜', '蔬菜', '根', 5, 30, 3, '', '🥒'],
  ['生菜', '蔬菜', '颗', 3, 20, 2, '莴苣', '🥬'],
  ['菠菜', '蔬菜', '把', 3, 30, 2, '', '🥬'],
  ['胡萝卜', '蔬菜', '根', 14, 90, 10, '', '🥕'],
  ['洋葱', '蔬菜', '个', 14, 90, 20, '', '🧅'],
  ['大蒜', '蔬菜', '头', 30, 120, 30, '蒜', '🧄'],
  ['生姜', '蔬菜', '块', 20, 120, 20, '姜', '🫚'],
  ['香菇', '蔬菜', '克', 5, 60, 3, '', '🍄'],
  ['茄子', '蔬菜', '个', 5, 60, 3, '', '🍆'],
  ['白菜', '蔬菜', '颗', 7, 60, 5, '大白菜', '🥬'],
  ['芹菜', '蔬菜', '把', 7, 60, 5, '', '🌿'],
  ['玉米', '蔬菜', '根', 5, 90, 5, '', '🌽'],
  ['南瓜', '蔬菜', '个', 14, 90, 20, '', '🎃'],
  ['豆角', '蔬菜', '把', 5, 60, 3, '豇豆', '🫛'],
  ['莲藕', '蔬菜', '节', 7, 60, 5, '', '🪷'],
  ['冬瓜', '蔬菜', '块', 7, 60, 5, '', '🥒'],
  // 肉蛋
  ['鸡蛋', '蛋奶', '个', 30, 120, 15, '蛋', '🥚'],
  ['鸡胸肉', '肉类', '克', 3, 90, 1, '', '🍗'],
  ['猪五花', '肉类', '克', 3, 90, 1, '五花肉', '🥓'],
  ['牛腩', '肉类', '克', 3, 90, 1, '牛肉', '🥩'],
  ['猪排骨', '肉类', '克', 3, 90, 1, '排骨', '🍖'],
  ['鸡翅', '肉类', '个', 3, 90, 1, '', '🍗'],
  ['羊肉', '肉类', '克', 3, 90, 1, '', '🍖'],
  // 水产
  ['虾', '水产', '克', 2, 90, 1, '虾仁,基围虾', '🦐'],
  ['鱼', '水产', '条', 2, 90, 1, '鲈鱼,鲫鱼', '🐟'],
  ['带鱼', '水产', '克', 2, 90, 1, '', '🐟'],
  // 蛋奶豆
  ['牛奶', '蛋奶', '盒', 7, 30, 1, '', '🥛'],
  ['酸奶', '蛋奶', '盒', 14, 30, 1, '', '🥛'],
  ['豆腐', '蛋奶', '克', 3, 30, 1, '嫩豆腐,老豆腐', '🧊'],
  // 主食
  ['大米', '主食', '千克', 180, 365, 180, '米', '🍚'],
  ['面条', '主食', '袋', 30, 120, 60, '挂面', '🍜'],
  ['面粉', '主食', '千克', 90, 180, 90, '', '🌾'],
  ['馒头', '主食', '个', 3, 30, 2, '', '🍞'],
  ['面包', '主食', '袋', 5, 30, 3, '', '🍞'],
  // 调料
  ['食用油', '调料', '瓶', 180, 365, 180, '油', '🫒'],
  ['生抽', '调料', '瓶', 180, 365, 180, '酱油', '🧂'],
  ['老抽', '调料', '瓶', 180, 365, 180, '', '🧂'],
  ['盐', '调料', '袋', 365, 730, 365, '食盐', '🧂'],
  ['白糖', '调料', '袋', 365, 730, 365, '糖', '🍬'],
  ['醋', '调料', '瓶', 365, 730, 365, '陈醋,香醋', '🧂'],
  ['料酒', '调料', '瓶', 365, 730, 365, '', '🍶'],
  ['蚝油', '调料', '瓶', 180, 365, 180, '', '🦪'],
  ['淀粉', '调料', '袋', 365, 730, 365, '生粉', '🌾'],
  ['胡椒粉', '调料', '瓶', 365, 730, 365, '', '🧂'],
  ['辣椒', '调料', '袋', 180, 365, 180, '干辣椒', '🌶️'],
  ['香油', '调料', '瓶', 180, 365, 180, '芝麻油', '🫗'],
  // 水果
  ['苹果', '水果', '个', 14, 60, 7, '', '🍎'],
  ['香蕉', '水果', '根', 5, 30, 3, '', '🍌'],
  ['橙子', '水果', '个', 14, 60, 7, '', '🍊'],
  ['西瓜', '水果', '个', 5, 30, 3, '', '🍉'],
  ['葡萄', '水果', '串', 5, 30, 2, '', '🍇'],
  // 其他
  ['速冻水饺', '其他', '袋', 180, 365, 1, '水饺', '🥟'],
  ['可乐', '其他', '瓶', 180, 365, 180, '', '🥤'],
  ['紫菜', '其他', '克', 180, 365, 180, '', '🌿'],
  ['木耳', '其他', '克', 180, 365, 180, '黑木耳', '🍄'],
];

type RecipeSeed = {
  name: string;
  cover: string;
  cuisine: string;
  mealType: string;
  minutes: number;
  difficulty: string;
  servings: number;
  tags: string;
  description: string;
  items: [string, number, string][];
  steps: string[];
};

const recipes: RecipeSeed[] = [
  {
    name: '西红柿炒鸡蛋',
    cover: '#f97316',
    cuisine: '家常菜', mealType: 'dinner', minutes: 15, difficulty: '简单', servings: 2,
    tags: '下饭,快手,经典',
    description: '酸甜开胃的国民家常菜，十分钟就能端上桌。',
    items: [['西红柿', 2, '个'], ['鸡蛋', 3, '个'], ['食用油', 15, '毫升'], ['盐', 2, '克'], ['白糖', 3, '克']],
    steps: ['西红柿切块，鸡蛋打散加少许盐。', '热锅倒油，倒入蛋液炒至凝固后盛出。', '锅中留底油，下西红柿炒出汁水。', '倒回鸡蛋，加盐和白糖翻炒均匀即可。'],
  },
  {
    name: '蒜蓉西兰花',
    cover: '#22c55e',
    cuisine: '家常菜', mealType: 'dinner', minutes: 12, difficulty: '简单', servings: 2,
    tags: '清淡,低脂,蔬菜',
    description: '清爽解腻，保留西兰花的脆嫩口感。',
    items: [['西兰花', 1, '颗'], ['大蒜', 4, '瓣'], ['食用油', 10, '毫升'], ['盐', 2, '克']],
    steps: ['西兰花掰成小朵，用盐水浸泡后洗净。', '水开后焯烫 1 分钟捞出过凉水。', '蒜切末，热锅下油爆香蒜末。', '倒入西兰花大火翻炒，加盐调味。'],
  },
  {
    name: '青椒土豆丝',
    cover: '#84cc16',
    cuisine: '家常菜', mealType: 'dinner', minutes: 15, difficulty: '简单', servings: 2,
    tags: '下饭,素菜',
    description: '酸辣脆爽，最容易光盘的一道素菜。',
    items: [['青椒', 2, '个'], ['土豆', 2, '个'], ['大蒜', 2, '瓣'], ['食用油', 10, '毫升'], ['醋', 5, '毫升'], ['盐', 2, '克']],
    steps: ['土豆切细丝，清水冲洗去淀粉。', '青椒切丝，蒜切末。', '热锅下油爆香蒜末，倒入土豆丝大火翻炒。', '加青椒丝、盐和醋，翻炒均匀出锅。'],
  },
  {
    name: '青椒鸡胸肉',
    cover: '#65a30d',
    cuisine: '家常菜', mealType: 'dinner', minutes: 20, difficulty: '中等', servings: 2,
    tags: '高蛋白,低脂,下饭',
    description: '鸡胸肉嫩滑不柴，配青椒非常下饭。',
    items: [['青椒', 2, '个'], ['鸡胸肉', 200, '克'], ['大蒜', 2, '瓣'], ['生抽', 10, '毫升'], ['食用油', 10, '毫升']],
    steps: ['鸡胸肉切片，用生抽和少许淀粉抓匀腌制 10 分钟。', '青椒切块，蒜切片。', '热锅下油，鸡肉滑炒至变色盛出。', '下青椒炒断生，倒回鸡肉翻炒调味。'],
  },
  {
    name: '土豆炖牛肉',
    cover: '#b45309',
    cuisine: '家常菜', mealType: 'dinner', minutes: 70, difficulty: '中等', servings: 3,
    tags: '炖菜,硬菜,暖胃',
    description: '牛肉软烂、土豆入味，适合周末慢慢炖。',
    items: [['土豆', 3, '个'], ['牛腩', 400, '克'], ['胡萝卜', 1, '根'], ['洋葱', 1, '个'], ['生抽', 15, '毫升'], ['盐', 3, '克']],
    steps: ['牛腩切块冷水下锅焯水，撇去浮沫。', '土豆、胡萝卜、洋葱切块。', '锅中下油炒香洋葱，加入牛腩和生抽。', '加热水没过食材，小火炖 40 分钟。', '加入土豆和胡萝卜，再炖 20 分钟，加盐调味。'],
  },
  {
    name: '可乐鸡翅',
    cover: '#7c2d12',
    cuisine: '家常菜', mealType: 'dinner', minutes: 30, difficulty: '简单', servings: 2,
    tags: '甜口,孩子爱吃,硬菜',
    description: '零失败甜咸口，收汁后油亮诱人。',
    items: [['鸡翅', 8, '个'], ['可乐', 330, '毫升'], ['生抽', 15, '毫升'], ['生姜', 3, '片'], ['料酒', 10, '毫升']],
    steps: ['鸡翅两面划刀，冷水下锅加姜片和料酒焯水。', '锅中少油，鸡翅煎至两面金黄。', '倒入可乐和生抽，没过鸡翅。', '中小火炖 15 分钟，大火收汁即可。'],
  },
  {
    name: '蛋炒饭',
    cover: '#facc15',
    cuisine: '家常菜', mealType: 'lunch', minutes: 10, difficulty: '简单', servings: 1,
    tags: '快手,主食,一人食',
    description: '隔夜饭的最佳归宿，一个人也能好好吃饭。',
    items: [['鸡蛋', 2, '个'], ['大米', 0.3, '千克'], ['胡萝卜', 1, '根'], ['食用油', 10, '毫升'], ['盐', 2, '克']],
    steps: ['鸡蛋打散，胡萝卜切小丁。', '热锅下油，炒散鸡蛋盛出。', '下米饭炒散，加入胡萝卜丁。', '倒回鸡蛋，加盐翻炒均匀。'],
  },
  {
    name: '紫菜蛋花汤',
    cover: '#0f766e',
    cuisine: '家常菜', mealType: 'dinner', minutes: 8, difficulty: '简单', servings: 2,
    tags: '汤,快手,清淡',
    description: '五分钟就能喝上的暖胃汤。',
    items: [['紫菜', 10, '克'], ['鸡蛋', 2, '个'], ['盐', 2, '克'], ['香油', 2, '毫升']],
    steps: ['锅中烧开水，放入撕碎的紫菜。', '鸡蛋打散，沿锅边缓缓倒入。', '加盐和香油，关火即可。'],
  },
  {
    name: '香菇滑鸡',
    cover: '#78350f',
    cuisine: '粤菜', mealType: 'dinner', minutes: 25, difficulty: '中等', servings: 2,
    tags: '鲜香,下饭,蒸菜',
    description: '香菇的鲜和鸡肉的嫩，简单蒸一蒸就好。',
    items: [['香菇', 100, '克'], ['鸡胸肉', 250, '克'], ['生姜', 3, '片'], ['生抽', 10, '毫升'], ['淀粉', 5, '克']],
    steps: ['鸡胸肉切块，加生抽、淀粉和姜片腌制。', '香菇切片铺在盘底。', '铺上鸡肉，水开后蒸 15 分钟。', '出锅撒葱花即可。'],
  },
  {
    name: '凉拌黄瓜',
    cover: '#16a34a',
    cuisine: '家常菜', mealType: 'lunch', minutes: 8, difficulty: '简单', servings: 2,
    tags: '凉菜,解腻,快手',
    description: '拍一拍、拌一拌，夏天最省事的一道菜。',
    items: [['黄瓜', 2, '根'], ['大蒜', 3, '瓣'], ['醋', 10, '毫升'], ['生抽', 5, '毫升'], ['盐', 2, '克']],
    steps: ['黄瓜拍裂切段。', '蒜切末，加醋、生抽和盐调成料汁。', '淋在黄瓜上拌匀，冷藏 5 分钟更爽口。'],
  },
  {
    name: '番茄牛腩',
    cover: '#dc2626',
    cuisine: '家常菜', mealType: 'dinner', minutes: 80, difficulty: '中等', servings: 3,
    tags: '炖菜,酸甜,硬菜',
    description: '番茄炖到融化，汤汁拌饭一绝。',
    items: [['西红柿', 3, '个'], ['牛腩', 400, '克'], ['洋葱', 1, '个'], ['生姜', 3, '片'], ['盐', 3, '克']],
    steps: ['牛腩焯水后洗净。', '番茄切块，洋葱切丝。', '炒香洋葱和番茄，加入牛腩。', '加热水炖 50 分钟，最后加盐调味。'],
  },
  {
    name: '清炒时蔬',
    cover: '#4d7c0f',
    cuisine: '家常菜', mealType: 'dinner', minutes: 8, difficulty: '简单', servings: 2,
    tags: '清淡,蔬菜,低脂',
    description: '冰箱里有什么绿叶菜都能做。',
    items: [['生菜', 300, '克'], ['大蒜', 2, '瓣'], ['食用油', 10, '毫升'], ['盐', 2, '克']],
    steps: ['生菜洗净沥干，蒜切末。', '热锅下油爆香蒜末。', '下生菜大火快炒，加盐出锅。'],
  },
  {
    name: '家常豆腐',
    cover: '#a16207',
    cuisine: '家常菜', mealType: 'dinner', minutes: 20, difficulty: '中等', servings: 2,
    tags: '下饭,素菜,高蛋白',
    description: '外焦里嫩，酱汁浓郁。',
    items: [['豆腐', 300, '克'], ['青椒', 1, '个'], ['生抽', 10, '毫升'], ['食用油', 10, '毫升']],
    steps: ['豆腐切厚片，青椒切块。', '平底锅少油，把豆腐煎至两面金黄。', '下青椒翻炒，加入生抽和少许水。', '收汁后出锅。'],
  },
  {
    name: '虾仁炒蛋',
    cover: '#ea580c',
    cuisine: '家常菜', mealType: 'dinner', minutes: 12, difficulty: '简单', servings: 2,
    tags: '高蛋白,快手,鲜香',
    description: '虾仁弹牙、鸡蛋嫩滑，营养又下饭。',
    items: [['虾', 200, '克'], ['鸡蛋', 3, '个'], ['盐', 2, '克'], ['食用油', 10, '毫升']],
    steps: ['虾去壳去虾线，鸡蛋打散。', '热锅下油，虾仁炒至变色。', '倒入蛋液，轻轻推动至凝固。', '加盐调味即可。'],
  },
];

function daysFromNow(days: number) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d;
}

async function main() {
  const zoneByCategory: Record<string, string> = {
    蔬菜: '蔬果区',
    水果: '蔬果区',
    肉类: '肉蛋奶区',
    水产: '肉蛋奶区',
    蛋奶: '肉蛋奶区',
    主食: '粮油调味区',
    调料: '粮油调味区',
    其他: '其他',
  };
  const staples = new Set([
    '大米', '面条', '面粉', '馒头', '面包',
    '食用油', '生抽', '老抽', '盐', '白糖', '醋', '料酒', '蚝油', '淀粉',
    '牛奶', '鸡蛋', '酸奶',
  ]);

  for (const [name, category, unit, shelfLife, , , aliases, icon] of ingredients as any[]) {
    const supermarketZone = zoneByCategory[category] || '其他';
    const isStaple = staples.has(name);
    await prisma.ingredient.upsert({
      where: { name },
      update: {
        category, defaultUnit: unit, shelfLife,
        aliases, icon, supermarketZone, isStaple,
      },
      create: {
        name, category, defaultUnit: unit, shelfLife,
        aliases, icon, supermarketZone, isStaple,
      },
    });
  }

  const allIngredients = await prisma.ingredient.findMany();
  const ingMap = new Map(allIngredients.map((i) => [i.name, i]));

  for (const r of recipes) {
    const recipe = await prisma.recipe.upsert({
      where: { name: r.name },
      update: {
        cover: r.cover, cuisine: r.cuisine, mealType: r.mealType, minutes: r.minutes,
        difficulty: r.difficulty, servings: r.servings, tags: r.tags, description: r.description,
      },
      create: {
        name: r.name, cover: r.cover, cuisine: r.cuisine, mealType: r.mealType, minutes: r.minutes,
        difficulty: r.difficulty, servings: r.servings, tags: r.tags, description: r.description,
      },
    });

    await prisma.recipeIngredient.deleteMany({ where: { recipeId: recipe.id } });
    await prisma.recipeStep.deleteMany({ where: { recipeId: recipe.id } });

    for (const [name, amount, unit] of r.items) {
      const ing = ingMap.get(name);
      if (!ing) continue;
      await prisma.recipeIngredient.create({
        data: { recipeId: recipe.id, ingredientId: ing.id, amount, unit },
      });
    }
    let stepNo = 1;
    for (const content of r.steps) {
      await prisma.recipeStep.create({ data: { recipeId: recipe.id, stepNo: stepNo++, content } });
    }
  }

  const inventoryCount = await prisma.inventory.count({ where: { familyId: HOUSEHOLD_ID } });
  if (inventoryCount === 0) {
    const demoItems: [string, number, string, string, number, number][] = [
      ['西红柿', 3, '个', '冷藏', 2, 6],
      ['鸡蛋', 10, '个', '冷藏', 12, 10],
      ['西兰花', 1, '颗', '冷藏', 3, 5],
      ['青椒', 3, '个', '冷藏', 6, 4],
      ['土豆', 4, '个', '常温', 20, 5],
      ['鸡胸肉', 400, '克', '冷冻', 30, 18],
      ['牛奶', 1, '盒', '冷藏', 5, 12],
      ['大米', 5, '千克', '常温', 180, 30],
      ['大蒜', 1, '头', '常温', 30, 3],
      ['食用油', 1, '瓶', '常温', 300, 25],
      ['牛腩', 500, '克', '冷冻', 60, 45],
      ['黄瓜', 2, '根', '冷藏', 4, 4],
    ];
    for (const [name, quantity, unit, location, days, price] of demoItems) {
      const ing = ingMap.get(name);
      if (!ing) continue;
      await prisma.inventory.create({
        data: {
          familyId: HOUSEHOLD_ID, ingredientId: ing.id, quantity, unit, location,
          expireDate: daysFromNow(days), price, source: 'manual',
        },
      });
    }
    const milk = ingMap.get('牛奶');
    const noodle = ingMap.get('面条');
    if (milk) {
      await prisma.shoppingItem.create({
        data: { familyId: HOUSEHOLD_ID, ingredientId: milk.id, name: '牛奶', quantity: 2, unit: '盒', source: 'manual' },
      });
    }
    if (noodle) {
      await prisma.shoppingItem.create({
        data: { familyId: HOUSEHOLD_ID, ingredientId: noodle.id, name: '面条', quantity: 2, unit: '袋', source: 'manual' },
      });
    }
  }

  console.log('✅ 种子数据完成');
  console.log('   单机版，无需登录，直接打开首页即可');
  await prisma.preference.upsert({
    where: { familyId: HOUSEHOLD_ID },
    update: {},
    create: { familyId: HOUSEHOLD_ID, dislikes: '', tastes: '' },
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
