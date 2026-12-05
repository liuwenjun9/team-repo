<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from './api/client'

const route = useRoute()
const router = useRouter()

const frontNav = [
  { to: '/', label: '首页', code: 'P1', icon: '🏠' },
  { to: '/agent', label: '智能体对话', code: 'P2', icon: '💬' },
  { to: '/inventory', label: '我的冰箱', code: 'P3', icon: '🧊' },
  { to: '/intake', label: '拍照入库', code: 'P4', icon: '📷' },
  { to: '/menu', label: '菜单编排', code: 'P5', icon: '🍲' },
  { to: '/shopping', label: '采购清单', code: 'P7', icon: '🛒' },
  { to: '/stats', label: '数据统计', code: 'P8', icon: '📊' }
]

const adminNav = [
  { to: '/admin', label: '数据总览', code: 'P9', icon: '📈' },
  { to: '/admin/categories', label: '食材库管理', code: 'P10', icon: '🥬' },
  { to: '/admin/recipes', label: '菜谱库管理', code: 'P11', icon: '📖' },
  { to: '/admin/recognitions', label: '识别记录', code: 'P12', icon: '🔎' },
  { to: '/admin/logs', label: '操作日志', code: 'P13', icon: '📝' }
]

const isAdmin = computed(() => route.path.startsWith('/admin'))
const currentNav = computed(() => (isAdmin.value ? adminNav : frontNav))

const showConfig = ref(false)
const configForm = ref({
  api_key: '',
  api_base: '',
  model: '',
  fallback_api_key: '',
  fallback_api_base: '',
  fallback_model: '',
  max_cook_minutes: 25
})
const hasApiKey = ref(false)
const toast = ref('')

function showMsg(msg) {
  toast.value = msg
  setTimeout(() => {
    if (toast.value === msg) toast.value = ''
  }, 2600)
}

async function loadCfg() {
  try {
    const cfg = await api.getConfig()
    hasApiKey.value = !!cfg.has_api_key
    configForm.value.api_base = cfg.api_base || ''
    configForm.value.model = cfg.model || ''
    configForm.value.fallback_api_base = cfg.fallback_api_base || ''
    configForm.value.fallback_model = cfg.fallback_model || ''
    configForm.value.max_cook_minutes = cfg.max_cook_minutes || 25
  } catch {
    // ignore
  }
}

async function saveCfg() {
  await api.saveConfig(configForm.value)
  showConfig.value = false
  configForm.value.api_key = ''
  configForm.value.fallback_api_key = ''
  await loadCfg()
  showMsg('配置已保存到本地 data/config.json')
}

async function resetDemo() {
  await api.demoSeed()
  showMsg('已载入演示模式数据（20 条食材 + 12 道菜谱）')
  router.replace(route.fullPath)
  window.dispatchEvent(new CustomEvent('fridge-refresh'))
}

function switchMode(mode) {
  if (mode === 'admin') router.push('/admin')
  else router.push('/')
}

onMounted(loadCfg)
</script>

<template>
  <div class="app-shell">
    <aside class="sidebar">
      <div class="brand-box">
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-label="冰箱管家标志">
          <rect x="4" y="2" width="18" height="24" rx="4" stroke="#2f6b52" stroke-width="2" />
          <line x1="4" y1="11" x2="22" y2="11" stroke="#2f6b52" stroke-width="2" />
          <path d="M18 7 C22 4, 26 7, 23 11 C21 11, 18 9, 18 7 Z" fill="#a9c9b6" stroke="#2f6b52" stroke-width="1.3" />
          <circle cx="20" cy="21" r="4.5" fill="#ffffff" stroke="#2f6b52" stroke-width="1.5" />
          <path d="M20 18.8 V21 L21.6 22" stroke="#2f6b52" stroke-width="1.4" stroke-linecap="round" />
        </svg>
        <div>
          <div class="brand-title">冰箱管家</div>
          <div class="brand-sub">数据只留在这台电脑</div>
        </div>
      </div>

      <div class="mode-switch">
        <button class="mode-btn" :class="{ active: !isAdmin }" @click="switchMode('front')">前台 8 页</button>
        <button class="mode-btn" :class="{ active: isAdmin }" @click="switchMode('admin')">后台 5 页</button>
      </div>

      <nav class="nav-list">
        <router-link v-for="item in currentNav" :key="item.to" :to="item.to" class="nav-item" :exact="item.to === '/' || item.to === '/admin'">
          <span>{{ item.icon }}</span>
          <span>{{ item.label }}</span>
        </router-link>
      </nav>

      <div style="font-size: 11px; color: var(--muted); padding: 8px; border-top: 1px solid var(--border)">
        当前：{{ hasApiKey ? '已接入模型' : '演示数据' }}
      </div>
    </aside>

    <div class="main-area">
      <header class="topbar">
        <div class="row-flex">
          <span class="topbar-title">{{ route.meta?.title || '冰箱管家' }}</span>
          <span v-if="isAdmin" class="badge badge-gray">数据维护</span>
        </div>
        <div class="topbar-actions">
          <button class="btn btn-sm" @click="switchMode(isAdmin ? 'front' : 'admin')">
            {{ isAdmin ? '返回前台' : '进入后台' }}
          </button>
          <button class="btn btn-sm" @click="resetDemo">跳过，先看看 / 重置演示</button>
          <button class="btn btn-sm btn-primary" @click="showConfig = true">模型与设置</button>
        </div>
      </header>

      <div v-if="toast" style="margin: 12px 20px 0; padding: 10px 14px; border-radius: 8px; background: var(--brand-soft); color: var(--brand); font-weight: 600">
        {{ toast }}
      </div>

      <main class="page-content">
        <router-view />
      </main>
    </div>

    <nav class="mobile-nav">
      <router-link v-for="item in currentNav" :key="item.to" :to="item.to">
        <div>{{ item.icon }}</div>
        <div>{{ item.label }}</div>
      </router-link>
    </nav>

    <div v-if="showConfig" class="modal-mask" @click.self="showConfig = false">
      <div class="modal-box">
        <div class="card-title">
          <span>本地模型与烹饪参数设置</span>
          <button class="btn btn-sm" @click="showConfig = false">关闭</button>
        </div>
        <p style="font-size: 12px; color: var(--muted); margin-top: 0">
          密钥只存在这台电脑，不会上传。不填也能用演示数据把功能走一遍。
        </p>
        <div class="grid" style="gap: 10px">
          <label>
            <div style="font-size: 12px; font-weight: 600">主模型 API Base（OpenAI 兼容）</div>
            <input v-model="configForm.api_base" class="input" placeholder="如 https://api.openai.com/v1" />
          </label>
          <label>
            <div style="font-size: 12px; font-weight: 600">主模型 API Key（留空表示保留当前）</div>
            <input v-model="configForm.api_key" type="password" class="input" :placeholder="hasApiKey ? '已配置（输入新值可覆盖）' : '可选填'" />
          </label>
          <label>
            <div style="font-size: 12px; font-weight: 600">主模型名称</div>
            <input v-model="configForm.model" class="input" placeholder="如 gpt-4o-mini" />
          </label>
          <label>
            <div style="font-size: 12px; font-weight: 600">备用模型 API Base（超时 15s 自动切换）</div>
            <input v-model="configForm.fallback_api_base" class="input" placeholder="可选" />
          </label>
          <label>
            <div style="font-size: 12px; font-weight: 600">备用模型 API Key / 模型名</div>
            <div class="grid grid-2">
              <input v-model="configForm.fallback_api_key" type="password" class="input" placeholder="备用 Key（可选）" />
              <input v-model="configForm.fallback_model" class="input" placeholder="备用模型名" />
            </div>
          </label>
          <label>
            <div style="font-size: 12px; font-weight: 600">默认烹饪时长上限（分钟）</div>
            <input v-model.number="configForm.max_cook_minutes" type="number" min="5" max="120" class="input" />
          </label>
        </div>
        <div class="row-flex" style="justify-content: flex-end; margin-top: 16px">
          <button class="btn" @click="showConfig = false">取消</button>
          <button class="btn btn-primary" @click="saveCfg">保存配置</button>
        </div>
      </div>
    </div>
  </div>
</template>
