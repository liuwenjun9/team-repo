<template>
  <div v-if="recipe" class="page">
    <div class="back" @click="$router.back()">
      <el-icon><ArrowLeft /></el-icon> 返回食谱
    </div>

    <section class="hero card">
      <div class="hero-cover" :style="{ background: coverBg }">
        <span class="hero-emoji">{{ emoji }}</span>
      </div>
      <div class="hero-info">
        <div class="hero-tags">
          <span class="pill">{{ recipe.cuisine }}</span>
          <span class="pill gray">{{ recipe.difficulty }}</span>
          <span class="pill gray">{{ recipe.servings }} 人份</span>
        </div>
        <h1>{{ recipe.name }}</h1>
        <p class="desc">{{ recipe.description }}</p>
        <div class="hero-meta">
          <span>⏱ {{ recipe.minutes }} 分钟</span>
          <span>🔥 {{ recipe.match.haveCount }}/{{ recipe.match.totalCount }} 样主料</span>
          <span v-if="recipe.match.expiringUsed.length" class="expiring-hint">
            ⏰ 用掉临期：{{ recipe.match.expiringUsed.join('、') }}
          </span>
        </div>
        <div class="hero-actions">
          <el-button type="primary" round size="large" @click="openCook">
            <el-icon><Dish /></el-icon> 开始烹饪
          </el-button>
          <el-button round size="large" :loading="adding" @click="addMissing">
            <el-icon><ShoppingCart /></el-icon> 缺料加入采购清单
          </el-button>
        </div>
      </div>
    </section>

    <div v-if="lastCookingId" class="cooked-bar card">
      <span>✅ 已按实际用量扣减库存，冰箱已更新。</span>
      <div>
        <el-button text type="primary" @click="$router.push('/inventory')">查看冰箱</el-button>
        <el-button text type="warning" :loading="undoing" @click="undoCook">撤销扣减</el-button>
      </div>
    </div>

    <div class="detail-grid">
      <section class="card block">
        <div class="section-title">
          <span>🥕 所需食材</span>
          <small>{{ recipe.servings }} 人份用量</small>
        </div>
        <div class="ing-list">
          <div v-for="item in recipe.items" :key="item.ingredientId" class="ing-row">
            <div class="ing-icon">{{ item.icon }}</div>
            <div class="ing-info">
              <div class="ing-name">{{ item.name }}</div>
              <div class="ing-need">需要 {{ item.amount }}{{ item.unit }}</div>
            </div>
            <div class="ing-status">
              <span v-if="item.seasoning" class="pill gray">常备调料</span>
              <span v-else-if="item.enough" class="pill">库存充足</span>
              <span v-else class="pill warn">缺 {{ item.missingAmount }}{{ item.unit }}</span>
              <div class="ing-stock">{{ item.seasoning ? '按口味添加' : `现有 ${item.available}${item.unit}` }}</div>
            </div>
          </div>
        </div>
        <div v-if="recipe.match.missing.length" class="missing-box">
          还差 {{ recipe.match.missing.map((m: any) => m.name).join('、') }}，可以一键加入采购清单。
        </div>
      </section>

      <section class="card block">
        <div class="section-title">
          <span>👩‍🍳 烹饪步骤</span>
          <div class="steps-head">
            <small v-if="stepsProvider">{{ stepsProvider === 'ai' ? 'AI 生成' : '本地做法' }}</small>
            <el-button text type="primary" :loading="generatingSteps" @click="generateSteps">AI 生成做法</el-button>
          </div>
        </div>
        <div class="steps">
          <div v-for="step in recipe.steps" :key="step.id" class="step">
            <div class="step-no">{{ step.stepNo }}</div>
            <div class="step-content">{{ step.content }}</div>
          </div>
        </div>
      </section>
    </div>

    <el-dialog v-model="cookVisible" title="确认本次用量" width="520px">
      <div class="cook-head">
        <div>
          <div class="cook-name">{{ recipe.name }}</div>
          <div class="muted">按实际用量扣减库存，做完后冰箱会自动更新</div>
        </div>
        <div class="servings">
          <span>人份</span>
          <el-input-number v-model="servings" :min="1" :max="10" size="small" @change="resetUsage" />
        </div>
      </div>

      <el-alert v-if="notEnough.length" type="warning" :closable="false" show-icon class="cook-alert"
        :title="`以下食材库存不足：${notEnough.map((i: any) => i.name).join('、')}`"
        description="可以先去采购，或者手动调小用量。" />

      <div class="usage-list">
        <div v-for="row in usage" :key="row.ingredientId" class="usage-row">
          <span class="usage-name">{{ row.name }}</span>
          <el-input-number v-model="row.quantity" :min="0" :precision="2" size="small" controls-position="right" class="usage-qty" />
          <span class="usage-unit">{{ row.unit }}</span>
          <span class="usage-stock" :class="{ low: row.quantity > row.available }">
            现有 {{ row.available }}{{ row.unit }}
          </span>
        </div>
      </div>

      <template #footer>
        <el-button @click="cookVisible = false">取消</el-button>
        <el-button type="primary" :loading="cooking" :disabled="!!notEnough.length" @click="doCook">
          确认完成烹饪
        </el-button>
      </template>
    </el-dialog>
  </div>

  <div v-else class="page">
    <el-skeleton :rows="8" animated />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { ArrowLeft, Dish, ShoppingCart } from '@element-plus/icons-vue';
import { recipeApi, shoppingApi, agentApi } from '../api';

const route = useRoute();
const recipe = ref<any>(null);
const cookVisible = ref(false);
const cooking = ref(false);
const adding = ref(false);
const undoing = ref(false);
const generatingSteps = ref(false);
const stepsProvider = ref('');
const servings = ref(2);
const usage = ref<any[]>([]);
const lastCookingId = ref<number | null>(null);

const emojis = ['🍳', '🥘', '🍲', '🥗', '🍜', '🥩', '🍚', '🐟'];
const emoji = computed(() => emojis[(recipe.value?.id || 0) % emojis.length]);
const coverBg = computed(() => {
  const c = recipe.value?.cover || '#3a86c8';
  return `radial-gradient(circle at 70% 20%, ${c}cc, ${c})`;
});

const notEnough = computed(() => usage.value.filter((u) => u.quantity > u.available));

async function load() {
  recipe.value = (await recipeApi.detail(Number(route.params.id))) as any;
  servings.value = recipe.value.servings;
  resetUsage();
}

function resetUsage() {
  if (!recipe.value) return;
  const scale = servings.value / recipe.value.servings;
  usage.value = recipe.value.items
    .filter((i: any) => !i.seasoning && !i.optional)
    .map((i: any) => ({
      ingredientId: i.ingredientId,
      name: i.name,
      unit: i.unit,
      available: i.available,
      quantity: Number((i.amount * scale).toFixed(2)),
    }));
}

function openCook() {
  resetUsage();
  cookVisible.value = true;
}

async function doCook() {
  cooking.value = true;
  try {
    const res: any = await recipeApi.cook(recipe.value.id, { servings: servings.value, usage: usage.value });
    lastCookingId.value = res.cookingId;
    cookVisible.value = false;
    ElMessage.success('烹饪完成，库存已更新');
    await load();
  } finally {
    cooking.value = false;
  }
}

async function undoCook() {
  if (!lastCookingId.value) return;
  undoing.value = true;
  try {
    await recipeApi.undo(lastCookingId.value);
    lastCookingId.value = null;
    ElMessage.success('已撤销扣减，库存已恢复');
    await load();
  } finally {
    undoing.value = false;
  }
}

async function addMissing() {
  adding.value = true;
  try {
    const res: any = await shoppingApi.fromRecipe({ recipeId: recipe.value.id, servings: servings.value });
    if (res.added) ElMessage.success(`已加入 ${res.added} 样缺料`);
    else ElMessage.info('食材齐全，不需要采购');
  } finally {
    adding.value = false;
  }
}

async function generateSteps() {
  generatingSteps.value = true;
  try {
    const res: any = await agentApi.steps(recipe.value.id);
    if (res.steps?.length) {
      recipe.value.steps = res.steps;
      stepsProvider.value = res.provider;
      ElMessage.success(res.provider === 'ai' ? 'AI 已生成做法' : '已使用本地做法');
    }
  } finally {
    generatingSteps.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.back {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--muted);
  font-size: 13px;
  cursor: pointer;
  margin-bottom: 14px;
}

.hero {
  display: flex;
  gap: 24px;
  padding: 20px;
  margin-bottom: 16px;
}

.hero-cover {
  width: 190px;
  height: 190px;
  border-radius: 18px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.hero-emoji {
  font-size: 76px;
  filter: drop-shadow(0 10px 20px rgba(0, 0, 0, 0.15));
}

.hero-info {
  flex: 1;
  min-width: 0;
}

.hero-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.hero-info h1 {
  font-size: 30px;
  margin: 10px 0 6px;
}

.desc {
  color: var(--muted);
  font-size: 14px;
  margin: 0 0 12px;
}

.hero-meta {
  display: flex;
  gap: 16px;
  font-size: 13px;
  color: #4b5563;
  flex-wrap: wrap;
}

.expiring-hint {
  color: #b45309;
}

.hero-actions {
  display: flex;
  gap: 10px;
  margin-top: 18px;
  flex-wrap: wrap;
}

.cooked-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 18px;
  margin-bottom: 16px;
  background: #f0fbf4;
  border-color: #cfe2f5;
  font-size: 13px;
  color: var(--brand-dark);
  gap: 10px;
  flex-wrap: wrap;
}

.detail-grid {
  display: grid;
  grid-template-columns: 1fr 1.1fr;
  gap: 16px;
  align-items: start;
}

.block {
  padding: 20px 22px;
}

.ing-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 0;
  border-bottom: 1px dashed var(--border);
}

.ing-row:last-child {
  border-bottom: none;
}

.ing-icon {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: #f4f9fe;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 19px;
}

.ing-info {
  flex: 1;
}

.ing-name {
  font-size: 14px;
  font-weight: 600;
}

.ing-need {
  font-size: 12px;
  color: var(--muted);
  margin-top: 2px;
}

.ing-status {
  text-align: right;
}

.ing-stock {
  font-size: 11px;
  color: #9ca3af;
  margin-top: 3px;
}

.missing-box {
  margin-top: 14px;
  padding: 10px 12px;
  border-radius: 10px;
  background: #fff8ec;
  color: #b45309;
  font-size: 12px;
}

.steps {
  display: flex;
  flex-direction: column;
}

.steps-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.step {
  display: flex;
  gap: 12px;
  padding: 10px 0;
  position: relative;
}

.step:not(:last-child)::before {
  content: '';
  position: absolute;
  left: 14px;
  top: 42px;
  bottom: -2px;
  width: 2px;
  background: #e5eefa;
}

.step-no {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: var(--brand-light);
  color: var(--brand-dark);
  font-size: 13px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  z-index: 1;
}

.step-content {
  font-size: 14px;
  line-height: 1.7;
  color: #374151;
  padding-top: 4px;
}

.cook-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.cook-name {
  font-weight: 700;
  font-size: 16px;
}

.servings {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--muted);
}

.cook-alert {
  margin-bottom: 12px;
}

.usage-list {
  display: flex;
  flex-direction: column;
}

.usage-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
  border-bottom: 1px dashed var(--border);
}

.usage-row:last-child {
  border-bottom: none;
}

.usage-name {
  flex: 1;
  font-size: 13px;
}

.usage-qty {
  width: 110px;
}

.usage-unit {
  width: 32px;
  font-size: 12px;
  color: var(--muted);
}

.usage-stock {
  width: 100px;
  text-align: right;
  font-size: 11px;
  color: #9ca3af;
}

.usage-stock.low {
  color: #dc2626;
}

@media (max-width: 900px) {
  .hero {
    flex-direction: column;
    gap: 14px;
  }

  .hero-cover {
    width: 100%;
    height: 160px;
  }

  .hero-emoji {
    font-size: 60px;
  }

  .hero-info h1 {
    font-size: 24px;
  }

  .detail-grid {
    grid-template-columns: 1fr;
  }

  .hero-actions .el-button {
    flex: 1;
  }

  .usage-row {
    flex-wrap: wrap;
  }

  .usage-name {
    width: 100%;
  }

  .usage-stock {
    width: auto;
  }
}
</style>
