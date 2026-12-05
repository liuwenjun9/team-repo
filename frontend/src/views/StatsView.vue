<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api/client'

const router = useRouter()
const range = ref('month')
const report = ref({ by_category: [], trend: [] })
const redItems = ref([])
const hoverIdx = ref(-1)

const ranges = [
  { key: 'this_week', label: '本周' },
  { key: '7d', label: '近 7 天' },
  { key: '30d', label: '近 30 天' },
  { key: 'month', label: '本月' }
]

const maxBar = computed(() => {
  const vals = (report.value.by_category || []).map((x) => x[1])
  return Math.max(1, ...vals)
})

const maxTrend = computed(() => {
  const vals = (report.value.trend || []).flatMap((t) => [t.purchase, t.discard])
  return Math.max(10, ...vals)
})

async function load() {
  const [rep, items] = await Promise.all([api.getStatsWaste(range.value), api.getItems({ level: 'red', sort: 'days' })])
  report.value = rep
  redItems.value = items.slice(0, 6)
}

onMounted(() => {
  load()
  window.addEventListener('fridge-refresh', load)
})
onUnmounted(() => window.removeEventListener('fridge-refresh', load))
</script>

<template>
  <div class="grid" style="gap: 14px">
    <div class="card">
      <div class="row-flex" style="justify-content: space-between">
        <div class="tabs">
          <button v-for="r in ranges" :key="r.key" class="tab-btn" :class="{ active: range === r.key }" @click="range = r.key; load()">
            {{ r.label }}
          </button>
        </div>
        <span style="font-size: 12px; color: var(--muted)">起始日期：{{ report.since }}（消耗不计入浪费）</span>
      </div>
    </div>

    <div class="grid grid-4">
      <div class="card">
        <div class="stat-label">周期采购金额</div>
        <div class="stat-value">¥{{ report.purchase_amount ?? 0 }}</div>
      </div>
      <div class="card">
        <div class="stat-label">净下厨次数</div>
        <div class="stat-value">{{ report.cook_count ?? 0 }}</div>
      </div>
      <div class="card">
        <div class="stat-label">丢弃金额（{{ report.count ?? 0 }} 次）</div>
        <div class="stat-value" style="color: var(--red)">¥{{ report.amount ?? 0 }}</div>
      </div>
      <div class="card">
        <div class="stat-label">浪费率</div>
        <div class="stat-value" style="color: var(--yellow)">{{ report.waste_rate ?? 0 }}%</div>
      </div>
    </div>

    <div class="card" style="background: var(--brand-soft); border-color: var(--brand)">
      <strong>💡 月度 / 周期人话小结：</strong>{{ report.summary_text || '本月还没有丢弃记录' }}
    </div>

    <div class="grid grid-2">
      <div class="card">
        <div class="card-title"><span>📈 采购 vs 丢弃金额趋势（悬浮查看）</span></div>
        <div v-if="!report.trend || !report.trend.length" class="empty-box">暂无趋势数据</div>
        <div v-else>
          <svg viewBox="0 0 420 160" style="width: 100%; height: 180px">
            <g v-for="(pt, idx) in report.trend" :key="pt.date" @mouseenter="hoverIdx = idx" @mouseleave="hoverIdx = -1">
              <rect
                :x="20 + idx * (380 / report.trend.length)"
                :y="130 - (pt.purchase / maxTrend) * 105"
                :width="Math.max(8, 160 / report.trend.length)"
                :height="Math.max(2, (pt.purchase / maxTrend) * 105)"
                fill="#2f6b52"
                rx="3"
              />
              <rect
                :x="20 + idx * (380 / report.trend.length) + Math.max(10, 170 / report.trend.length)"
                :y="130 - (pt.discard / maxTrend) * 105"
                :width="Math.max(8, 160 / report.trend.length)"
                :height="Math.max(2, (pt.discard / maxTrend) * 105)"
                fill="#DC2626"
                rx="3"
              />
              <text :x="20 + idx * (380 / report.trend.length)" y="148" font-size="9" fill="#5c6b66">
                {{ pt.date.slice(5) }}
              </text>
            </g>
          </svg>
          <div style="font-size: 12px; color: var(--muted)">
            <span v-if="hoverIdx >= 0 && report.trend[hoverIdx]">
              {{ report.trend[hoverIdx].date }}：采购 ¥{{ report.trend[hoverIdx].purchase }} / 丢弃 ¥{{ report.trend[hoverIdx].discard }}
            </span>
            <span v-else>绿色柱：采购金额 ｜ 红色柱：丢弃金额（鼠标悬停柱条查看详情）</span>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-title"><span>🥧 丢弃品类排行</span></div>
        <div v-if="!report.by_category || !report.by_category.length" class="empty-box">本月还没有丢弃记录</div>
        <div v-else class="grid" style="gap: 10px">
          <div v-for="[cat, val] in report.by_category" :key="cat">
            <div class="row-flex" style="justify-content: space-between; font-size: 13px">
              <span>{{ cat }}</span>
              <strong>¥{{ val }}</strong>
            </div>
            <div style="height: 8px; background: var(--bg); border-radius: 99px; overflow: hidden; margin-top: 4px">
              <div :style="{ width: `${(val / maxBar) * 100}%`, height: '100%', background: 'var(--red)' }"></div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-title">
        <span>⏰ 临期预警联动（点击跳转我的冰箱处理）</span>
        <button class="btn btn-sm" @click="router.push('/inventory?level=red')">去处理 →</button>
      </div>
      <div v-if="!redItems.length" style="color: var(--muted)">暂无 3 天内临期食材</div>
      <div v-else class="row-flex">
        <button v-for="it in redItems" :key="it.id" class="btn btn-sm btn-danger" @click="router.push('/inventory?level=red')">
          {{ it.name }}（剩 {{ it.days_left }} 天）
        </button>
      </div>
    </div>
  </div>
</template>
