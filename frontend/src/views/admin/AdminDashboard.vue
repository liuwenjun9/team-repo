<template>
  <div class="adm-page">
    <section class="dash-hero">
      <div class="hero-copy">
        <!-- <div class="hero-eyebrow">
          <span class="hero-dot" /> 管理控制台 · 一切运行正常
        </div> -->
        <h1>{{ greeting }}，{{ adminName }} 👋</h1>
        <p>
          今天有 <b>{{ overview?.inventoryCount ?? 0 }}</b> 条库存记录，
          <template v-if="overview?.expiringCount">
            <b class="warn">{{ overview.expiringCount }}</b> 条临期需要处理，
          </template>
          本周已完成 <b>{{ overview?.cookingThisWeek ?? 0 }}</b> 次烹饪。
        </p>
        <div class="hero-actions">
          <el-button type="primary" round @click="$router.push('/admin/ingredients?new=1')">
            <el-icon>
              <Plus />
            </el-icon> 新增食材
          </el-button>
          <el-button round @click="$router.push('/admin/recipes?new=1')">
            <el-icon>
              <Collection />
            </el-icon> 添加菜谱
          </el-button>
          <router-link to="/admin/logs" class="hero-link">
            查看操作日志 <el-icon>
              <ArrowRight />
            </el-icon>
          </router-link>
        </div>
      </div>

      <div class="hero-side">
        <div class="health-ring" :style="{ background: healthGradient }">
          <div class="health-inner">
            <div class="health-value">{{ healthScore }}<small>%</small></div>
            <div class="health-label">库存健康度</div>
          </div>
        </div>
        <div class="hero-side-meta">
          <div class="meta-row"><span>临期预警</span><b class="warn">{{ overview?.expiringCount ?? 0 }}</b></div>
          <div class="meta-row"><span>已过期</span><b class="danger">{{ overview?.expiredCount ?? 0 }}</b></div>
          <div class="meta-row"><span>库存估值</span><b>¥{{ overview?.inventoryValue ?? 0 }}</b></div>
        </div>
      </div>
    </section>

    <section class="adm-stat-grid">
      <div class="adm-stat">
        <div class="adm-stat-icon green"><el-icon>
            <Food />
          </el-icon></div>
        <div class="adm-stat-label">食材档案</div>
        <div class="adm-stat-value">{{ ingredients.length }}<small>种</small></div>
        <div class="adm-stat-foot">覆盖 {{ categoryCount }} 个分类 · {{ stapleCount }} 个常备品</div>
      </div>
      <div class="adm-stat">
        <div class="adm-stat-icon"><el-icon>
            <Box />
          </el-icon></div>
        <div class="adm-stat-label">库存记录</div>
        <div class="adm-stat-value">{{ overview?.inventoryCount ?? 0 }}<small>条</small></div>
        <div class="adm-stat-foot">共 {{ overview?.inventoryKinds ?? 0 }} 种食材在库</div>
      </div>
      <div class="adm-stat">
        <div class="adm-stat-icon purple"><el-icon>
            <PictureRounded />
          </el-icon></div>
        <div class="adm-stat-label">识别记录</div>
        <div class="adm-stat-value">{{ scans.length }}<small>次</small></div>
        <div class="adm-stat-foot">拍照入库自动留痕</div>
      </div>
      <div class="adm-stat">
        <div class="adm-stat-icon orange"><el-icon>
            <Dish />
          </el-icon></div>
        <div class="adm-stat-label">菜谱内容</div>
        <div class="adm-stat-value">{{ recipes.length }}<small>道</small></div>
        <div class="adm-stat-foot">本周下厨 {{ overview?.cookingThisWeek ?? 0 }} 次</div>
      </div>
    </section>

    <div class="dash-grid main-grid">
      <section class="adm-panel">
        <div class="adm-panel-head">
          <div class="adm-panel-title">
            📉 近 7 天消耗与浪费
            <small>按每天库存流水汇总</small>
          </div>
          <div class="chart-legend">
            <span><i class="lg blue" /> 消耗</span>
            <span><i class="lg orange" /> 丢弃</span>
          </div>
        </div>
        <div ref="barRef" class="chart" />
      </section>

      <section class="adm-panel">
        <div class="adm-panel-head">
          <div class="adm-panel-title">🥕 库存分类占比</div>
          <span class="adm-tag gray">{{ categoryCount }} 类</span>
        </div>
        <div ref="pieRef" class="chart pie-chart" />
        <div class="pie-foot">
          <span>库存最多</span>
          <b>{{ topCategory?.name || '暂无数据' }}</b>
          <span v-if="topCategory">共 {{ topCategory.value }} 条</span>
        </div>
      </section>
    </div>

    <div class="dash-grid lower-grid">
      <section class="adm-panel">
        <div class="adm-panel-head">
          <div class="adm-panel-title">
            ⏰ 临期食材预警
            <small>按到期日排序</small>
          </div>
          <router-link to="/inventory" class="adm-link">前往处理</router-link>
        </div>
        <div v-if="expiringList.length" class="expire-list">
          <div v-for="item in expiringList" :key="item.name" class="expire-item">
            <div class="expire-icon">{{ emojiOf(item.name) }}</div>
            <div class="expire-info">
              <div class="expire-name">{{ item.name }}</div>
              <div class="expire-sub">剩余 {{ item.quantity }}{{ item.unit }}</div>
            </div>
            <span class="adm-tag" :class="item.daysLeft < 0 ? 'red' : item.daysLeft <= 1 ? 'red' : 'orange'">
              {{ item.daysLeft < 0 ? `已过期 ${-item.daysLeft} 天` : item.daysLeft === 0 ? '今天到期' : `${item.daysLeft} 天后到期` }}
                </span>
          </div>
        </div>
        <div v-else class="adm-empty">
          <div class="adm-empty-icon">🎉</div>
          库存状态很好，暂时没有临期食材
        </div>
      </section>

      <section class="adm-panel">
        <div class="adm-panel-head">
          <div class="adm-panel-title">⚡ 快捷管理</div>
          <span class="adm-tag green"><span class="adm-dot" /> 系统正常</span>
        </div>
        <div class="adm-quick-grid">
          <div v-for="q in quickLinks" :key="q.path" class="adm-quick" @click="$router.push(q.path)">
            <div class="adm-quick-icon"><el-icon>
                <component :is="q.icon" />
              </el-icon></div>
            <div>
              <div class="adm-quick-label">{{ q.label }}</div>
              <div class="adm-quick-sub">{{ q.sub }}</div>
            </div>
          </div>
        </div>
        <!-- <div class="ai-status">
          <div class="ai-status-head">
            <span>🤖 AI 能力状态</span>
            <span class="adm-tag" :class="settings.aiVision && settings.aiRecipe ? 'green' : 'gray'">
              {{ settings.aiVision && settings.aiRecipe ? '运行中' : '部分关闭' }}
            </span>
          </div>
          <div class="ai-status-row">
            <span>拍照识别</span>
            <b :class="{ off: !settings.aiVision }">{{ settings.aiVision ? '已开启' : '已关闭' }}</b>
          </div>
          <div class="ai-status-row">
            <span>智能菜谱</span>
            <b :class="{ off: !settings.aiRecipe }">{{ settings.aiRecipe ? '已开启' : '已关闭' }}</b>
          </div>
          <div class="ai-status-row">
            <span>识别模型</span>
            <b class="model">{{ settings.aiModel }}</b>
          </div>
        </div> -->
      </section>
    </div>

    <!-- <div class="dash-grid lower-grid">
      <section class="adm-panel">
        <div class="adm-panel-head">
          <div class="adm-panel-title">
            📷 最近识别记录
            <small>拍照入库自动留痕</small>
          </div>
          <router-link to="/admin/scans" class="adm-link">查看全部</router-link>
        </div>
        <div v-if="scans.length" class="scan-row">
          <div v-for="scan in scans.slice(0, 4)" :key="scan.id" class="scan-card">
            <el-image :src="scan.imageUrl" fit="cover" class="scan-img">
              <template #error>
                <div class="scan-img-fallback">🥬</div>
              </template>
            </el-image>
            <div class="scan-meta">
              <span class="adm-tag green">识别完成</span>
              <span class="scan-time">{{ relativeTime(scan.createdAt) }}</span>
            </div>
          </div>
        </div>
        <div v-else class="adm-empty">
          <div class="adm-empty-icon">📷</div>
          还没有拍照识别记录
        </div>
      </section>

      <section class="adm-panel">
        <div class="adm-panel-head">
          <div class="adm-panel-title">
            📝 最近操作日志
            <small>后台关键动作</small>
          </div>
          <router-link to="/admin/logs" class="adm-link">全部日志</router-link>
        </div>
        <div v-if="logs.length" class="log-list">
          <div v-for="log in logs.slice(0, 5)" :key="log.id" class="log-item">
            <span class="log-dot" :class="log.level" />
            <div class="log-body">
              <div class="log-text">
                <b>{{ log.operator }}</b> {{ log.action }}
                <span class="log-target">{{ log.target }}</span>
              </div>
              <div class="log-sub">{{ log.role }} · {{ relativeTime(log.time) }}</div>
            </div>
          </div>
        </div>
        <div v-else class="adm-empty">
          <div class="adm-empty-icon">🗒️</div>
          暂无操作日志，后台关键操作会自动记录
        </div>
      </section>
    </div> -->
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import * as echarts from 'echarts';
import {
  ArrowRight,
  Box,
  Collection,
  Dish,
  Document,
  Food,
  PictureRounded,
  Plus,
} from '@element-plus/icons-vue';
import { ingredientApi, recipeApi, scanApi, statsApi } from '../../api';
import {
  adminProfile,
  loadLogs,
  loadSettings,
  relativeTime,
  type AdminLog,
  type AdminSettings,
} from '../../admin/store';

const adminName = computed(() => adminProfile.name || '管理员');
const overview = ref<any>(null);
const charts = ref<any>(null);
const ingredients = ref<any[]>([]);
const recipes = ref<any[]>([]);
const scans = ref<any[]>([]);
const logs = ref<AdminLog[]>(loadLogs());
const settings = ref<AdminSettings>(loadSettings());

const barRef = ref<HTMLElement>();
const pieRef = ref<HTMLElement>();
let barChart: echarts.ECharts | null = null;
let pieChart: echarts.ECharts | null = null;

const hour = new Date().getHours();
const greeting = hour < 6 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';

const categoryCount = computed(() => new Set(ingredients.value.map((i) => i.category)).size);
const stapleCount = computed(() => ingredients.value.filter((i) => i.isStaple).length);
const expiringList = computed(() => (overview.value?.expiringNames || []).slice(0, 5));
const topCategory = computed(() => (charts.value?.categories || []).slice().sort((a: any, b: any) => b.value - a.value)[0]);

const healthScore = computed(() => {
  const total = Number(overview.value?.inventoryCount || 0);
  if (!total) return 100;
  const bad = Number(overview.value?.expiringCount || 0) + Number(overview.value?.expiredCount || 0);
  return Math.max(0, Math.min(100, Math.round((1 - bad / total) * 100)));
});

const healthGradient = computed(() => {
  const score = healthScore.value;
  const color = score >= 80 ? '#22c55e' : score >= 60 ? '#f59e0b' : '#ef4444';
  return `conic-gradient(${color} ${score * 3.6}deg, #e7eff7 0deg)`;
});

const quickLinks = computed(() => [
  { path: '/admin/scans', label: '识别记录', sub: `${scans.value.length} 次拍照入库`, icon: PictureRounded },
  { path: '/admin/ingredients', label: '食材库', sub: `${ingredients.value.length} 种食材档案`, icon: Food },
  { path: '/admin/recipes', label: '菜谱库', sub: `${recipes.value.length} 道菜谱内容`, icon: Collection },
  { path: '/admin/logs', label: '操作日志', sub: `${logs.value.length} 条后台操作`, icon: Document },
]);

const emojis: Record<string, string> = {
  西红柿: '🍅', 鸡蛋: '🥚', 西兰花: '🥦', 青椒: '🫑', 土豆: '🥔', 牛奶: '🥛',
  黄瓜: '🥒', 生菜: '🥬', 菠菜: '🥬', 胡萝卜: '🥕', 苹果: '🍎', 香蕉: '🍌',
  鸡胸肉: '🍗', 牛腩: '🥩', 虾: '🦐', 鱼: '🐟', 大米: '🍚', 面条: '🍜',
};

function emojiOf(name: string) {
  return ingredients.value.find((i) => i.name === name)?.icon || emojis[name] || '🥘';
}

function renderCharts() {
  if (barRef.value && charts.value) {
    barChart = echarts.init(barRef.value);
    barChart.setOption({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: 8, right: 16, top: 22, bottom: 4, containLabel: true },
      xAxis: {
        type: 'category',
        data: (charts.value.consumption || []).map((d: any) => d.day.slice(5)),
        axisLine: { lineStyle: { color: '#e2ebf3' } },
        axisTick: { show: false },
        axisLabel: { color: '#94a3b8', fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#f1f5f9' } },
        axisLabel: { color: '#94a3b8', fontSize: 11 },
      },
      series: [
        {
          name: '消耗',
          type: 'bar',
          barWidth: 16,
          itemStyle: {
            borderRadius: [6, 6, 0, 0],
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: '#7db8e8' },
              { offset: 1, color: '#3a86c8' },
            ]),
          },
          data: (charts.value.consumption || []).map((d: any) => d.value),
        },
        {
          name: '丢弃',
          type: 'bar',
          barWidth: 16,
          itemStyle: { borderRadius: [6, 6, 0, 0], color: '#f5c26b' },
          data: (charts.value.waste || []).map((d: any) => d.value),
        },
      ],
    });
  }

  if (pieRef.value && charts.value) {
    pieChart = echarts.init(pieRef.value);
    pieChart.setOption({
      tooltip: { trigger: 'item', formatter: '{b}：{c} 条（{d}%）' },
      legend: {
        bottom: 0,
        itemWidth: 9,
        itemHeight: 9,
        itemGap: 12,
        textStyle: { fontSize: 11, color: '#64748b' },
      },
      color: ['#3a86c8', '#6aa9dd', '#a9c9e8', '#f59e0b', '#8b5cf6', '#14b8a6', '#ef4444', '#22c55e'],
      series: [
        {
          type: 'pie',
          radius: ['46%', '70%'],
          center: ['50%', '43%'],
          itemStyle: { borderRadius: 7, borderColor: '#fff', borderWidth: 2 },
          label: { show: false },
          data: charts.value.categories || [],
        },
      ],
    });
  }
}

async function load() {
  try {
    const [o, c, ings, rs, sc] = await Promise.all([
      statsApi.overview(),
      statsApi.charts(),
      ingredientApi.list(),
      recipeApi.list(),
      scanApi.history(),
    ]);
    overview.value = o;
    charts.value = c;
    ingredients.value = ings as any;
    recipes.value = rs as any;
    scans.value = sc as any;
  } catch {
    /* 接口异常时保留本地数据，页面仍可演示 */
  }
  await nextTick();
  renderCharts();
}

function onResize() {
  barChart?.resize();
  pieChart?.resize();
}

onMounted(async () => {
  await load();
  window.addEventListener('resize', onResize);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize);
  barChart?.dispose();
  pieChart?.dispose();
});
</script>

<style scoped>
.dash-hero {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 28px 32px;
  margin-bottom: 18px;
  border-radius: 22px;
  background:
    radial-gradient(circle at 80% 20%, rgba(255, 255, 255, 0.92) 0%, transparent 45%),
    linear-gradient(118deg, #ffffff 0%, #eaf4fd 62%, #dfeefc 100%);
  border: 1px solid #dceafa;
  box-shadow: var(--shadow);
}

.dash-hero::after {
  content: '';
  position: absolute;
  width: 260px;
  height: 260px;
  right: -90px;
  bottom: -140px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(58, 134, 200, 0.12), transparent 70%);
}

.hero-copy {
  position: relative;
  z-index: 1;
  max-width: 680px;
}

.hero-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 600;
  color: var(--brand-dark);
  background: rgba(255, 255, 255, 0.8);
  border: 1px solid rgba(255, 255, 255, 0.95);
  padding: 5px 11px;
  border-radius: 999px;
}

.hero-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #22c55e;
  box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.16);
}

.hero-copy h1 {
  font-size: 27px;
  margin: 14px 0 8px;
  letter-spacing: 0.6px;
  color: #143a5c;
}

.hero-copy p {
  font-size: 13px;
  line-height: 1.8;
  color: #64748b;
  margin: 0 0 16px;
}

.hero-copy p b {
  color: var(--brand-dark);
}

.hero-copy p b.warn {
  color: #d97706;
}

.hero-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.hero-link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12.5px;
  color: #64748b;
  margin-left: 4px;
}

.hero-link:hover {
  color: var(--brand);
}

.hero-side {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 22px;
  flex-shrink: 0;
}

.health-ring {
  width: 112px;
  height: 112px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 12px 26px rgba(37, 99, 168, 0.12);
}

.health-inner {
  width: 86px;
  height: 86px;
  border-radius: 50%;
  background: #fff;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.health-value {
  font-size: 24px;
  font-weight: 800;
  color: #16324b;
  line-height: 1;
}

.health-value small {
  font-size: 11px;
  font-weight: 500;
  color: #94a3b8;
}

.health-label {
  font-size: 10px;
  color: #94a3b8;
  margin-top: 4px;
}

.hero-side-meta {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 130px;
}

.meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  font-size: 11.5px;
  color: #7a94ab;
  padding: 6px 10px;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.6);
}

.meta-row b {
  font-size: 13px;
  color: #214e74;
}

.meta-row b.warn {
  color: #d97706;
}

.meta-row b.danger {
  color: #dc2626;
}

.dash-grid {
  display: grid;
  gap: 16px;
  margin-bottom: 16px;
}

.main-grid {
  grid-template-columns: 1.55fr 1fr;
}

.lower-grid {
  grid-template-columns: 1fr 1fr;
}

.chart {
  height: 248px;
}

.pie-chart {
  height: 222px;
}

.chart-legend {
  display: flex;
  gap: 14px;
  font-size: 11px;
  color: #64748b;
}

.chart-legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.lg {
  width: 8px;
  height: 8px;
  border-radius: 3px;
  display: inline-block;
}

.lg.blue {
  background: #3a86c8;
}

.lg.orange {
  background: #f5c26b;
}

.pie-foot {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  font-size: 11.5px;
  color: #94a3b8;
  padding-top: 8px;
  border-top: 1px dashed #eef3f8;
}

.pie-foot b {
  color: var(--brand-dark);
  font-size: 13px;
}

.expire-list {
  display: flex;
  flex-direction: column;
}

.expire-item {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 9px 0;
  border-bottom: 1px dashed #eef3f8;
}

.expire-item:last-child {
  border-bottom: none;
}

.expire-icon {
  width: 36px;
  height: 36px;
  border-radius: 11px;
  background: #f7fafd;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 17px;
  flex-shrink: 0;
}

.expire-info {
  flex: 1;
  min-width: 0;
}

.expire-name {
  font-size: 13px;
  font-weight: 600;
  color: #334155;
}

.expire-sub {
  font-size: 11px;
  color: #94a3b8;
  margin-top: 2px;
}

.ai-status {
  margin-top: 14px;
  padding: 13px 14px;
  border-radius: 14px;
  background: #f7fbfe;
  border: 1px solid #eaf2fa;
}

.ai-status-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  font-weight: 700;
  color: #334155;
  margin-bottom: 8px;
}

.ai-status-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
  color: #7a94ab;
  padding: 4px 0;
}

.ai-status-row b {
  color: #15803d;
  font-weight: 600;
}

.ai-status-row b.off {
  color: #94a3b8;
}

.ai-status-row b.model {
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 10.5px;
  color: var(--brand-dark);
  background: #eaf3fd;
  padding: 2px 7px;
  border-radius: 6px;
}

.scan-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
}

.scan-card {
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid #eef3f8;
  background: #f9fcff;
}

.scan-img {
  width: 100%;
  height: 88px;
  display: block;
}

.scan-img-fallback {
  width: 100%;
  height: 88px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26px;
  background: linear-gradient(140deg, #eef7ff, #dcecfb);
}

.scan-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding: 7px 8px;
}

.scan-time {
  font-size: 10px;
  color: #94a3b8;
}

.log-list {
  display: flex;
  flex-direction: column;
}

.log-item {
  display: flex;
  gap: 10px;
  padding: 9px 0;
  border-bottom: 1px dashed #eef3f8;
}

.log-item:last-child {
  border-bottom: none;
}

.log-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--brand);
  margin-top: 5px;
  flex-shrink: 0;
  box-shadow: 0 0 0 3px rgba(58, 134, 200, 0.1);
}

.log-dot.success {
  background: #22c55e;
  box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.12);
}

.log-dot.warn {
  background: #f59e0b;
  box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.12);
}

.log-body {
  min-width: 0;
}

.log-text {
  font-size: 12px;
  color: #475569;
  line-height: 1.55;
}

.log-text b {
  color: #1f2937;
  font-weight: 600;
}

.log-target {
  color: var(--brand-dark);
}

.log-sub {
  font-size: 10.5px;
  color: #a0b3c5;
  margin-top: 2px;
}

@media (max-width: 1180px) {

  .main-grid,
  .lower-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 900px) {
  .dash-hero {
    padding: 22px 20px;
  }

  .hero-side {
    display: none;
  }

  .scan-row {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 768px) {
  .hero-copy h1 {
    font-size: 22px;
  }

  .chart {
    height: 220px;
  }
}
</style>
