<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api/client'

const route = useRoute()
const router = useRouter()
const item = ref(null)
const servings = ref(2)
const editedIngredients = ref([])
const msg = ref('')
const err = ref('')

const baseServings = computed(() => Math.max(Number(item.value?.default_servings || 2), 1))

const canConfirmCook = computed(() => {
  if (!editedIngredients.value.length || item.value?.status === 'cooked') return false
  return editedIngredients.value.every((ing) => ing.is_seasoning || Number(ing.have) + 1e-6 >= Number(ing.qty))
})

const missingList = computed(() =>
  editedIngredients.value.filter((ing) => !ing.is_seasoning && Number(ing.have) + 1e-6 < Number(ing.qty))
)

function recalcServings(nextServ) {
  servings.value = Math.max(1, Number(nextServ || 1))
  const scale = servings.value / baseServings.value
  editedIngredients.value = (item.value?.ingredients || []).map((ing) => ({
    ...ing,
    qty: Number((Number(ing.base_qty) * scale).toFixed(2))
  }))
}

async function load() {
  const all = await api.getMenu()
  const found = all.find((x) => x.id === route.params.id)
  item.value = found || null
  if (found) {
    servings.value = Number(found.servings || found.default_servings || 2)
    editedIngredients.value = (found.ingredients || []).map((ing) => ({ ...ing }))
  }
}

async function confirmCook() {
  err.value = ''
  msg.value = ''
  const res = await api.cookMenu(item.value.id, {
    servings: servings.value,
    ingredients: editedIngredients.value.map((x) => ({ name: x.name, qty: Number(x.qty), unit: x.unit }))
  })
  if (!res.ok) {
    err.value = res.error || '烹饪扣减失败'
    return
  }
  msg.value = `做完了：${res.dish}（${res.servings} 人份），食材按先到期先用扣掉了`
  await load()
}

async function undoCook() {
  err.value = ''
  const res = await api.undoCookMenu(item.value.id)
  if (res.ok) {
    msg.value = `撤销了，${res.restored} 样食材放回冰箱`
    await load()
  }
}

async function addMissingToShopping() {
  for (const m of missingList.value) {
    const gap = Math.max(1, Math.ceil(Number(m.qty) - Number(m.have)))
    await api.addShopping({ name: m.name, qty: gap, zone: '蔬果' })
  }
  msg.value = `已将 ${missingList.value.length} 项缺料加入采购清单`
}

onMounted(load)
</script>

<template>
  <div v-if="!item" class="card empty-box">
    未找到该菜单项
    <div style="margin-top: 10px"><button class="btn" @click="router.push('/menu')">返回菜单编排</button></div>
  </div>

  <div v-else class="grid" style="gap: 14px">
    <div class="card">
      <div class="row-flex" style="justify-content: space-between">
        <div>
          <h2 style="margin: 0">{{ item.dish_name }}</h2>
          <div style="font-size: 13px; color: var(--muted); margin-top: 4px">
            {{ item.day }} · {{ item.meal === 'lunch' ? '午餐' : '晚餐' }} · 约 {{ item.cook_minutes }} 分钟 · {{ item.reason }}
          </div>
        </div>
        <div class="row-flex">
          <span class="badge" :class="item.status === 'cooked' ? 'badge-green' : 'badge-yellow'">
            {{ item.status === 'cooked' ? '已做完' : '待做' }}
          </span>
          <button class="btn btn-sm" @click="router.push('/menu')">返回菜单</button>
        </div>
      </div>
    </div>

    <div v-if="msg" class="card" style="background: var(--brand-soft); border-color: var(--brand)">{{ msg }}</div>
    <div v-if="err" class="card" style="background: var(--red-bg); border-color: #fecaca; color: var(--red)">{{ err }}</div>

    <div class="grid grid-2">
      <div class="card">
        <div class="card-title">
          <span>🥗 食材用量与人份换算</span>
          <div class="row-flex">
            <button v-for="s in [1, 2, 3, 4]" :key="s" class="tab-btn" :class="{ active: servings === s }" @click="recalcServings(s)">
              {{ s }} 人份
            </button>
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>食材</th><th>实际用量</th><th>当前库存</th><th>状态</th></tr>
            </thead>
            <tbody>
              <tr v-for="(ing, idx) in editedIngredients" :key="idx">
                <td>
                  {{ ing.name }}
                  <span v-if="ing.is_seasoning" class="badge badge-gray" style="margin-left: 4px">调料豁免</span>
                </td>
                <td>
                  <div class="row-flex">
                    <input v-model.number="ing.qty" type="number" step="0.5" min="0" class="input" style="width: 76px" />
                    <span>{{ ing.unit }}</span>
                  </div>
                </td>
                <td>{{ ing.is_seasoning ? '不计入' : `${ing.have} ${ing.unit}` }}</td>
                <td>
                  <span class="badge" :class="ing.is_seasoning || Number(ing.have) + 1e-6 >= Number(ing.qty) ? 'badge-green' : 'badge-red'">
                    {{ ing.is_seasoning ? '豁免' : Number(ing.have) + 1e-6 >= Number(ing.qty) ? '充足' : '不足' }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="row-flex" style="margin-top: 14px">
          <button v-if="item.status !== 'cooked'" class="btn btn-primary" :disabled="!canConfirmCook" @click="confirmCook">
            🔥 确认做了，扣掉食材
          </button>
          <button v-else class="btn btn-warn" @click="undoCook">↩️ 撤销，食材放回</button>
          <button v-if="missingList.length" class="btn" @click="addMissingToShopping">
            🛒 将 {{ missingList.length }} 项缺料加入采购清单
          </button>
        </div>
        <div v-if="!canConfirmCook && item.status !== 'cooked'" style="font-size: 12px; color: var(--red); margin-top: 8px">
          主料不够，先去采购清单补齐再来。
        </div>
      </div>

      <div class="card">
        <div class="card-title"><span>📋 烹饪步骤</span></div>
        <ol v-if="item.steps && item.steps.length" style="padding-left: 20px; margin: 0; display: grid; gap: 10px">
          <li v-for="(st, i) in item.steps" :key="i">{{ st }}</li>
        </ol>
        <div v-else class="empty-box">暂无步骤说明，可在后台菜谱库补充</div>
      </div>
    </div>
  </div>
</template>
