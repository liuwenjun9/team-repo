<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api/client'

const router = useRouter()
const overview = ref({})
const recs = ref([])
const logs = ref([])

const healthScore = computed(() => {
  const total = Math.max(Number(overview.value.stock_count || 1), 1)
  const exp = Number(overview.value.expiring || 0)
  return Math.max(0, Math.round(((total - exp * 0.5) / total) * 100))
})

async function load() {
  const [ov, rc, lg] = await Promise.all([api.getStatsOverview(), api.getRecognitions(), api.getLogs()])
  overview.value = ov
  recs.value = rc.slice(0, 5)
  logs.value = lg.slice(0, 6)
}

onMounted(() => {
  load()
  window.addEventListener('fridge-refresh', load)
})
onUnmounted(() => window.removeEventListener('fridge-refresh', load))
</script>

<template>
  <div class="grid" style="gap: 14px">
    <div class="grid grid-4">
      <div class="card" style="cursor: pointer" @click="router.push('/inventory')">
        <div class="stat-label">库存健康度</div>
        <div class="stat-value">{{ healthScore }}%</div>
        <div class="stat-label">在库 {{ overview.stock_count ?? 0 }} 批（¥{{ overview.stock_value ?? 0 }}）</div>
      </div>
      <div class="card" style="cursor: pointer" @click="router.push('/admin/categories')">
        <div class="stat-label">食材库品类规则</div>
        <div class="stat-value">{{ overview.category_count ?? 0 }}</div>
        <div class="stat-label">管理默认保质期与常备阈值</div>
      </div>
      <div class="card" style="cursor: pointer" @click="router.push('/admin/recipes')">
        <div class="stat-label">菜谱库数量</div>
        <div class="stat-value">{{ overview.recipe_count ?? 0 }}</div>
        <div class="stat-label">直接参与前台菜单候选</div>
      </div>
      <div class="card" style="cursor: pointer" @click="router.push('/admin/logs')">
        <div class="stat-label">识别 / 操作日志</div>
        <div class="stat-value">{{ overview.recognition_count ?? 0 }} / {{ overview.log_count ?? 0 }}</div>
        <div class="stat-label">仅记操作类型与时间（无账号表）</div>
      </div>
    </div>

    <div class="card">
      <div class="card-title"><span>🚨 效期结构预警（只读聚合）</span></div>
      <div class="row-flex">
        <span class="badge badge-red">3 天内到期：{{ overview.expiring ?? 0 }} 批</span>
        <span class="badge badge-yellow">黄档提醒 (4–7天)：{{ overview.yellow_count ?? 0 }} 批</span>
        <span class="badge badge-green">绿档充足 (&gt;7天)：{{ Math.max(0, (overview.stock_count ?? 0) - (overview.expiring ?? 0) - (overview.yellow_count ?? 0)) }} 批</span>
        <span style="color: var(--muted); font-size: 12px">{{ overview.monthly_digest }}</span>
      </div>
    </div>

    <div class="grid grid-2">
      <div class="card">
        <div class="card-title">
          <span>🔎 最近识别记录</span>
          <button class="btn btn-sm" @click="router.push('/admin/recognitions')">查看全部 (P12)</button>
        </div>
        <div v-if="!recs.length" class="empty-box">暂无识别记录</div>
        <div v-else class="grid" style="gap: 8px">
          <div v-for="r in recs" :key="r.id" class="row-flex" style="justify-content: space-between; font-size: 13px; border-bottom: 1px solid var(--border); padding-bottom: 6px">
            <span>{{ r.created_at }} · {{ (r.result || []).length }} 项候选</span>
            <span class="badge" :class="r.status === 'success' ? 'badge-green' : r.status === 'demo' ? 'badge-yellow' : 'badge-red'">{{ r.status }}</span>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">
          <span>📝 最近操作日志</span>
          <button class="btn btn-sm" @click="router.push('/admin/logs')">查看全部 (P13)</button>
        </div>
        <div v-if="!logs.length" class="empty-box">暂无操作日志</div>
        <div v-else class="grid" style="gap: 8px">
          <div v-for="l in logs" :key="l.id" class="row-flex" style="justify-content: space-between; font-size: 13px; border-bottom: 1px solid var(--border); padding-bottom: 6px">
            <span><strong>{{ l.action }}</strong> · {{ l.detail }}</span>
            <span style="color: var(--muted); font-size: 12px">{{ l.created_at }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
