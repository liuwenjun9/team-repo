<script setup>
import { computed, onMounted, ref } from 'vue'
import { api } from '../api/client'

const list = ref([])
const keyword = ref('')
const page = ref(1)
const pageSize = 8
const editing = ref(null)
const preview = ref(null)
const notice = ref('')

const filtered = computed(() => {
  const k = keyword.value.trim()
  return k ? list.value.filter((r) => r.name.includes(k) || JSON.stringify(r.ingredients).includes(k)) : list.value
})

const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize)))

async function load() {
  list.value = await api.getRecipes()
}

function openCreate() {
  editing.value = {
    id: null,
    name: '',
    category: '家常菜',
    cook_minutes: 15,
    default_servings: 2,
    ingredients: ['青椒|2|个'],
    steps: ['备菜清洗', '下锅翻炒调味出锅']
  }
}

function openEdit(r) {
  editing.value = { ...r, ingredients: [...(r.ingredients || [])], steps: [...(r.steps || [])] }
}

async function save() {
  const f = editing.value
  if (!f.name.trim()) return
  const payload = {
    ...f,
    ingredients: f.ingredients.filter((x) => x.trim()),
    steps: f.steps.filter((x) => x.trim())
  }
  if (f.id) await api.editRecipe(f.id, payload)
  else await api.addRecipe(payload)
  editing.value = null
  notice.value = `已保存菜谱「${f.name}」，已同步进入前台菜单候选池。`
  await load()
}

async function remove(r) {
  if (!confirm(`确认删除菜谱「${r.name}」吗？若已被菜单引用，将一并清理候选关系。`)) return
  const res = await api.deleteRecipe(r.id)
  if (res.referenced_menus > 0) {
    notice.value = `菜谱「${r.name}」曾被 ${res.referenced_menus} 条菜单引用，已完成删除。`
  }
  await load()
}

onMounted(load)
</script>

<template>
  <div class="grid" style="gap: 14px">
    <div class="card">
      <div class="row-flex" style="justify-content: space-between">
        <input v-model="keyword" class="input" style="max-width: 240px" placeholder="搜索菜名或食材..." @input="page = 1" />
        <button class="btn btn-primary" @click="openCreate">+ 新增菜谱</button>
      </div>
    </div>

    <div v-if="notice" class="card" style="background: var(--brand-soft); border-color: var(--brand)">{{ notice }}</div>

    <div class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>菜名</th><th>分类</th><th>时长</th><th>默认人份</th><th>所需食材（调料不计齐全度）</th><th>操作</th></tr>
          </thead>
          <tbody>
            <tr v-for="r in paged" :key="r.id">
              <td><strong>{{ r.name }}</strong></td>
              <td>{{ r.category }}</td>
              <td>{{ r.cook_minutes }} 分钟</td>
              <td>{{ r.default_servings }} 人份</td>
              <td style="font-size: 12px">{{ (r.ingredients || []).join('、') }}</td>
              <td>
                <div class="row-flex">
                  <button class="btn btn-sm" @click="preview = r">预览</button>
                  <button class="btn btn-sm" @click="openEdit(r)">编辑</button>
                  <button class="btn btn-sm btn-danger" @click="remove(r)">删除</button>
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
        <div class="card-title"><span>{{ editing.id ? '编辑菜谱' : '新增菜谱' }}</span></div>
        <div class="grid" style="gap: 10px">
          <div class="grid grid-2">
            <label>菜名 <input v-model="editing.name" class="input" /></label>
            <label>分类 <input v-model="editing.category" class="input" /></label>
          </div>
          <div class="grid grid-2">
            <label>耗时（分钟） <input v-model.number="editing.cook_minutes" type="number" min="1" class="input" /></label>
            <label>默认人份 <input v-model.number="editing.default_servings" type="number" min="1" class="input" /></label>
          </div>
          <div>
            <div class="row-flex" style="justify-content: space-between; margin-bottom: 6px">
              <strong>所需食材（格式：名称|数量|单位）</strong>
              <button class="btn btn-sm" @click="editing.ingredients.push('')">+ 加食材</button>
            </div>
            <div v-for="(_ing, i) in editing.ingredients" :key="i" class="row-flex" style="margin-bottom: 6px">
              <input v-model="editing.ingredients[i]" class="input" style="flex: 1" placeholder="如 西红柿|2|个" />
              <button class="btn btn-sm btn-danger" @click="editing.ingredients.splice(i, 1)">删</button>
            </div>
          </div>
          <div>
            <div class="row-flex" style="justify-content: space-between; margin-bottom: 6px">
              <strong>烹饪步骤</strong>
              <button class="btn btn-sm" @click="editing.steps.push('')">+ 加步骤</button>
            </div>
            <div v-for="(_st, i) in editing.steps" :key="i" class="row-flex" style="margin-bottom: 6px">
              <input v-model="editing.steps[i]" class="input" style="flex: 1" placeholder="步骤说明" />
              <button class="btn btn-sm btn-danger" @click="editing.steps.splice(i, 1)">删</button>
            </div>
          </div>
        </div>
        <div class="row-flex" style="justify-content: flex-end; margin-top: 14px">
          <button class="btn" @click="editing = null">取消</button>
          <button class="btn btn-primary" @click="save">保存菜谱</button>
        </div>
      </div>
    </div>

    <div v-if="preview" class="modal-mask" @click.self="preview = null">
      <div class="modal-box">
        <div class="card-title">
          <span>{{ preview.name }}（{{ preview.cook_minutes }} 分钟 · {{ preview.default_servings }} 人份）</span>
          <button class="btn btn-sm" @click="preview = null">关闭</button>
        </div>
        <div><strong>食材：</strong>{{ (preview.ingredients || []).join('、') }}</div>
        <ol style="margin-top: 10px">
          <li v-for="(s, i) in preview.steps" :key="i">{{ s }}</li>
        </ol>
      </div>
    </div>
  </div>
</template>
