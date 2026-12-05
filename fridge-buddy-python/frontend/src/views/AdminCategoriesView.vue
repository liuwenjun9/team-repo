<script setup>
import { computed, onMounted, ref } from 'vue'
import { api } from '../api/client'

const list = ref([])
const keyword = ref('')
const page = ref(1)
const pageSize = 8
const editing = ref(null)

const filtered = computed(() => {
  const k = keyword.value.trim()
  return k ? list.value.filter((c) => c.name.includes(k) || c.purchase_zone.includes(k)) : list.value
})

const paged = computed(() => {
  const start = (page.value - 1) * pageSize
  return filtered.value.slice(start, start + pageSize)
})

const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize)))

async function load() {
  list.value = await api.getCategories()
}

function openCreate() {
  editing.value = { id: null, name: '', icon: '🥬', default_shelf_life_days: 7, default_zone: '冷藏', purchase_zone: '蔬果', staple_threshold: 0 }
}

function openEdit(c) {
  editing.value = { ...c }
}

async function save() {
  const f = editing.value
  if (!f.name.trim()) return
  if (!confirm(`确认保存品类「${f.name}」？改动将直接影响前台到期推算、采购分区和常备品汇总。`)) return
  if (f.id) await api.editCategory(f.id, f)
  else await api.addCategory(f)
  editing.value = null
  await load()
}

async function remove(c) {
  if (!confirm(`确认删除品类「${c.name}」吗？`)) return
  await api.deleteCategory(c.id)
  await load()
}

onMounted(load)
</script>

<template>
  <div class="grid" style="gap: 14px">
    <div class="card">
      <div class="row-flex" style="justify-content: space-between">
        <input v-model="keyword" class="input" style="max-width: 240px" placeholder="搜索品类或采购分区..." @input="page = 1" />
        <button class="btn btn-primary" @click="openCreate">+ 新增品类规则</button>
      </div>
    </div>

    <div class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>图标</th><th>品类名称</th><th>默认保质期(天)</th><th>默认存放区</th><th>超市采购区</th><th>常备品阈值</th><th>操作</th></tr>
          </thead>
          <tbody>
            <tr v-for="c in paged" :key="c.id">
              <td>{{ c.icon }}</td>
              <td><strong>{{ c.name }}</strong></td>
              <td>{{ c.default_shelf_life_days }} 天</td>
              <td>{{ c.default_zone }}</td>
              <td>{{ c.purchase_zone }}</td>
              <td>{{ c.staple_threshold > 0 ? c.staple_threshold : '不监控' }}</td>
              <td>
                <div class="row-flex">
                  <button class="btn btn-sm" @click="openEdit(c)">编辑</button>
                  <button class="btn btn-sm btn-danger" @click="remove(c)">删除</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="row-flex" style="justify-content: flex-end; margin-top: 12px">
        <button class="btn btn-sm" :disabled="page <= 1" @click="page--">上一页</button>
        <span style="font-size: 12px; color: var(--muted)">第 {{ page }} / {{ totalPages }} 页</span>
        <button class="btn btn-sm" :disabled="page >= totalPages" @click="page++">下一页</button>
      </div>
    </div>

    <div v-if="editing" class="modal-mask" @click.self="editing = null">
      <div class="modal-box">
        <div class="card-title"><span>{{ editing.id ? '编辑品类规则' : '新增品类规则' }}</span></div>
        <div class="grid" style="gap: 10px">
          <div class="grid grid-2">
            <label>品类名称 <input v-model="editing.name" class="input" /></label>
            <label>图标 <input v-model="editing.icon" class="input" /></label>
          </div>
          <div class="grid grid-2">
            <label>默认保质期（天） <input v-model.number="editing.default_shelf_life_days" type="number" min="1" class="input" /></label>
            <label>常备品阈值（0=不监控） <input v-model.number="editing.staple_threshold" type="number" min="0" step="0.5" class="input" /></label>
          </div>
          <div class="grid grid-2">
            <label>默认存放区
              <select v-model="editing.default_zone" class="select">
                <option value="冷藏">冷藏</option><option value="冷冻">冷冻</option><option value="常温">常温</option><option value="门架">门架</option>
              </select>
            </label>
            <label>超市采购分区 <input v-model="editing.purchase_zone" class="input" /></label>
          </div>
        </div>
        <div class="row-flex" style="justify-content: flex-end; margin-top: 14px">
          <button class="btn" @click="editing = null">取消</button>
          <button class="btn btn-primary" @click="save">保存</button>
        </div>
      </div>
    </div>
  </div>
</template>
