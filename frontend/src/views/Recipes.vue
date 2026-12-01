<template>
  <div class="page">
    <div class="page-header">
      <div>
        <h1 class="page-title">菜单编排</h1>
        <!-- <p class="page-subtitle">告诉 AI 时间、口味或想清掉的食材，按库存和保质期排出菜单，三个硬条件逐条校验。</p> -->
      </div>
      <div class="header-actions">
        <el-button round :loading="loading" @click="load">
          <el-icon>
            <Refresh />
          </el-icon> 刷新
        </el-button>
        <el-button type="primary" round :loading="generating" @click="generateShopping">
          <el-icon>
            <ShoppingCart />
          </el-icon> 生成购物清单
        </el-button>
      </div>
    </div>

    <section class="card pref-bar">
      <div class="pref-left">
        <span class="pref-title">⚠️忌口</span>
        <template v-if="preferences?.dislikesList?.length || preferences?.tastesList?.length">
          <span v-for="d in preferences.dislikesList" :key="'d' + d" class="pill danger removable-pill">
            {{ d }}
            <button class="pill-remove" type="button" :disabled="removingDislike === d" :title="`删除忌口 ${d}`"
              :aria-label="`删除忌口 ${d}`" @click.stop="removeDislike(d)">×</button>
          </span>
          <span v-for="t in preferences.tastesList" :key="'t' + t" class="pill removable-pill">
            {{ t }}
            <button class="pill-remove" type="button" :disabled="removingTaste === t" :title="`删除口味 ${t}`"
              :aria-label="`删除口味 ${t}`" @click.stop="removeTaste(t)">×</button>
          </span>
        </template>
        <span v-else class="muted small">还没有忌口设置，菜单会使用全部菜谱</span>
      </div>
      <div class="pref-input">
        <el-input v-model="prefText" placeholder="直接输入忌口，例如：不要葱花" clearable @keyup.enter="savePreference" />
        <el-button class="clear-pref-btn" type="danger" plain round :loading="clearingPref" :disabled="!hasPreferences"
          @click="clearPreferences">一键删除</el-button>
        <el-button type="primary" round :loading="savingPref" @click="savePreference">记住</el-button>
      </div>
    </section>

    <!-- <div class="menu-summary card">
      <div class="summary-text">
        <div class="summary-title">📋菜单排序方式</div>
        <div>{{ plan?.summary || '正在读取库存并排菜单…' }}</div>
        <div v-if="plan?.constraints?.length" class="constraint-row">
          <span v-for="c in plan.constraints" :key="c.key" class="semantic-chip" :class="{ bad: !c.ok }"
            :title="c.detail">
            {{ c.ok ? '✓' : '!' }} {{ c.label }}
          </span>
        </div>
      </div>
      <div class="summary-meta">
        <span class="pill">{{ plan?.days || 3 }} 天</span>
        <span class="pill gray">{{ mealCount }} 顿</span>
        <span v-if="plan?.options?.maxMinutesPerDay" class="pill warn">每天 ≤ {{ plan.options.maxMinutesPerDay }}
          分钟</span>
        <span v-if="plan?.options?.taste" class="pill">{{ plan.options.taste }}</span>
        <span v-if="plan?.generatedFor" class="pill gray">生成于 {{ plan.generatedFor }}</span>
      </div>
    </div> -->

    <div v-if="plan" class="menu-days">
      <section v-for="day in plan.daysPlan" :key="day.day" class="day-block">
        <div class="day-head">
          <div class="day-label">{{ day.label }}</div>
          <div class="day-date">{{ day.date }}</div>
        </div>
        <div class="meal-grid">
          <div v-for="meal in day.meals" :key="meal.mealType" class="meal-card card" :class="{ empty: meal.empty }"
            @click="openMeal(meal)">
            <div class="meal-top">
              <span class="meal-label">{{ meal.mealLabel }}</span>
              <span v-if="!meal.empty" class="meal-minutes">{{ meal.recipe.minutes }} 分钟</span>
            </div>
            <template v-if="!meal.empty">
              <div class="meal-main">
                <div class="meal-cover" :style="{ background: coverBg(meal.recipe) }">
                  {{ emojiOf(meal.recipe) }}
                </div>
                <div class="meal-info">
                  <div class="meal-name">{{ meal.recipe.name }}</div>
                  <div class="meal-meta">
                    {{ meal.recipe.cuisine }} · {{ meal.recipe.difficulty }} · 已有 {{ meal.haveCount }}/{{
                      meal.totalCount }} 样
                  </div>
                </div>
              </div>
              <div class="meal-reason">{{ meal.reason }}</div>
              <div class="meal-tags">
                <span v-for="i in meal.expiringUsed" :key="'e' + i.name" class="pill danger tiny">
                  临期 {{ i.name }} {{ i.daysLeft }} 天
                </span>
                <span v-for="i in meal.missing" :key="'m' + i.name" class="pill warn tiny">
                  缺 {{ i.name }} {{ i.amount }}{{ i.unit }}
                </span>
              </div>
            </template>
            <div v-else class="empty-meal">{{ meal.reason }}</div>
          </div>
        </div>
      </section>
    </div>

    <el-empty v-else description="还没有排出菜单，先往冰箱里放点食材吧" />

    <section ref="libraryRef" class="card library-card" :class="{ expanded: showLibrary }">
      <div class="section-title">
        <span>📚 全部菜谱</span>
        <el-button text type="primary" @click="toggleLibrary">
          {{ showLibrary ? '收起' : '浏览全部菜谱' }}
        </el-button>
      </div>
      <template v-if="showLibrary">
        <div class="library-toolbar">
          <el-input v-model="keyword" placeholder="搜索菜名" clearable class="search" @input="loadLibrary">
            <template #prefix><el-icon>
                <Search />
              </el-icon></template>
          </el-input>
          <div class="meal-tabs">
            <button v-for="tab in mealTabs" :key="tab.value" class="chip" :class="{ active: libraryMeal === tab.value }"
              @click="changeLibraryMeal(tab.value)">
              {{ tab.label }}
            </button>
          </div>
        </div>
        <div class="recipe-grid">
          <div v-for="r in library" :key="r.id" class="recipe-card" @click="$router.push(`/recipes/${r.id}`)">
            <div class="library-cover" :style="{ background: coverBg(r) }">{{ emojiOf(r) }}</div>
            <div class="library-body">
              <div class="library-name">{{ r.name }}</div>
              <div class="library-meta">{{ r.minutes }} 分钟 · {{ r.difficulty }} · 已有 {{ r.match.haveCount }}/{{
                r.match.totalCount }} 样</div>
              <div class="library-reason">{{ r.match.reason }}</div>
            </div>
          </div>
        </div>
        <div v-if="!library.length" class="library-empty">没有符合条件的菜谱</div>
      </template>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Refresh, ShoppingCart, Search } from '@element-plus/icons-vue';
import { agentApi, menuApi, recipeApi, shoppingApi } from '../api';
import { agentBridge } from '../composables/agentBridge';

const router = useRouter();
const plan = ref<any>(null);
const preferences = ref<any>(null);
const loading = ref(false);
const generating = ref(false);
const savingPref = ref(false);
const removingDislike = ref('');
const removingTaste = ref('');
const clearingPref = ref(false);
const prefText = ref('');
const showLibrary = ref(false);
const library = ref<any[]>([]);
const keyword = ref('');
const libraryMeal = ref('');

const mealTabs = [
  { label: '全部', value: '' },
  { label: '早餐', value: 'breakfast' },
  { label: '午餐', value: 'lunch' },
  { label: '晚餐', value: 'dinner' },
];

const emojis = ['🍳', '🥘', '🍲', '🥗', '🍜', '🥩', '🍚', '🐟'];
const mealCount = computed(() =>
  (plan.value?.daysPlan || []).reduce((sum: number, d: any) => sum + d.meals.filter((m: any) => !m.empty).length, 0),
);

const hasPreferences = computed(
  () => (preferences.value?.dislikesList?.length || 0) + (preferences.value?.tastesList?.length || 0) > 0,
);

async function load() {
  loading.value = true;
  try {
    const [p, pref] = await Promise.all([menuApi.plan(3), agentApi.preferences()]);
    plan.value = p;
    preferences.value = pref;
  } finally {
    loading.value = false;
  }
}

function applyPlan(next: any) {
  if (next?.daysPlan) plan.value = next;
}

/** 领取全局智能体生成、尚未展示的菜单 */
function consumePendingPlan() {
  if (!agentBridge.pendingPlan.value) return;
  applyPlan(agentBridge.pendingPlan.value);
  agentBridge.pendingPlan.value = null;
}

watch(() => agentBridge.pendingPlan.value, consumePendingPlan);
watch(() => agentBridge.refreshTick.value, () => {
  refreshAfterAgent();
});

/** Agent 改了口偏好或库存后，刷新偏好，并用同一组约束重新排菜单。 */
async function refreshAfterAgent() {
  try {
    const options = plan.value?.options || {};
    const [pref, next]: any[] = await Promise.all([
      agentApi.preferences(),
      menuApi.plan(options.days || plan.value?.days || 3, {
        maxMinutes: options.maxMinutesPerDay || undefined,
        taste: options.taste || undefined,
      }),
    ]);
    preferences.value = pref;
    if (next?.daysPlan) plan.value = next;
  } catch {
    /* 拦截器已提示 */
  }
}

async function savePreference() {
  const text = prefText.value.trim();
  if (!text) return ElMessage.warning('先说说你不吃什么，或者喜欢的口味');
  savingPref.value = true;
  try {
    // 不做格式提取，用户输入什么就原样保存、原样展示，Agent 后续直接读取
    // 先取一次最新偏好，避免页面尚未加载完时提交导致已有忌口被覆盖
    const current: any = await agentApi.preferences();
    if ((current?.dislikesList || []).includes(text)) {
      prefText.value = '';
      return ElMessage.info('这条忌口已经记住了');
    }
    const nextDislikes = [...(current?.dislikesList || []), text];
    const nextTastes = current?.tastesList || [];
    preferences.value = await agentApi.updatePreferences({ dislikes: nextDislikes, tastes: nextTastes });
    prefText.value = '';
    ElMessage.success('已记住，下次排菜单会避开');
    await load();
  } finally {
    savingPref.value = false;
  }
}

async function removeDislike(name: string) {
  if (removingDislike.value) return;
  removingDislike.value = name;
  try {
    const nextDislikes = (preferences.value?.dislikesList || []).filter((d: string) => d !== name);
    const nextTastes = preferences.value?.tastesList || [];
    preferences.value = await agentApi.updatePreferences({ dislikes: nextDislikes, tastes: nextTastes });
    ElMessage.success(`已删除忌口「${name}」，菜单已重新编排`);
    // 重新拉取菜单，让下方排餐结果跟着最新忌口一起变化
    await load();
  } finally {
    removingDislike.value = '';
  }
}

async function removeTaste(name: string) {
  if (removingTaste.value) return;
  removingTaste.value = name;
  try {
    const nextDislikes = preferences.value?.dislikesList || [];
    const nextTastes = (preferences.value?.tastesList || []).filter((t: string) => t !== name);
    preferences.value = await agentApi.updatePreferences({ dislikes: nextDislikes, tastes: nextTastes });
    ElMessage.success(`已删除口味「${name}」，菜单已重新编排`);
    // 重新拉取菜单，让下方排餐结果跟着最新口味一起变化
    await load();
  } finally {
    removingTaste.value = '';
  }
}

/** 一键清空全部忌口和口味 */
async function clearPreferences() {
  if (clearingPref.value || !hasPreferences.value) return;
  try {
    await ElMessageBox.confirm('确定删除全部已记住的忌口和口味吗？', '一键删除', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    });
  } catch {
    return;
  }
  clearingPref.value = true;
  try {
    preferences.value = await agentApi.updatePreferences({ dislikes: [], tastes: [] });
    prefText.value = '';
    ElMessage.success('已清空全部忌口和口味');
    await load();
  } finally {
    clearingPref.value = false;
  }
}

async function generateShopping() {
  generating.value = true;
  try {
    const res: any = await shoppingApi.fromMenu();
    ElMessage.success(res.added ? `已加入 ${res.added} 样待采购物品` : '清单已是最新，无需重复添加');
    router.push('/shopping');
  } finally {
    generating.value = false;
  }
}

function openMeal(meal: any) {
  if (!meal.empty) router.push(`/recipes/${meal.recipe.id}`);
}

const libraryRef = ref<HTMLElement | null>(null);

/** 让“全部菜谱”板块滚到顶部（给固定顶栏留出空间） */
function scrollLibraryToTop() {
  libraryRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function toggleLibrary() {
  showLibrary.value = !showLibrary.value;
  if (!showLibrary.value) return;
  await nextTick();
  scrollLibraryToTop();
  if (!library.value.length) {
    await loadLibrary();
    await nextTick();
    scrollLibraryToTop();
  }
}

async function loadLibrary() {
  const params: any = { match: 1 };
  if (libraryMeal.value) params.mealType = libraryMeal.value;
  if (keyword.value) params.keyword = keyword.value;
  library.value = (await recipeApi.list(params)) as any;
}

async function changeLibraryMeal(value: string) {
  libraryMeal.value = value;
  scrollLibraryToTop();
  await loadLibrary();
  await nextTick();
  scrollLibraryToTop();
}

function coverBg(r: any) {
  return `radial-gradient(circle at 78% 18%, ${r.cover || '#3a86c8'}cc, ${r.cover || '#3a86c8'})`;
}

function emojiOf(r: any) {
  return emojis[(r.id || 0) % emojis.length];
}

onMounted(async () => {
  await load();
  consumePendingPlan();
});
</script>

<style scoped>
.header-actions {
  display: flex;
  gap: 10px;
}

.pref-bar {
  padding: 14px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}

.pref-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.pref-title {
  font-size: 13px;
  font-weight: 700;
}

.removable-pill {
  position: relative;
  padding-right: 14px;
}

.pill-remove {
  position: absolute;
  top: -7px;
  right: -7px;
  width: 16px;
  height: 16px;
  padding: 0;
  border: 1px solid #fff;
  border-radius: 50%;
  background: var(--danger);
  color: #fff;
  font-size: 12px;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(229, 72, 77, 0.35);
  transition: transform 0.15s ease, background 0.15s ease;
}

.pill-remove:hover:not(:disabled) {
  background: #c81e23;
  transform: scale(1.12);
}

.pill-remove:active:not(:disabled) {
  transform: scale(0.95);
}

.pill-remove:disabled {
  opacity: 0.5;
  cursor: default;
}

.pref-input {
  display: flex;
  gap: 8px;
  width: 410px;
  max-width: 100%;
}

.pref-input :deep(.el-input) {
  flex: 1;
  min-width: 0;
}

.clear-pref-btn {
  flex-shrink: 0;
}

.small {
  font-size: 12px;
}

.menu-summary {
  padding: 18px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 18px;
  background: linear-gradient(135deg, #ffffff, #f0f7fd);
  flex-wrap: wrap;
}

.summary-title {
  font-size: 14px;
  font-weight: 700;
  margin-bottom: 5px;
}

.summary-text {
  font-size: 13px;
  color: #4b5563;
  line-height: 1.7;
}

.constraint-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 9px;
}

.semantic-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 9px;
  border-radius: 999px;
  background: #edf8f1;
  color: #2f7d4f;
  font-size: 10.5px;
  font-weight: 600;
}

.semantic-chip.bad {
  background: #fff6e8;
  color: #b45309;
}

.summary-meta {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.day-block {
  margin-bottom: 18px;
}

.day-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin: 0 2px 8px;
}

.day-label {
  font-size: 17px;
  font-weight: 800;
  color: var(--brand-dark);
}

.day-date {
  font-size: 12px;
  color: var(--muted);
}

.meal-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

.meal-card {
  padding: 16px;
  cursor: pointer;
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.meal-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 16px 34px rgba(31, 122, 77, 0.12);
}

.meal-card.empty {
  cursor: default;
  opacity: 0.75;
}

.meal-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.meal-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--brand);
  background: var(--brand-light);
  padding: 3px 10px;
  border-radius: 999px;
}

.meal-minutes {
  font-size: 11px;
  color: var(--muted);
}

.meal-main {
  display: flex;
  gap: 12px;
  align-items: center;
}

.meal-cover {
  width: 54px;
  height: 54px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26px;
  flex-shrink: 0;
}

.meal-info {
  min-width: 0;
}

.meal-name {
  font-size: 17px;
  font-weight: 700;
}

.meal-meta {
  font-size: 11px;
  color: var(--muted);
  margin-top: 4px;
}

.meal-reason {
  font-size: 12px;
  color: #b45309;
  background: #fffaf0;
  border-radius: 8px;
  padding: 8px 10px;
  margin-top: 12px;
  line-height: 1.6;
}

.meal-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 10px;
}

.tiny {
  font-size: 10px;
  padding: 2px 7px;
}

.empty-meal {
  padding: 18px;
  text-align: center;
  color: var(--muted);
  font-size: 13px;
}

.library-card {
  padding: 18px 20px;
  margin-top: 4px;
  scroll-margin-top: 92px;
}

/* 展开后保证页面有足够高度，即使没有菜谱也能把板块滚到顶部 */
.library-card.expanded {
  min-height: calc(100vh - 92px);
}

.library-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 12px 0 16px;
  flex-wrap: wrap;
}

.search {
  width: 220px;
}

.meal-tabs {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.chip {
  border: 1px solid var(--border);
  background: #fff;
  padding: 6px 14px;
  border-radius: 999px;
  font-size: 12px;
  color: #5b6b7a;
  cursor: pointer;
}

.chip.active {
  background: var(--brand);
  border-color: var(--brand);
  color: #fff;
  font-weight: 600;
}

.recipe-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 14px;
}

.recipe-card {
  border: 1px solid var(--border);
  border-radius: 14px;
  overflow: hidden;
  cursor: pointer;
  background: #fff;
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.recipe-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 14px 30px rgba(31, 122, 77, 0.12);
}

.library-cover {
  height: 88px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 34px;
}

.library-body {
  padding: 12px 14px 14px;
}

.library-name {
  font-weight: 700;
  font-size: 15px;
}

.library-meta {
  font-size: 11px;
  color: var(--muted);
  margin-top: 4px;
}

.library-reason {
  font-size: 11px;
  color: var(--brand);
  margin-top: 6px;
}

.library-empty {
  padding: 70px 0;
  text-align: center;
  color: var(--muted);
  font-size: 13px;
}

@media (max-width: 900px) {
  .meal-grid {
    grid-template-columns: 1fr;
  }

  .pref-input {
    width: 100%;
  }

  .header-actions .el-button span {
    display: none;
  }

  .search {
    width: 100%;
  }
}
</style>
