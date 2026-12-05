<script setup>
import { onMounted, ref } from 'vue'
import { api } from '../api/client'

const list = ref([])
const status = ref('')
const detail = ref(null)

async function load() {
  list.value = await api.getRecognitions(status.value)
}

onMounted(load)
</script>

<template>
  <div class="grid" style="gap: 14px">
    <div class="card" style="background: var(--brand-soft); border-color: var(--brand)">
      <strong>🔒 AI 能力与隐私边界说明：</strong>
      前台拍照上传仅将压缩图传给多模态模型识别，<strong>传完即弃</strong>，本机与云端均不保留原图；无 API Key 时自动标记为 <code>demo</code> 演示识别。
    </div>

    <div class="card">
      <div class="tabs">
        <button class="tab-btn" :class="{ active: status === '' }" @click="status = ''; load()">全部</button>
        <button class="tab-btn" :class="{ active: status === 'success' }" @click="status = 'success'; load()">真实识别 (success)</button>
        <button class="tab-btn" :class="{ active: status === 'demo' }" @click="status = 'demo'; load()">演示识别 (demo)</button>
        <button class="tab-btn" :class="{ active: status === 'failed' }" @click="status = 'failed'; load()">降级/失败 (failed)</button>
      </div>
    </div>

    <div class="card">
      <div v-if="!list.length" class="empty-box">暂无识别记录</div>
      <div v-else class="table-wrap">
        <table>
          <thead>
            <tr><th>记录 ID</th><th>时间</th><th>状态</th><th>候选数</th><th>已确认入库</th><th>操作</th></tr>
          </thead>
          <tbody>
            <tr v-for="r in list" :key="r.id">
              <td><code>{{ r.id }}</code></td>
              <td>{{ r.created_at }}</td>
              <td>
                <span class="badge" :class="r.status === 'success' ? 'badge-green' : r.status === 'demo' ? 'badge-yellow' : 'badge-red'">
                  {{ r.status }}
                </span>
              </td>
              <td>{{ (r.result || []).length }} 项</td>
              <td>{{ r.confirmed_count }} 项</td>
              <td><button class="btn btn-sm" @click="detail = r">查看候选详情</button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="detail" class="modal-mask" @click.self="detail = null">
      <div class="modal-box">
        <div class="card-title">
          <span>识别候选详情（{{ detail.status }}）</span>
          <button class="btn btn-sm" @click="detail = null">关闭</button>
        </div>
        <pre style="white-space: pre-wrap; font-size: 12px; background: var(--bg); padding: 12px; border-radius: 8px">{{ JSON.stringify(detail.result, null, 2) }}</pre>
      </div>
    </div>
  </div>
</template>
