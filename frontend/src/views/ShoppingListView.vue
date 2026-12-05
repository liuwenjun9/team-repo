<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { api } from '../api/client'

const list = ref([])
const newItem = ref({ name: '', qty: '1', zone: '蔬果' })
const msg = ref('')

const grouped = computed(() => {
  const map = {}
  for (const it of list.value) {
    const z = it.zone || '其他'
    if (!map[z]) map[z] = []
    map[z].push(it)
  }
  return Object.entries(map)
})

async function load() {
  list.value = await api.getShopping()
}

async function addManual() {
  if (!newItem.value.name.trim()) return
  const res = await api.addShopping(newItem.value)
  if (res.duplicate) msg.value = `「${newItem.value.name}」已在清单中，未重复添加`
  else msg.value = ''
  newItem.value = { name: '', qty: '1', zone: '蔬果' }
  await load()
}

async function syncFromMenu() {
  const res = await api.shoppingFromMenu()
  msg.value = `已同步菜单缺料与低库存常备品（更新 ${res.added} 项）`
  await load()
}

async function toggle(it) {
  await api.patchShopping(it.id, !it.checked)
  await load()
}

async function toItem(it) {
  const res = await api.shoppingToItem(it.id, {})
  msg.value = `「${it.name}」已按品类默认保质期入库（新增 ${res.added} 批）`
  await load()
}

async function del(it) {
  await api.deleteShopping(it.id)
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
        <span style="font-weight: 700">🛒 按超市分区排序 · 菜单缺料与常备品合并</span>
        <button class="btn btn-primary btn-sm" @click="syncFromMenu">🔄 从菜单与常备品刷新清单</button>
      </div>
      <form class="row-flex" @submit.prevent="addManual">
        <input v-model="newItem.name" class="input" style="max-width: 180px" placeholder="手动添加食材..." />
        <input v-model="newItem.qty" class="input" style="max-width: 90px" placeholder="数量" />
        <select v-model="newItem.zone" class="select" style="max-width: 120px">
          <option value="蔬果">蔬果区</option>
          <option value="冻品">冻品区</option>
          <option value="乳品">乳品区</option>
          <option value="粮油">粮油区</option>
          <option value="调味">调味区</option>
          <option value="其他">其他区</option>
        </select>
        <button class="btn" type="submit">+ 添加</button>
      </form>
    </div>

    <div v-if="msg" class="card" style="background: var(--brand-soft); border-color: var(--brand)">{{ msg }}</div>
    <div v-if="!list.length" class="card empty-box">购物清单为空，可点击上方按钮从菜单自动生成或手动添加</div>

    <div v-for="[zone, rows] in grouped" :key="zone" class="card">
      <div class="card-title"><span>📍 {{ zone }}区（{{ rows.length }} 项）</span></div>
      <div class="grid" style="gap: 8px">
        <div
          v-for="it in rows"
          :key="it.id"
          class="row-flex"
          style="justify-content: space-between; padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px"
        >
          <label class="row-flex" style="cursor: pointer">
            <input type="checkbox" :checked="!!it.checked" @change="toggle(it)" />
            <strong :style="{ textDecoration: it.checked ? 'line-through' : 'none', color: it.checked ? 'var(--muted)' : 'inherit' }">
              {{ it.name }} × {{ it.qty }}
            </strong>
            <span class="badge badge-gray">{{ it.source === 'staple' ? '常备补货' : it.source === 'manual' ? '手动' : '菜单缺料' }}</span>
          </label>
          <div class="row-flex">
            <button v-if="!it.checked" class="btn btn-sm btn-primary" @click="toItem(it)">一键入库</button>
            <button class="btn btn-sm btn-danger" @click="del(it)">删除</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
