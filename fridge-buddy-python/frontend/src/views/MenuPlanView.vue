<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api/client'

const router = useRouter()
const menu = ref([])
const recipes = ref([])
const avoidFoods = ref([])
const newAvoid = ref('')
const maxCookMinutes = ref(25)
const replaceTarget = ref(null)
const recipeKeyword = ref('')
const showAllRecipes = ref(false)
const msg = ref('')

const groupedByDay = computed(() => {
  const map = {}
  for (const m of menu.value) {
    if (!map[m.day]) map[m.day] = []
    map[m.day].push(m)
  }
  return Object.entries(map).sort((a, b) => a[0].localeCompare(b[0]))
})

const filteredRecipes = computed(() => {
  const k = recipeKeyword.value.trim()
  if (!k) return recipes.value
  return recipes.value.filter((r) => r.name.includes(k) || JSON.stringify(r.ingredients).includes(k))
})

async function load() {
  const [mn, cfg, recs] = await Promise.all([api.getMenu(), api.getConfig(), api.getRecipes()])
  menu.value = mn
  avoidFoods.value = cfg.avoid_foods || []
  maxCookMinutes.value = cfg.max_cook_minutes || 25
  recipes.value = recs
}

async function generate() {
  menu.value = await api.generateMenu({ days: 3, max_cook_minutes: maxCookMinutes.value })
  msg.value = '3 天的午饭晚饭排好了，快过期的优先用，忌口的也避开了'
}

async function addAvoid() {
  const v = newAvoid.value.trim()
  if (!v) return
  if (!avoidFoods.value.includes(v)) {
    avoidFoods.value = [...avoidFoods.value, v]
    await api.saveConfig({ avoid_foods: avoidFoods.value, max_cook_minutes: maxCookMinutes.value })
  }
  newAvoid.value = ''
}

async function removeAvoid(item) {
  avoidFoods.value = avoidFoods.value.filter((x) => x !== item)
  await api.saveConfig({ avoid_foods: avoidFoods.value, max_cook_minutes: maxCookMinutes.value })
}

async function makeShopping() {
  const res = await api.shoppingFromMenu()
  msg.value = `已从菜单缺料与常备品生成购物清单（待买 ${res.items.length} 项）`
}

async function doReplace(recipe) {
  await api.replaceMenu(replaceTarget.value.id, { recipe_id: recipe.id, dish_name: recipe.name })
  replaceTarget.value = null
  await load()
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
      <div class="row-flex" style="justify-content: space-between; margin-bottom: 10px">
        <div class="row-flex">
          <span style="font-weight: 700">⏱️ 单道时长上限（分钟）</span>
          <input v-model.number="maxCookMinutes" type="number" min="5" max="120" class="input" style="width: 84px" />
          <button class="btn btn-primary" @click="generate">生成 / 重排 3 天菜单</button>
          <button class="btn" @click="makeShopping">🛒 生成购物清单</button>
          <button class="btn" @click="showAllRecipes = true">📖 搜索全部菜谱</button>
        </div>
      </div>

      <div class="row-flex">
        <span style="font-size: 13px; font-weight: 600">🚫 忌口记住：</span>
        <span v-for="av in avoidFoods" :key="av" class="badge badge-red" style="cursor: pointer" @click="removeAvoid(av)">
          {{ av }} ×
        </span>
        <span v-if="!avoidFoods.length" style="font-size: 12px; color: var(--muted)">暂无忌口</span>
        <form class="row-flex" @submit.prevent="addAvoid">
          <input v-model="newAvoid" class="input" style="width: 150px" placeholder="添加忌口（如 香菜）" />
          <button class="btn btn-sm" type="submit">记住</button>
        </form>
      </div>
    </div>

    <div v-if="msg" class="card" style="background: var(--brand-soft); border-color: var(--brand)">
      <div class="row-flex" style="justify-content: space-between">
        <span>{{ msg }}</span>
        <button class="btn btn-sm btn-primary" @click="router.push('/shopping')">去购物清单 →</button>
      </div>
    </div>

    <div v-if="!groupedByDay.length" class="card empty-box">
      暂无菜单计划，点击上方「生成 / 重排 3 天菜单」立即编排
    </div>

    <div v-for="[day, meals] in groupedByDay" :key="day" class="card">
      <div class="card-title"><span>📅 {{ day }}</span></div>
      <div class="grid grid-2">
        <div v-for="m in meals" :key="m.id" style="border: 1px solid var(--border); border-radius: 10px; padding: 12px">
          <div class="row-flex" style="justify-content: space-between">
            <strong>{{ m.meal === 'lunch' ? '☀️ 午餐' : '🌙 晚餐' }} · {{ m.dish_name }}</strong>
            <span class="badge" :class="m.status === 'cooked' ? 'badge-green' : m.can_cook ? 'badge-yellow' : 'badge-red'">
              {{ m.status === 'cooked' ? '已烹饪' : m.can_cook ? '主料齐全' : '存在缺料' }}
            </span>
          </div>
          <div style="font-size: 12px; color: var(--muted); margin: 6px 0">
            约 {{ m.cook_minutes }} 分钟 · {{ m.servings }} 人份 · {{ m.reason }}
          </div>
          <div v-if="m.missing && m.missing.length" style="font-size: 12px; color: var(--red); margin-bottom: 8px">
            缺料：{{ m.missing.map((x) => `${x.name} ${x.need}${x.unit}`).join('、') }}
          </div>
          <div class="row-flex">
            <button class="btn btn-sm btn-primary" @click="router.push(`/menu/${m.id}`)">看做法</button>
            <button class="btn btn-sm" @click="replaceTarget = m">换一道菜</button>
          </div>
        </div>
      </div>
    </div>

    <div v-if="replaceTarget || showAllRecipes" class="modal-mask" @click.self="replaceTarget = null; showAllRecipes = false">
      <div class="modal-box">
        <div class="card-title">
          <span>{{ replaceTarget ? `替换菜品（${replaceTarget.day} ${replaceTarget.meal === 'lunch' ? '午餐' : '晚餐'}）` : '全部菜谱检索' }}</span>
          <button class="btn btn-sm" @click="replaceTarget = null; showAllRecipes = false">关闭</button>
        </div>
        <input v-model="recipeKeyword" class="input" placeholder="输入菜名或食材搜索..." style="margin-bottom: 12px" />
        <div class="grid" style="gap: 8px">
          <div v-for="r in filteredRecipes" :key="r.id" style="border: 1px solid var(--border); border-radius: 8px; padding: 10px">
            <div class="row-flex" style="justify-content: space-between">
              <strong>{{ r.name }}（{{ r.cook_minutes }} 分钟）</strong>
              <button v-if="replaceTarget" class="btn btn-sm btn-primary" @click="doReplace(r)">选这道</button>
            </div>
            <div style="font-size: 12px; color: var(--muted); margin-top: 4px">
              食材：{{ (r.ingredients || []).join('、') }}
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
