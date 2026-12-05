<script setup>
import { onMounted, ref } from 'vue'
import { api } from '../api/client'

const list = ref([])
const level = ref('')
const since = ref('')

async function load() {
  list.value = await api.getLogs({ level: level.value, since: since.value })
}

async function clearAll() {
  if (!confirm('确认清空全部操作日志吗？此操作不可撤销。')) return
  await api.clearLogs()
  await load()
}

async function exportCsv() {
  const res = await api.exportLogs({ level: level.value, since: since.value })
  const blob = new Blob(['\ufeff' + res.csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `operation_logs_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

onMounted(load)
</script>

<template>
  <div class="grid" style="gap: 14px">
    <div class="card">
      <div class="row-flex" style="justify-content: space-between">
        <div class="row-flex">
          <select v-model="level" class="select" style="width: 140px" @change="load">
            <option value="">全部级别</option>
            <option value="info">info（常规）</option>
            <option value="warn">warn（丢弃/警示）</option>
          </select>
          <input v-model="since" type="date" class="input" style="width: 160px" @change="load" />
          <button class="btn btn-sm" @click="level = ''; since = ''; load()">重置筛选</button>
        </div>
        <div class="row-flex">
          <button class="btn btn-sm btn-primary" @click="exportCsv">导出当前筛选 CSV</button>
          <button class="btn btn-sm btn-danger" @click="clearAll">清空日志</button>
        </div>
      </div>
      <div style="font-size: 12px; color: var(--muted); margin-top: 8px">
        单机无登录模式：操作日志仅记录操作类型、详情与发生时间，不记录操作人字段。
      </div>
    </div>

    <div class="card">
      <div v-if="!list.length" class="empty-box">暂无匹配的操作日志</div>
      <div v-else class="table-wrap">
        <table>
          <thead>
            <tr><th>级别</th><th>操作类型</th><th>详情</th><th>发生时间</th></tr>
          </thead>
          <tbody>
            <tr v-for="l in list" :key="l.id">
              <td>
                <span class="badge" :class="l.level === 'warn' ? 'badge-yellow' : 'badge-green'">{{ l.level }}</span>
              </td>
              <td><strong>{{ l.action }}</strong></td>
              <td>{{ l.detail }}</td>
              <td style="color: var(--muted)">{{ l.created_at }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
