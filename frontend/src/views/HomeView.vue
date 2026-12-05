<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api/client'

const router = useRouter()
const items = ref([])
const menu = ref([])
const overview = ref({})
const loading = ref(true)

const redItems = computed(() => items.value.filter((i) => i.days_left <= 3).slice(0, 6))
const todayStr = new Date().toISOString().slice(0, 10)
const todayMeals = computed(() => menu.value.filter((m) => m.day === todayStr))

async function load() {
  loading.value = true
  try {
    const [it, mn, ov] = await Promise.all([api.getItems({ sort: 'days' }), api.getMenu(), api.getStatsOverview()])
    items.value = it
    if (!mn.length && it.length) {
      menu.value = await api.generateMenu({ days: 3 })
    } else {
      menu.value = mn
    }
    overview.value = ov
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  load()
  window.addEventListener('fridge-refresh', load)
})
onUnmounted(() => window.removeEventListener('fridge-refresh', load))
</script>

<template>
  <div>
    <div class="banner">
      <div class="row-flex" style="justify-content: space-between">
        <div>
          <div style="font-size: 18px; font-weight: 800">
            {{ redItems.length ? `今天有 ${redItems.length} 样临期食材要优先吃掉` : '冰箱效期状态良好，暂无 3 天内临期食材' }}
          </div>
          <div style="font-size: 13px; opacity: 0.9; margin-top: 4px">
            先把快坏的吃掉，再照着冰箱里剩下的安排吃饭
          </div>
        </div>
        <button class="btn" style="background: rgba(255,255,255,0.16); color: #fff; border-color: rgba(255,255,255,0.35)" @click="router.push('/inventory?level=red')">
          看看快过期的 →
        </button>
      </div>
    </div>

    <div class="grid grid-4" style="margin-bottom: 16px">
      <div class="card" style="cursor: pointer" @click="router.push('/inventory')">
        <div class="stat-label">在库批次数</div>
        <div class="stat-value">{{ overview.stock_count ?? items.length }}</div>
        <div class="stat-label">估值 ¥{{ overview.stock_value ?? 0 }}</div>
      </div>
      <div class="card" style="cursor: pointer" @click="router.push('/inventory?level=red')">
        <div class="stat-label">3 天内到期</div>
        <div class="stat-value" style="color: var(--red)">{{ overview.expiring ?? redItems.length }}</div>
        <div class="stat-label">点击直达筛选</div>
      </div>
      <div class="card" style="cursor: pointer" @click="router.push('/menu')">
        <div class="stat-label">本月下厨次数</div>
        <div class="stat-value">{{ overview.cook_count ?? 0 }}</div>
        <div class="stat-label">点击排 3 天菜单</div>
      </div>
      <div class="card" style="cursor: pointer" @click="router.push('/stats')">
        <div class="stat-label">本月浪费率</div>
        <div class="stat-value" style="color: var(--yellow)">{{ overview.waste_rate ?? 0 }}%</div>
        <div class="stat-label">点击看浪费结算</div>
      </div>
    </div>

    <div class="grid grid-2">
      <div class="card">
        <div class="card-title">
          <span>🔥 今天先吃这些（按到期时间排）</span>
          <button class="btn btn-sm" @click="router.push('/inventory?level=red')">全部</button>
        </div>
        <div v-if="!redItems.length" class="empty-box">暂无 3 天内临期食材，点顶部「跳过，先看看」可载入演示数据</div>
        <div v-else class="grid" style="gap: 8px">
          <div
            v-for="it in redItems"
            :key="it.id"
            class="row-flex"
            style="justify-content: space-between; padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px; cursor: pointer"
            @click="router.push('/inventory?level=red')"
          >
            <div>
              <strong>{{ it.name }}</strong>
              <span style="color: var(--muted); margin-left: 6px">{{ it.qty }}{{ it.unit }} · {{ it.zone }}</span>
            </div>
            <span class="badge" :class="it.days_left < 0 ? 'badge-expired' : 'badge-red'">
              {{ it.days_left < 0 ? `已过期 ${-it.days_left} 天` : `剩 ${it.days_left} 天` }}
            </span>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">
          <span>🍽️ 今日推荐午晚餐</span>
          <button class="btn btn-sm btn-primary" @click="router.push('/menu')">进入菜单编排</button>
        </div>
        <div v-if="!todayMeals.length" class="empty-box">
          暂无今日菜单
          <div style="margin-top: 10px">
            <button class="btn btn-primary btn-sm" @click="router.push('/menu')">去生成 3 天菜单</button>
          </div>
        </div>
        <div v-else class="grid" style="gap: 10px">
          <div
            v-for="m in todayMeals"
            :key="m.id"
            style="padding: 10px 12px; border: 1px solid var(--border); border-radius: 8px; cursor: pointer"
            @click="router.push(`/menu/${m.id}`)"
          >
            <div class="row-flex" style="justify-content: space-between">
              <strong>{{ m.meal === 'lunch' ? '☀️ 午餐' : '🌙 晚餐' }} · {{ m.dish_name }}</strong>
              <span class="badge" :class="m.status === 'cooked' ? 'badge-green' : 'badge-yellow'">
                {{ m.status === 'cooked' ? '已做' : '待做' }}
              </span>
            </div>
            <div style="font-size: 12px; color: var(--muted); margin-top: 4px">{{ m.reason }}</div>
          </div>
        </div>
      </div>
    </div>

    <div class="card" style="margin-top: 16px">
      <div class="card-title"><span>⚡ 快捷入口</span></div>
      <div class="row-flex">
        <button class="btn btn-primary" @click="router.push('/intake')">📷 拍照入库</button>
        <button class="btn" @click="router.push('/agent')">💬 问问今晚吃什么</button>
        <button class="btn" @click="router.push('/shopping')">🛒 采购清单</button>
        <button class="btn" @click="router.push('/stats')">📊 浪费小结</button>
      </div>
    </div>
  </div>
</template>
