<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../api/client'

const route = useRoute()
const items = ref([])
const categories = ref([])
const zone = ref('')
const level = ref(String(route.query.level || ''))
const keyword = ref('')

const showAdd = ref(false)
const addForm = ref({ name: '', category: '叶菜', quantity: 1, unit: '个', zone: '冷藏', unit_price: 2.0, expire_days: 3 })

const editTarget = ref(null)
const actionModal = ref({ open: false, type: 'consume', item: null, quantity: 1, reason: '过期变质' })

const zones = ['', '冷藏', '冷冻', '常温', '门架']
const levels = [
  { val: '', label: '全部状态' },
  { val: 'red', label: '3 天内到期' },
  { val: 'yellow', label: '黄档提醒 (4-7天)' },
  { val: 'green', label: '绿档充足 (>7天)' }
]

async function load() {
  const [list, cats] = await Promise.all([
    api.getItems({ zone: zone.value, level: level.value, keyword: keyword.value, sort: 'days' }),
    api.getCategories()
  ])
  items.value = list
  categories.value = cats
}

watch(() => route.query.level, (v) => {
  level.value = String(v || '')
  load()
})

async function submitAdd() {
  if (!addForm.value.name.trim()) return
  await api.addItemsBatch([addForm.value])
  showAdd.value = false
  addForm.value = { name: '', category: '叶菜', quantity: 1, unit: '个', zone: '冷藏', unit_price: 2.0, expire_days: 3 }
  await load()
}

function openEdit(it) {
  editTarget.value = { ...it }
}

async function saveEdit() {
  const t = editTarget.value
  await api.patchItem(t.id, {
    qty: Number(t.qty),
    expire_at: t.expire_at,
    zone: t.zone,
    category: t.category,
    unit_price: Number(t.unit_price)
  })
  editTarget.value = null
  await load()
}

async function removeBatch(it) {
  if (!confirm(`确认删除批次「${it.name}」吗？`)) return
  await api.deleteItem(it.id)
  await load()
}

function openAction(type, it) {
  actionModal.value = { open: true, type, item: it, quantity: Math.min(1, Number(it.qty)), reason: '过期变质' }
}

async function submitAction() {
  const m = actionModal.value
  if (m.type === 'consume') {
    await api.consumeItem(m.item.id, Number(m.quantity))
  } else {
    await api.discardItem(m.item.id, Number(m.quantity), m.reason)
  }
  actionModal.value.open = false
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
        <div class="tabs">
          <button v-for="z in zones" :key="z || 'all'" class="tab-btn" :class="{ active: zone === z }" @click="zone = z; load()">
            {{ z || '全部分区' }}
          </button>
        </div>
        <button class="btn btn-primary btn-sm" @click="showAdd = true">+ 手动添加批次</button>
      </div>
      <div class="row-flex">
        <input v-model="keyword" class="input" style="max-width: 220px" placeholder="搜索食材名称..." @input="load" />
        <div class="tabs">
          <button v-for="lv in levels" :key="lv.val" class="tab-btn" :class="{ active: level === lv.val }" @click="level = lv.val; load()">
            {{ lv.label }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="!items.length" class="card empty-box">暂无符合条件的在库食材</div>

    <div class="grid grid-3">
      <div
        v-for="it in items"
        :key="it.id"
        class="card"
        :style="{ borderLeft: `4px solid ${it.days_left <= 3 ? 'var(--red)' : it.days_left <= 7 ? 'var(--yellow)' : 'var(--green)'}` }"
      >
        <div class="row-flex" style="justify-content: space-between">
          <div>
            <strong style="font-size: 16px">{{ it.name }}</strong>
            <span style="font-size: 12px; color: var(--muted); margin-left: 6px">{{ it.category }}</span>
          </div>
          <span class="badge" :class="`badge-${it.level}`">
            {{ it.days_left < 0 ? `已过期 ${-it.days_left} 天` : `剩 ${it.days_left} 天` }}
          </span>
        </div>

        <div style="margin: 10px 0; font-size: 13px; color: var(--muted)">
          <div>余量：<strong>{{ it.qty }} {{ it.unit }}</strong> · 位置：{{ it.zone }}</div>
          <div>到期：{{ it.expire_at }} · 单价：¥{{ it.unit_price }}</div>
        </div>

        <div class="row-flex">
          <button class="btn btn-sm btn-primary" @click="openAction('consume', it)">用掉</button>
          <button class="btn btn-sm btn-danger" @click="openAction('discard', it)">丢弃</button>
          <button class="btn btn-sm" @click="openEdit(it)">编辑</button>
          <button class="btn btn-sm" @click="removeBatch(it)">删除</button>
        </div>
      </div>
    </div>

    <div v-if="showAdd" class="modal-mask" @click.self="showAdd = false">
      <div class="modal-box">
        <div class="card-title"><span>新增食材批次</span></div>
        <div class="grid" style="gap: 10px">
          <input v-model="addForm.name" class="input" placeholder="食材名（如 青椒）" />
          <div class="grid grid-2">
            <select v-model="addForm.category" class="select">
              <option v-for="c in categories" :key="c.id" :value="c.name">{{ c.icon }} {{ c.name }}</option>
            </select>
            <select v-model="addForm.zone" class="select">
              <option value="冷藏">冷藏</option>
              <option value="冷冻">冷冻</option>
              <option value="常温">常温</option>
              <option value="门架">门架</option>
            </select>
          </div>
          <div class="grid grid-3">
            <input v-model.number="addForm.quantity" type="number" step="0.5" class="input" placeholder="数量" />
            <input v-model="addForm.unit" class="input" placeholder="单位" />
            <input v-model.number="addForm.expire_days" type="number" class="input" placeholder="保质天数" />
          </div>
          <input v-model.number="addForm.unit_price" type="number" step="0.5" class="input" placeholder="参考单价（元）" />
        </div>
        <div class="row-flex" style="justify-content: flex-end; margin-top: 14px">
          <button class="btn" @click="showAdd = false">取消</button>
          <button class="btn btn-primary" @click="submitAdd">确认入库</button>
        </div>
      </div>
    </div>

    <div v-if="editTarget" class="modal-mask" @click.self="editTarget = null">
      <div class="modal-box">
        <div class="card-title"><span>编辑批次：{{ editTarget.name }}</span></div>
        <div class="grid" style="gap: 10px">
          <label>数量 <input v-model.number="editTarget.qty" type="number" step="0.5" class="input" /></label>
          <label>到期日 <input v-model="editTarget.expire_at" type="date" class="input" /></label>
          <label>存放区
            <select v-model="editTarget.zone" class="select">
              <option value="冷藏">冷藏</option><option value="冷冻">冷冻</option><option value="常温">常温</option><option value="门架">门架</option>
            </select>
          </label>
          <label>单价（元） <input v-model.number="editTarget.unit_price" type="number" step="0.5" class="input" /></label>
        </div>
        <div class="row-flex" style="justify-content: flex-end; margin-top: 14px">
          <button class="btn" @click="editTarget = null">取消</button>
          <button class="btn btn-primary" @click="saveEdit">保存修改</button>
        </div>
      </div>
    </div>

    <div v-if="actionModal.open" class="modal-mask" @click.self="actionModal.open = false">
      <div class="modal-box">
        <div class="card-title">
          <span>{{ actionModal.type === 'consume' ? '记录消耗（不算浪费）' : '记录丢弃（计入浪费）' }}：{{ actionModal.item.name }}</span>
        </div>
        <div class="grid" style="gap: 10px">
          <label>数量（最多 {{ actionModal.item.qty }} {{ actionModal.item.unit }}）
            <input v-model.number="actionModal.quantity" type="number" step="0.5" min="0.1" :max="actionModal.item.qty" class="input" />
          </label>
          <label v-if="actionModal.type === 'discard'">丢弃原因
            <select v-model="actionModal.reason" class="select">
              <option value="过期变质">过期变质</option>
              <option value="买太多吃不完">买太多吃不完</option>
              <option value="保存不当坏掉">保存不当坏掉</option>
              <option value="味道不合">味道不合</option>
            </select>
          </label>
        </div>
        <div class="row-flex" style="justify-content: flex-end; margin-top: 14px">
          <button class="btn" @click="actionModal.open = false">取消</button>
          <button class="btn" :class="actionModal.type === 'consume' ? 'btn-primary' : 'btn-danger'" @click="submitAction">确认</button>
        </div>
      </div>
    </div>
  </div>
</template>
