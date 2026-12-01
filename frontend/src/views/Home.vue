<template>
  <div class="page home">
    <section class="hero card">
      <div class="hero-copy">
        <div class="hero-eyebrow">{{ greeting }} 👋</div>
        <h1>今天也要好好吃饭</h1>
        <p v-if="overview">
          冰箱里有 <b>{{ overview.inventoryCount }}</b> 样食材
          <template v-if="overview.expiringCount">，其中 <b class="warn-text">{{ overview.expiringCount }}</b>
            样快到期了</template>
          ，已经为你想好今晚吃什么。
        </p>
        <p v-else class="muted">正在读取你家的冰箱…</p>
        <div class="hero-actions">
          <el-button type="primary" round size="large" @click="$router.push('/scan')">
            <el-icon>
              <Camera />
            </el-icon> 拍照入库
          </el-button>
          <el-button round size="large" @click="$router.push('/recipes')">
            <el-icon>
              <Dish />
            </el-icon> 今晚吃什么
          </el-button>
        </div>
      </div>
      <div class="hero-art">
        <div class="fridge">
          <div class="fridge-door">
            <span>🧊</span>
            <div class="fridge-line" />
          </div>
        </div>
        <div class="bubble b1">🍅</div>
        <div class="bubble b2">🥚</div>
        <div class="bubble b3">🥦</div>
      </div>
    </section>

    <section class="card today-card">
      <div class="today-head">
        <div>
          <div class="today-title">🍽️ 建议今天先吃这些</div>
          <div class="today-sub">已按照到期日期的优先级排好</div>
        </div>
        <router-link to="/inventory?status=expiring" class="link">查看冰箱</router-link>
      </div>
      <div v-if="expiring.length" class="today-list">
        <div v-for="item in expiring.slice(0, 6)" :key="item.id" class="today-item"
          :class="item.status === 'expired' ? 'expired' : item.level">
          <div class="today-icon">{{ item.icon }}</div>
          <div class="today-info">
            <div class="today-name">{{ item.name }}</div>
            <div class="today-meta">{{ item.quantity }}{{ item.unit }} · {{ item.location }}</div>
          </div>
          <span class="pill"
            :class="item.status === 'expired' ? 'gray' : item.level === 'red' ? 'danger' : item.level === 'yellow' ? 'warn' : ''">
            {{ expiryText(item) }}
          </span>
        </div>
      </div>
      <div v-else class="empty">冰箱暂时没有需要优先处理的食材 🎉</div>
      <div v-if="expiring.length" class="today-foot">
        已经把它们排进菜单，<router-link to="/recipes" class="link">去看看今天吃什么</router-link>
      </div>
    </section>

    <section class="stats">
      <div class="stat-card card">
        <div class="stat-icon green"><el-icon>
            <Food />
          </el-icon></div>
        <div class="stat-body">
          <div class="stat-value">{{ overview?.inventoryKinds ?? '-' }}种</div>
          <div class="stat-label">食材种类</div>
        </div>
      </div>
      <div class="stat-card card">
        <div class="stat-icon orange"><el-icon>
            <AlarmClock />
          </el-icon></div>
        <div class="stat-body">
          <div class="stat-value">{{ overview?.expiringCount ?? '-' }}项</div>
          <div class="stat-label">临期食材</div>
        </div>
      </div>
      <div class="stat-card card">
        <div class="stat-icon blue"><el-icon>
            <Dish />
          </el-icon></div>
        <div class="stat-body">
          <div class="stat-value">{{ overview?.cookingThisWeek ?? '-' }}次</div>
          <div class="stat-label">本周下厨</div>
        </div>
      </div>
    </section>

    <div class="home-grid">
      <div class="col-main">
        <section class="card block">
          <div class="section-title">
            <span>🍳 今晚推荐</span>
            <router-link to="/recipes" class="link">换一批</router-link>
          </div>
          <div v-if="recommend.length" class="recipe-list">
            <div v-for="r in recommend.slice(0, 3)" :key="r.id" class="recipe-row"
              @click="$router.push(`/recipes/${r.id}`)">
              <div class="recipe-cover" :style="{ background: coverBg(r) }">{{ r.name.slice(0, 1) }}</div>
              <div class="recipe-info">
                <div class="recipe-name">{{ r.name }}</div>
                <div class="recipe-meta">
                  <span>{{ r.minutes }} 分钟</span>
                  <span>·</span>
                  <span>{{ r.difficulty }}</span>
                  <span>·</span>
                  <span>已有 {{ r.match.haveCount }}/{{ r.match.totalCount }} 样</span>
                </div>
                <div class="recipe-reason">{{ r.match.reason }}</div>
              </div>
              <el-icon class="arrow">
                <ArrowRight />
              </el-icon>
            </div>
          </div>
          <div v-else class="empty">先往冰箱里放点食材吧</div>
        </section>
      </div>

      <div class="col-side">
        <section class="card block">
          <div class="section-title">
            <span>🏠 快捷操作</span>
          </div>
          <div class="quick-grid">
            <div class="quick" @click="$router.push('/scan')">
              <div class="quick-icon">📷</div>
              <div class="quick-label">拍照入库</div>
            </div>
            <div class="quick" @click="$router.push('/inventory')">
              <div class="quick-icon">🧊</div>
              <div class="quick-label">管理冰箱</div>
            </div>
            <div class="quick" @click="$router.push('/shopping')">
              <div class="quick-icon">🛒</div>
              <div class="quick-label">采购清单</div>
            </div>
            <div class="quick" @click="$router.push('/stats')">
              <div class="quick-icon">📊</div>
              <div class="quick-label">数据统计</div>
            </div>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Camera, Dish, Food, AlarmClock, ArrowRight } from '@element-plus/icons-vue';
import { inventoryApi, recipeApi, statsApi } from '../api';

const overview = ref<any>(null);
const expiring = ref<any[]>([]);
const recommend = ref<any[]>([]);

const hour = new Date().getHours();
const greeting = hour < 6 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';

onMounted(async () => {
  try {
    const [o, e, r] = await Promise.all([
      statsApi.overview(),//请求统计概览
      inventoryApi.expiring(3),//请求即将过期的食材，参数 3 代表查询未来 3 天内的过期食材
      recipeApi.recommend(),//请求推荐食谱
    ]);
    overview.value = o;
    expiring.value = e as any;
    recommend.value = r as any;
  } catch {
    /* 拦截器已经提示 */
  }
});

function expiryText(item: any) {
  if (item.daysLeft < 0) return `已过期 ${-item.daysLeft} 天`;
  if (item.daysLeft === 0) return '今天到期';
  return `${item.daysLeft} 天后到期`;
}

function coverBg(r: any) {
  return `linear-gradient(135deg, ${r.cover || '#3a86c8'}, ${r.cover || '#3a86c8'}bb)`;
}
</script>

<style scoped>
.hero {
  position: relative;
  overflow: hidden;
  padding: 30px 34px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: linear-gradient(120deg, #ffffff 0%, #edf5fd 100%);
  margin-bottom: 18px;
}

.hero-copy {
  z-index: 1;
  max-width: 560px;
}

.hero-eyebrow {
  color: var(--brand);
  font-size: 25px;
  font-weight: 600;
  margin-bottom: 8px;
}

.hero h1 {
  font-size: 30px;
  margin: 0 0 10px;
  letter-spacing: 1px;
}

.hero p {
  color: var(--muted);
  font-size: 14px;
  line-height: 1.7;
  margin: 0 0 18px;
}

.hero p b {
  color: var(--brand-dark);
}

.warn-text {
  color: #d97706 !important;
}

.hero-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.hero-art {
  position: relative;
  width: 220px;
  height: 170px;
  flex-shrink: 0;
}

.fridge {
  position: absolute;
  right: 28px;
  bottom: 0;
  width: 120px;
  height: 150px;
  border-radius: 18px;
  background: linear-gradient(160deg, #d5e8fa, #b6d5f2);
  box-shadow: inset 0 -10px 20px rgba(31, 122, 77, 0.08), 0 16px 30px rgba(31, 122, 77, 0.12);
  padding: 10px;
}

.fridge-door {
  height: 100%;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 40px;
  position: relative;
}

.fridge-line {
  position: absolute;
  left: 10px;
  right: 10px;
  top: 58%;
  height: 1px;
  background: rgba(31, 122, 77, 0.12);
}

.bubble {
  position: absolute;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  background: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
  box-shadow: 0 10px 20px rgba(31, 122, 77, 0.12);
  animation: float 4s ease-in-out infinite;
}

.b1 {
  left: 6px;
  top: 18px;
}

.b2 {
  left: 58px;
  top: -2px;
  animation-delay: 0.8s;
}

.b3 {
  left: 112px;
  top: 30px;
  animation-delay: 1.6s;
}

@keyframes float {

  0%,
  100% {
    transform: translateY(0);
  }

  50% {
    transform: translateY(-7px);
  }
}

.stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 14px;
  margin-bottom: 18px;
}

.today-card {
  padding: 18px 20px;
  margin-bottom: 18px;
  background: linear-gradient(120deg, #ffffff 0%, #edf5fd 100%);
  /* border-color: #f5e3c3; */
}

.today-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.today-title {
  font-size: 17px;
  font-weight: 800;
  color: #1e1c1b;
}

.today-sub {
  font-size: 12px;
  color: var(--muted);
  margin-top: 3px;
}

.today-list {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px 18px;
}

.today-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 12px;
  /* background: linear-gradient(120deg, #fff9f9 0%, #ffffff 100%); */
  border: 1px solid #d89b97
}

.today-item.expired {
  /* background: linear-gradient(120deg, #fff9f9 0%, #ffffff 100%); */
  border: 1px solid rgba(20, 20, 20, 0.465)
}

/* .today-item.yellow {
  border-left-color: #f59e0b;
}

.today-item.red {
  border: #22c55e;
} */

.today-icon {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 17px;
}

.today-info {
  flex: 1;
  min-width: 0;
}

.today-name {
  font-size: 14px;
  font-weight: 700;
}

.today-meta {
  font-size: 11px;
  color: var(--muted);
  margin-top: 2px;
}

.today-foot {
  font-size: 12px;
  color: var(--muted);
  margin-top: 10px;
}

.stat-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px;
}

.stat-icon {
  width: 44px;
  height: 44px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
}

.stat-icon.green {
  background: #e8f2fc;
  color: #3a86c8;
}

.stat-icon.orange {
  background: #fff4e0;
  color: #d97706;
}

.stat-icon.blue {
  background: #e8f1ff;
  color: #3b82f6;
}

.stat-icon.purple {
  background: #f3ecff;
  color: #8b5cf6;
}

.stat-value {
  font-size: 24px;
  font-weight: 700;
  line-height: 1.2;
}

.stat-label {
  font-size: 12px;
  color: var(--muted);
  margin-top: 2px;
}

.home-grid {
  display: grid;
  grid-template-columns: 1.4fr 1fr;
  gap: 16px;
}

.col-main,
.col-side {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.block {
  padding: 20px 22px;
}

.link {
  font-size: 13px;
  color: var(--brand);
  font-weight: 500;
}

.expiring-list,
.recipe-list,
.activity-list {
  display: flex;
  flex-direction: column;
}

.expiring-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px dashed var(--border);
}

.expiring-item:last-child {
  border-bottom: none;
}

.food-icon {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: #f4f9fe;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 19px;
}

.expiring-info {
  flex: 1;
  min-width: 0;
}

.expiring-name {
  font-size: 14px;
  font-weight: 600;
}

.expiring-meta {
  font-size: 12px;
  color: var(--muted);
  margin-top: 2px;
}

.recipe-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 11px 0;
  border-bottom: 1px dashed var(--border);
  cursor: pointer;
}

.recipe-row:last-child {
  border-bottom: none;
}

.recipe-cover {
  width: 54px;
  height: 54px;
  border-radius: 14px;
  color: #fff;
  font-size: 22px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.recipe-info {
  flex: 1;
  min-width: 0;
}

.recipe-name {
  font-size: 15px;
  font-weight: 600;
}

.recipe-meta {
  display: flex;
  gap: 6px;
  font-size: 12px;
  color: var(--muted);
  margin-top: 3px;
}

.recipe-reason {
  font-size: 12px;
  color: var(--brand);
  margin-top: 3px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.arrow {
  color: #a9bccd;
}

.quick-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.quick {
  padding: 30px 10px;
  border-radius: 14px;
  background: #f6fafe;
  text-align: center;
  cursor: pointer;
  transition: all 0.18s ease;
  border: 1px solid transparent;
}

.quick:hover {
  background: var(--brand-light);
  border-color: #cfe2f5;
  transform: translateY(-2px);
}

.quick-icon {
  font-size: 24px;
}

.quick-label {
  font-size: 12px;
  color: #4b5563;
  margin-top: 6px;
}

.activity {
  display: flex;
  gap: 10px;
  padding: 8px 0;
}

.activity-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--brand);
  margin-top: 6px;
  flex-shrink: 0;
}

.activity-dot.waste {
  background: #ef4444;
}

.activity-dot.consume {
  background: #f59e0b;
}

.activity-dot.adjust {
  background: #3b82f6;
}

.activity-text {
  font-size: 13px;
  color: #374151;
  line-height: 1.5;
}

.activity-time {
  font-size: 11px;
  color: #9ca3af;
  margin-top: 2px;
}

@media (max-width: 1000px) {
  .home-grid {
    grid-template-columns: 1fr;
  }

  .stats {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 768px) {
  .hero {
    padding: 22px 20px;
  }

  .hero h1 {
    font-size: 24px;
  }

  .hero-art {
    display: none;
  }

  .stat-card {
    padding: 14px;
  }

  .stat-value {
    font-size: 20px;
  }

  .block {
    padding: 16px;
  }
}
</style>
