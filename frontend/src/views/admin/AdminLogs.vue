<template>
  <div class="adm-page">
    <div class="adm-page-head">
      <div>
        <h1 class="adm-page-title">操作日志</h1>
        <p class="adm-page-sub">记录后台关键操作与系统自动任务，方便追溯与排查问题。</p>
      </div>
      <div class="adm-head-actions">
        <el-button round @click="refresh">
          <el-icon><Refresh /></el-icon> 刷新
        </el-button>
        <el-button round type="danger" plain :disabled="!logs.length" @click="clearAll">
          <el-icon><Delete /></el-icon> 清空日志
        </el-button>
        <el-button type="primary" round @click="exportCsv">
          <el-icon><Download /></el-icon> 导出日志
        </el-button>
      </div>
    </div>

    <section class="adm-stat-grid">
      <div class="adm-stat">
        <div class="adm-stat-icon"><el-icon><Document /></el-icon></div>
        <div class="adm-stat-label">日志总数</div>
        <div class="adm-stat-value">{{ logs.length }}<small>条</small></div>
        <div class="adm-stat-foot">最多保留最近 200 条操作</div>
      </div>
      <div class="adm-stat">
        <div class="adm-stat-icon green"><el-icon><CircleCheck /></el-icon></div>
        <div class="adm-stat-label">今日操作</div>
        <div class="adm-stat-value">{{ todayCount }}<small>条</small></div>
        <div class="adm-stat-foot">其中成功 {{ todaySuccess }} 条</div>
      </div>
      <div class="adm-stat">
        <div class="adm-stat-icon orange"><el-icon><Warning /></el-icon></div>
        <div class="adm-stat-label">需要关注</div>
        <div class="adm-stat-value">{{ warnCount }}<small>条</small></div>
        <div class="adm-stat-foot">警告级别的操作记录</div>
      </div>
      <div class="adm-stat">
        <div class="adm-stat-icon purple"><el-icon><User /></el-icon></div>
        <div class="adm-stat-label">操作人</div>
        <div class="adm-stat-value">{{ operatorCount }}<small>位</small></div>
        <div class="adm-stat-foot">包含系统自动任务</div>
      </div>
    </section>

    <div class="adm-toolbar">
      <div class="adm-toolbar-left">
        <el-input v-model="filters.keyword" class="adm-search" placeholder="搜索操作内容 / 对象 / 操作人" clearable>
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-select v-model="filters.level" placeholder="全部级别" clearable style="width: 126px">
          <el-option label="全部级别" value="" />
          <el-option label="普通" value="info" />
          <el-option label="成功" value="success" />
          <el-option label="警告" value="warn" />
        </el-select>
        <el-select v-model="filters.operator" placeholder="全部操作人" clearable style="width: 146px">
          <el-option label="全部操作人" value="" />
          <el-option v-for="o in operators" :key="o" :label="o" :value="o" />
        </el-select>
      </div>
      <div class="adm-toolbar-right">
        <span class="adm-hint">筛选结果 {{ filtered.length }} 条</span>
      </div>
    </div>

    <section class="adm-panel adm-table-panel">
      <el-table :data="pageRows" class="adm-table" row-key="id">
        <el-table-column label="时间" width="150">
          <template #default="{ row }">
            <div class="adm-cell-main">{{ formatDateTime(row.time) }}</div>
            <div class="adm-cell-sub">{{ relativeTime(row.time) }}</div>
          </template>
        </el-table-column>

        <el-table-column label="操作人" width="150">
          <template #default="{ row }">
            <div class="log-operator">
              <span class="log-avatar" :class="{ system: row.operator === '系统' }">
                {{ row.operator === '系统' ? '⚙' : row.operator.slice(0, 1) }}
              </span>
              <div>
                <div class="adm-cell-main">{{ row.operator }}</div>
                <div class="adm-cell-sub">{{ row.role }}</div>
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="操作内容" min-width="260">
          <template #default="{ row }">
            <div class="log-action">
              <span class="log-dot" :class="row.level" />
              <span class="adm-cell-main">{{ row.action }}</span>
              <span class="log-target">{{ row.target }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="级别" width="94">
          <template #default="{ row }">
            <span class="adm-tag" :class="levelClass(row.level)">{{ levelLabel(row.level) }}</span>
          </template>
        </el-table-column>

        <template #empty>
          <div class="adm-empty">
            <div class="adm-empty-icon">📝</div>
            没有符合条件的操作日志
          </div>
        </template>
      </el-table>

      <div class="pager">
        <el-pagination
          v-model:current-page="page"
          :page-size="pageSize"
          :total="filtered.length"
          layout="total, prev, pager, next"
          background
        />
      </div>
    </section>

    <section class="adm-panel">
      <div class="adm-panel-head">
        <div class="adm-panel-title">
          🛡️ 日志说明
          <small>数据安全提示</small>
        </div>
        <span class="adm-tag gray">仅本机可见</span>
      </div>
      <div class="log-notes">
        <div class="log-note">
          <span class="note-icon">🔐</span>
          <div>
            <div class="note-title">敏感操作留痕</div>
            <div class="note-text">新增、编辑、删除账号与系统配置都会自动记录操作人和时间。</div>
          </div>
        </div>
        <div class="log-note">
          <span class="note-icon">🤖</span>
          <div>
            <div class="note-title">系统任务记录</div>
            <div class="note-text">备份、清理、临期提醒等自动任务也会写入日志，便于排查。</div>
          </div>
        </div>
        <div class="log-note">
          <span class="note-icon">📤</span>
          <div>
            <div class="note-title">支持导出</div>
            <div class="note-text">可导出为 CSV 文件用于课程展示或问题反馈，导出内容为当前筛选结果。</div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  CircleCheck,
  Delete,
  Document,
  Download,
  Refresh,
  Search,
  User,
  Warning,
} from '@element-plus/icons-vue';
import {
  formatDateTime,
  loadLogs,
  relativeTime,
  saveLogs,
  type AdminLog,
} from '../../admin/store';

const logs = ref<AdminLog[]>(loadLogs());
const filters = reactive({ keyword: '', level: '', operator: '' });
const page = ref(1);
const pageSize = 8;

const operators = computed(() => Array.from(new Set(logs.value.map((l) => l.operator))));

const filtered = computed(() =>
  logs.value.filter((l) => {
    const keyword = filters.keyword.trim().toLowerCase();
    const matchKeyword =
      !keyword ||
      l.action.toLowerCase().includes(keyword) ||
      l.target.toLowerCase().includes(keyword) ||
      l.operator.toLowerCase().includes(keyword);
    const matchLevel = !filters.level || l.level === filters.level;
    const matchOperator = !filters.operator || l.operator === filters.operator;
    return matchKeyword && matchLevel && matchOperator;
  }),
);

const pageRows = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize));

const todayStart = new Date();
todayStart.setHours(0, 0, 0, 0);
const todayLogs = computed(() => logs.value.filter((l) => new Date(l.time) >= todayStart));
const todayCount = computed(() => todayLogs.value.length);
const todaySuccess = computed(() => todayLogs.value.filter((l) => l.level === 'success').length);
const warnCount = computed(() => logs.value.filter((l) => l.level === 'warn').length);
const operatorCount = computed(() => operators.value.length);

watch(
  () => [filters.keyword, filters.level, filters.operator],
  () => {
    page.value = 1;
  },
);

function levelLabel(level: string) {
  return { info: '普通', success: '成功', warn: '警告' }[level as 'info'] || level;
}

function levelClass(level: string) {
  return { info: 'gray', success: 'green', warn: 'orange' }[level as 'info'] || 'gray';
}

function refresh() {
  logs.value = loadLogs();
  ElMessage.success('日志已刷新');
}

async function clearAll() {
  try {
    await ElMessageBox.confirm('清空后所有操作日志将被删除，此操作不可撤销。确定继续吗？', '清空操作日志', {
      confirmButtonText: '确认清空',
      cancelButtonText: '取消',
      type: 'warning',
    });
  } catch {
    return;
  }
  saveLogs([]);
  logs.value = [];
  page.value = 1;
  ElMessage.success('操作日志已清空');
}

function exportCsv() {
  const header = ['时间', '操作人', '角色', '操作内容', '操作对象', '级别'];
  const rows = filtered.value.map((l) => [
    formatDateTime(l.time),
    l.operator,
    l.role,
    l.action,
    l.target,
    levelLabel(l.level),
  ]);
  const csv = [header, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `冰箱管家-操作日志-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
  ElMessage.success('日志已导出');
}
</script>

<style scoped>
.log-operator {
  display: flex;
  align-items: center;
  gap: 9px;
}

.log-avatar {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  background: linear-gradient(145deg, #a9d0ef, #6aa9dd);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.log-avatar.system {
  background: linear-gradient(145deg, #cbd5e1, #94a3b8);
  font-size: 14px;
}

.log-action {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.log-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--brand);
  flex-shrink: 0;
}

.log-dot.success { background: #22c55e; }
.log-dot.warn { background: #f59e0b; }

.log-target {
  font-size: 11.5px;
  color: var(--brand-dark);
  background: #f1f7fd;
  padding: 1px 7px;
  border-radius: 6px;
}

.pager {
  display: flex;
  justify-content: flex-end;
  padding: 14px 6px 2px;
}

.log-notes {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.log-note {
  display: flex;
  gap: 10px;
  padding: 13px 14px;
  border-radius: 14px;
  background: #f8fbfe;
  border: 1px solid #eef4fa;
}

.note-icon {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  flex-shrink: 0;
  box-shadow: 0 4px 10px rgba(37, 99, 168, 0.06);
}

.note-title {
  font-size: 12.5px;
  font-weight: 700;
  color: #334155;
}

.note-text {
  font-size: 11px;
  color: #94a3b8;
  line-height: 1.6;
  margin-top: 3px;
}

@media (max-width: 980px) {
  .log-notes {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .pager {
    justify-content: center;
  }
}
</style>
