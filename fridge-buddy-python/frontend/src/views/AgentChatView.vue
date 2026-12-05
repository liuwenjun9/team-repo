<script setup>
import { ref } from 'vue'
import { api } from '../api/client'

const input = ref('')
const busy = ref(false)
const messages = ref([
  {
    role: 'assistant',
    reply: '你好！我能帮你看看什么快过期了、排 3 天的菜单、列采购清单，也能记住你不吃什么。要改库存的事，我会先让你确认。',
    tool_calls: []
  }
])

const quickPrompts = [
  '今晚吃什么',
  '有哪些快坏的临期食材',
  '青椒用完了',
  '入库西红柿2个、鸡蛋6个',
  '我不吃香菜',
  '生成购物清单',
  '看看本月浪费统计',
  '月度小结'
]

async function send(textArg = null) {
  const txt = (textArg ?? input.value).trim()
  if (!txt || busy.value) return
  input.value = ''
  messages.value.push({ role: 'user', reply: txt })
  busy.value = true
  try {
    const res = await api.agentChat({ text: txt })
    messages.value.push({ role: 'assistant', ...res, handled: false })
  } catch (e) {
    messages.value.push({ role: 'assistant', reply: `调用失败：${e.message}` })
  } finally {
    busy.value = false
  }
}

async function confirmAction(msg, accept) {
  msg.handled = true
  if (!accept) {
    messages.value.push({ role: 'assistant', reply: '已取消本次写操作，库存未发生变更。' })
    return
  }
  busy.value = true
  try {
    const res = await api.agentChat({ confirm: true, pending_action: msg.pending_action })
    messages.value.push({ role: 'assistant', ...res })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="grid" style="gap: 14px">
    <div class="card">
      <div class="card-title">
        <span>💬 智能体对话（贯穿入口 · 写操作确认卡片）</span>
        <span class="badge badge-green">9 工具直连</span>
      </div>
      <div class="tabs">
        <button v-for="q in quickPrompts" :key="q" class="tab-btn" @click="send(q)">{{ q }}</button>
      </div>
    </div>

    <div class="card" style="min-height: 360px; display: flex; flex-direction: column; gap: 12px">
      <div style="flex: 1; display: flex; flex-direction: column; gap: 12px; max-height: 520px; overflow-y: auto">
        <div
          v-for="(m, idx) in messages"
          :key="idx"
          :style="{
            alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
            maxWidth: '88%',
            background: m.role === 'user' ? 'var(--brand)' : 'var(--bg)',
            color: m.role === 'user' ? '#fff' : 'var(--text)',
            border: m.role === 'user' ? 'none' : '1px solid var(--border)',
            borderRadius: '12px',
            padding: '10px 14px'
          }"
        >
          <div style="white-space: pre-wrap">{{ m.reply }}</div>

          <div v-if="m.tool_calls && m.tool_calls.length" style="margin-top: 8px; font-size: 12px; color: var(--muted)">
            <span v-for="(tc, ti) in m.tool_calls" :key="ti" class="badge badge-gray" style="margin-right: 6px">
              🔧 工具: {{ tc.tool }}({{ JSON.stringify(tc.args) }})
            </span>
          </div>

          <div
            v-if="m.requires_confirmation && m.pending_action && !m.handled"
            style="margin-top: 10px; padding: 12px; background: #fff; border: 1px solid var(--brand); border-radius: 10px; color: var(--text)"
          >
            <div style="font-weight: 700; color: var(--brand)">⚠️ {{ m.pending_action.title }}</div>
            <div style="font-size: 13px; margin: 6px 0 10px">{{ m.pending_action.summary }}</div>
            <div class="row-flex">
              <button class="btn btn-sm btn-primary" :disabled="busy" @click="confirmAction(m, true)">确认执行</button>
              <button class="btn btn-sm" :disabled="busy" @click="confirmAction(m, false)">取消</button>
            </div>
          </div>

          <details v-if="m.data && Object.keys(m.data).length" style="margin-top: 6px; font-size: 12px">
            <summary style="cursor: pointer; color: var(--brand)">查看工具返回数据</summary>
            <pre style="white-space: pre-wrap; margin: 6px 0 0; font-size: 11px">{{ JSON.stringify(m.data, null, 2) }}</pre>
          </details>
        </div>
      </div>

      <form class="row-flex" style="margin-top: 8px" @submit.prevent="send()">
        <input v-model="input" class="input" style="flex: 1" placeholder="例如：今晚吃什么 / 青椒用完了 / 入库西红柿2个 / 我不吃香菜" />
        <button class="btn btn-primary" type="submit" :disabled="busy">{{ busy ? '处理中...' : '发送' }}</button>
      </form>
    </div>
  </div>
</template>
