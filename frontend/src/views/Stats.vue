<template>
  <div class="page">
    <div class="page-header">
      <div>
        <h1 class="page-title">数据统计</h1>
        <p class="page-subtitle">查看食材消耗、浪费和饮食偏好。</p>
      </div>
    </div>

    <section class="stat-grid">
      <div class="stat-card card">
        <div class="stat-label">本周采购</div>
        <div class="stat-value">¥{{ overview?.purchaseThisWeek ?? 0 }}</div>
        <div class="stat-foot">库存入库金额</div>
      </div>
      <div class="stat-card card">
        <div class="stat-label">本周下厨</div>
        <div class="stat-value">{{ overview?.cookingThisWeek ?? 0 }} <small>次</small></div>
        <div class="stat-foot">完成烹饪记录</div>
      </div>
      <div class="stat-card card">
        <div class="stat-label">本周采购次数</div>
        <div class="stat-value">{{ overview?.purchaseCountThisWeek ?? 0 }} <small>次</small></div>
        <div class="stat-foot">本周新增入库批次</div>
      </div>
      <div class="stat-card card">
        <div class="stat-label">库存估值</div>
        <div class="stat-value">¥{{ overview?.inventoryValue ?? 0 }}</div>
        <div class="stat-foot">{{ overview?.inventoryCount ?? 0 }} 条库存记录</div>
      </div>
    </section>

    <section class="card block waste-month">
      <div class="section-title">
        <span>🗑️ 本月浪费结算</span>
        <small>{{ waste?.label || '本月' }}</small>
      </div>
      <div class="waste-main">
        <div class="waste-total">
          <div class="waste-amount">¥{{ waste?.totalAmount ?? 0 }}</div>
          <div class="muted small">本月丢弃 {{ waste?.count ?? 0 }} 次 · 共 {{ waste?.totalQty ?? 0 }} 份</div>
        </div>
        <div class="waste-top">
          <div v-if="waste?.topCategory">
            浪费最多：<b>{{ waste.topCategory.category }}</b>
            <span class="muted small">（¥{{ waste.topCategory.amount }} / {{ waste.topCategory.qty }} 份）</span>
          </div>
          <div v-else class="muted small">本月还没有丢弃记录</div>
          <div v-if="waste?.topReason" class="muted small">主要原因：{{ waste.topReason.reason }}（{{ waste.topReason.count }}
            次）</div>
        </div>
      </div>
      <div v-if="waste?.byCategory?.length" class="waste-cats">
        <div v-for="c in waste.byCategory" :key="c.category" class="waste-cat">
          <span class="waste-cat-name">{{ c.category }}</span>
          <div class="waste-bar">
            <div class="waste-fill" :style="{ width: barWidth(c.amount) }" />
          </div>
          <span class="waste-cat-amount">¥{{ c.amount }}</span>
        </div>
      </div>
    </section>

    <div class="chart-grid">
      <section class="card block">
        <div class="section-title">
          <span>🥕 库存分类</span>
          <small>按品类统计</small>
        </div>
        <div ref="pieRef" class="chart" />
      </section>
      <section class="card block">
        <div class="section-title">
          <span>📉 近 7 天消耗</span>
          <small>每次烹饪与手动消耗</small>
        </div>
        <div ref="barRef" class="chart" />
      </section>
    </div>

    <section class="card block">
      <div class="section-title">
        <span>🍳 常做菜品</span>
        <small>历史累计</small>
      </div>
      <div v-if="charts?.topRecipes?.length" class="top-list">
        <div v-for="(r, index) in charts.topRecipes" :key="r.name" class="top-item">
          <span class="rank" :class="{ hot: Number(index) < 3 }">{{ Number(index) + 1 }}</span>
          <span class="top-name">{{ r.name }}</span>
          <span class="muted small">{{ r.count }} 次</span>
        </div>
      </div>
      <div v-else class="empty">还没有烹饪记录</div>
    </section>

    <section class="card block expiring-card">
      <div class="section-title">
        <span>⏰ 需要尽快处理</span>
        <router-link to="/inventory?status=expiring" class="link">去冰箱</router-link>
      </div>
      <div v-if="overview?.expiringNames?.length">
        <div class="expiring-tags">
          <span v-for="i in overview.expiringNames" :key="i.name" class="expiring-tag">
            {{ i.name }} · {{ i.daysLeft < 0 ? `过期 ${-i.daysLeft} 天` : `${i.daysLeft} 天` }} </span>
        </div>
      </div>
      <div v-else class="empty">还没有需要尽快处理的食材</div>

    </section>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, nextTick } from 'vue';
import * as echarts from 'echarts';
import { statsApi } from '../api';

const overview = ref<any>(null);
const charts = ref<any>(null);
const waste = ref<any>(null);
const pieRef = ref<HTMLElement>();
const barRef = ref<HTMLElement>();
let pieChart: echarts.ECharts | null = null;
let barChart: echarts.ECharts | null = null;

function barWidth(amount: number) {
  const max = Math.max(...(waste.value?.byCategory || []).map((c: any) => c.amount), 0);
  if (!max || !amount) return '0%';
  return `${Math.max(4, Math.round((amount / max) * 100))}%`;
}

function renderCharts() {
  if (pieRef.value && charts.value) {
    pieChart = echarts.init(pieRef.value);
    pieChart.setOption({
      tooltip: { trigger: 'item' },
      legend: { bottom: 0, itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11, color: '#6b7280' } },
      color: ['#3a86c8', '#6aa9dd', '#a9c9e8', '#f59e0b', '#3b82f6', '#8b5cf6', '#ef4444', '#14b8a6'],
      series: [
        {
          type: 'pie',
          radius: ['42%', '68%'],
          center: ['50%', '44%'],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 8, borderColor: '#fff', borderWidth: 2 },
          label: { show: false },
          data: charts.value.categories || [],
        },
      ],
    });
  }

  if (barRef.value && charts.value) {
    barChart = echarts.init(barRef.value);
    barChart.setOption({
      tooltip: { trigger: 'axis' },
      grid: { left: 10, right: 16, top: 20, bottom: 10, containLabel: true },
      xAxis: {
        type: 'category',
        data: (charts.value.consumption || []).map((d: any) => d.day.slice(5)),
        axisLine: { lineStyle: { color: '#e2ebf3' } },
        axisLabel: { color: '#9ca3af', fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#f0f3f1' } },
        axisLabel: { color: '#9ca3af', fontSize: 11 },
      },
      series: [
        {
          type: 'bar',
          name: '消耗',
          barWidth: 18,
          itemStyle: {
            borderRadius: [6, 6, 0, 0],
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: '#6aa9dd' },
              { offset: 1, color: '#3a86c8' },
            ]),
          },
          data: (charts.value.consumption || []).map((d: any) => d.value),
        },
        {
          type: 'bar',
          name: '丢弃',
          barWidth: 18,
          itemStyle: { borderRadius: [6, 6, 0, 0], color: '#f5c26b' },
          data: (charts.value.waste || []).map((d: any) => d.value),
        },
      ],
    });
  }
}

async function load() {
  const [o, c, w] = await Promise.all([statsApi.overview(), statsApi.charts(), statsApi.wasteMonth()]);
  overview.value = o;
  charts.value = c;
  waste.value = w;
  await nextTick();
  renderCharts();
}

function onResize() {
  pieChart?.resize();
  barChart?.resize();
}

onMounted(async () => {
  await load();
  window.addEventListener('resize', onResize);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize);
  pieChart?.dispose();
  barChart?.dispose();
});
</script>

<style scoped>
.stat-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
  margin-bottom: 16px;
}

.waste-month {
  margin-bottom: 16px;
}

.waste-main {
  display: flex;
  align-items: center;
  gap: 32px;
  flex-wrap: wrap;
  margin: 6px 0 14px;
}

.waste-total {
  min-width: 190px;
}

.waste-amount {
  font-size: 34px;
  font-weight: 800;
  color: #dc2626;
  line-height: 1.1;
}

.waste-top {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  color: #4b5563;
}

.waste-cats {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px dashed var(--border);
}

.waste-cat {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
}

.waste-cat-name {
  width: 70px;
  color: var(--muted);
}

.waste-bar {
  flex: 1;
  height: 8px;
  border-radius: 999px;
  background: #f4eee8;
  overflow: hidden;
}

.waste-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #f59e0b, #ef4444);
}

.waste-cat-amount {
  width: 70px;
  text-align: right;
  color: #b45309;
  font-weight: 600;
}

.stat-card {
  padding: 20px;
}

.stat-label {
  font-size: 12px;
  color: var(--muted);
}

.stat-value {
  font-size: 28px;
  font-weight: 700;
  margin: 8px 0 4px;
  color: var(--brand-dark);
}

.stat-value small {
  font-size: 13px;
  font-weight: 400;
}

.stat-foot {
  font-size: 11px;
  color: #9ca3af;
}

.chart-grid {
  display: grid;
  grid-template-columns: 1fr 1.3fr;
  gap: 16px;
  margin-bottom: 16px;
}

.block {
  padding: 20px 22px;
}

.chart {
  height: 240px;
}

.lower-grid {
  display: grid;
  grid-template-columns: 1.5fr 1fr;
  gap: 16px;
  margin-bottom: 16px;
}

.report-card {
  background: linear-gradient(150deg, #ffffff, #f5faff);
}

.report-text {
  font-size: 14px;
  line-height: 1.9;
  color: #374151;
  margin: 6px 0 16px;
  padding: 14px 16px;
  background: #fff;
  border-radius: 12px;
  border: 1px solid #e5eef8;
}

.metric-chips {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.metric {
  font-size: 12px;
  background: var(--brand-light);
  color: var(--brand-dark);
  padding: 4px 10px;
  border-radius: 999px;
}

.top-ing {
  margin-top: 14px;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.small {
  font-size: 12px;
}

.top-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 0;
  border-bottom: 1px dashed var(--border);
}

.top-item:last-child {
  border-bottom: none;
}

.rank {
  width: 22px;
  height: 22px;
  border-radius: 7px;
  background: #eff3f8;
  color: #8b9aa8;
  font-size: 11px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
}

.rank.hot {
  background: #fff4e0;
  color: #b45309;
}

.top-name {
  flex: 1;
  font-size: 13px;
}

.expiring-tags {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.expiring-tag {
  font-size: 12px;
  padding: 5px 10px;
  border-radius: 8px;
  background: #fff8ec;
  color: #b45309;
}

.link {
  font-size: 13px;
  color: var(--brand);
}

@media (max-width: 1000px) {
  .stat-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .chart-grid,
  .lower-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .stat-card {
    padding: 14px;
  }

  .stat-value {
    font-size: 22px;
  }

  .block {
    padding: 16px;
  }

  .chart {
    height: 210px;
  }
}
</style>
