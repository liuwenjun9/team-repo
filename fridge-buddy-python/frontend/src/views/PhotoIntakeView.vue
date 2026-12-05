<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api/client'

const router = useRouter()
const categories = ref([])
const candidates = ref([])
const recognitionId = ref(null)
const isDemo = ref(true)
const busy = ref(false)
const resultMsg = ref('')
const dupNotices = ref([])
const previewUrl = ref('')

async function compressImage(file) {
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('图片大小超过 5MB 限制')
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const maxW = 960
        const scale = Math.min(1, maxW / img.width)
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.75))
      }
      img.onerror = reject
      img.src = reader.result
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

async function onFilePick(e) {
  const file = e.target.files?.[0]
  if (!file) return
  busy.value = true
  resultMsg.value = ''
  try {
    const b64 = await compressImage(file)
    previewUrl.value = b64
    const res = await api.visionRecognize({ image_base64: b64 })
    candidates.value = res.candidates || []
    recognitionId.value = res.id
    isDemo.value = !!res.demo
  } catch (err) {
    resultMsg.value = err.message
  } finally {
    busy.value = false
  }
}

async function runDemoRecognize() {
  busy.value = true
  resultMsg.value = ''
  try {
    const res = await api.visionRecognize({})
    candidates.value = res.candidates || []
    recognitionId.value = res.id
    isDemo.value = !!res.demo
  } finally {
    busy.value = false
  }
}

function addManualRow() {
  candidates.value.push({
    name: '',
    qty: 1,
    unit: '个',
    category: '叶菜',
    zone: '冷藏',
    expire_at: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    unit_price: 2,
    confidence: 1.0,
    checked: true
  })
}

async function confirmIntake() {
  const picked = candidates.value.filter((c) => c.checked && c.name.trim())
  if (!picked.length) {
    resultMsg.value = '请至少勾选一项有效食材'
    return
  }
  const res = await api.addItemsBatch(
    picked.map((p) => ({ ...p, source: isDemo.value ? 'demo' : 'photo' })),
    recognitionId.value
  )
  dupNotices.value = res.duplicates || []
  resultMsg.value = `成功入库 ${res.added} 项！`
  candidates.value = []
  previewUrl.value = ''
}

onMounted(async () => {
  categories.value = await api.getCategories()
})
</script>

<template>
  <div class="grid" style="gap: 14px">
    <div class="card">
      <div class="card-title">
        <span>📷 拍照 / 手动批量入库（图片传完即弃，不留原图）</span>
        <span class="badge badge-gray">单次最多 20 项</span>
      </div>
      <div class="row-flex">
        <label class="btn btn-primary" style="cursor: pointer">
          选择食材照片 (≤5MB)
          <input type="file" accept="image/*" style="display: none" @change="onFilePick" />
        </label>
        <button class="btn" :disabled="busy" @click="runDemoRecognize">使用演示识别结果</button>
        <button class="btn" @click="addManualRow">+ 手动添加一行</button>
        <button v-if="candidates.length" class="btn" @click="candidates = []; previewUrl = ''">重新拍照</button>
      </div>
      <p style="font-size: 12px; color: var(--muted); margin: 8px 0 0">
        置信度 &lt; 0.6 的项会标黄并默认不勾选，请人工确认后勾选入库；无 API Key 时自动返回演示识别结果。
      </p>
    </div>

    <div v-if="resultMsg" class="card" style="background: var(--brand-soft); border-color: var(--brand)">
      <strong>{{ resultMsg }}</strong>
      <div v-if="dupNotices.length" style="font-size: 12px; margin-top: 6px">
        重复批次提醒：{{ dupNotices.join('；') }}
      </div>
      <div style="margin-top: 8px">
        <button class="btn btn-sm btn-primary" @click="router.push('/inventory')">前往我的冰箱查看 →</button>
      </div>
    </div>

    <div v-if="previewUrl" class="card">
      <div class="card-title"><span>本次识别临时预览（仅内存压缩，服务端不落盘）</span></div>
      <img :src="previewUrl" alt="临时预览" style="max-height: 180px; border-radius: 8px" />
    </div>

    <div v-if="candidates.length" class="card">
      <div class="card-title">
        <span>识别候选确认列表（已勾选 {{ candidates.filter((c) => c.checked).length }} 项）</span>
        <button class="btn btn-primary btn-sm" @click="confirmIntake">确认批量入库</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>入库</th>
              <th>置信度</th>
              <th>名称</th>
              <th>数量</th>
              <th>单位</th>
              <th>分类</th>
              <th>存放区</th>
              <th>到期日</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(c, i) in candidates"
              :key="i"
              :style="{ background: c.confidence < 0.6 ? 'var(--yellow-bg)' : 'transparent' }"
            >
              <td><input v-model="c.checked" type="checkbox" /></td>
              <td>
                <span class="badge" :class="c.confidence < 0.6 ? 'badge-yellow' : 'badge-green'">
                  {{ Math.round(c.confidence * 100) }}%
                </span>
              </td>
              <td><input v-model="c.name" class="input" style="min-width: 100px" /></td>
              <td><input v-model.number="c.qty" type="number" step="0.5" class="input" style="width: 72px" /></td>
              <td><input v-model="c.unit" class="input" style="width: 64px" /></td>
              <td>
                <select v-model="c.category" class="select" style="min-width: 90px">
                  <option v-for="cat in categories" :key="cat.id" :value="cat.name">{{ cat.name }}</option>
                </select>
              </td>
              <td>
                <select v-model="c.zone" class="select" style="min-width: 84px">
                  <option value="冷藏">冷藏</option><option value="冷冻">冷冻</option><option value="常温">常温</option><option value="门架">门架</option>
                </select>
              </td>
              <td><input v-model="c.expire_at" type="date" class="input" /></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
