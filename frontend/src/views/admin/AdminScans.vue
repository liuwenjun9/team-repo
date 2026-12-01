<template>
  <div class="adm-page">
    <div class="adm-page-head">
      <div>
        <h1 class="adm-page-title">拍照识别记录</h1>
        <p class="adm-page-sub">查看家庭上传的食材照片与 AI 识别状态，了解识别功能的使用情况。</p>
      </div>
      <div class="adm-head-actions">
        <el-button round :loading="loading" @click="load">
          <el-icon><Refresh /></el-icon> 刷新
        </el-button>
        <el-button round type="danger" plain :disabled="!scans.length" @click="clearAll">
          <el-icon><DeleteIcon /></el-icon> 一键删除
        </el-button>
        <el-button type="primary" round @click="$router.push('/scan')">
          <el-icon><Camera /></el-icon> 去前台拍照
        </el-button>
      </div>
    </div>

    <section class="adm-stat-grid">
      <div class="adm-stat">
        <div class="adm-stat-icon"><el-icon><PictureRounded /></el-icon></div>
        <div class="adm-stat-label">识别记录</div>
        <div class="adm-stat-value">{{ scans.length }}<small>次</small></div>
        <div class="adm-stat-foot">最近 20 次上传自动展示</div>
      </div>
      <div class="adm-stat">
        <div class="adm-stat-icon green"><el-icon><CircleCheck /></el-icon></div>
        <div class="adm-stat-label">识别成功</div>
        <div class="adm-stat-value">{{ doneCount }}<small>次</small></div>
        <div class="adm-stat-foot">成功率 {{ successRate }}%</div>
      </div>
      <div class="adm-stat">
        <div class="adm-stat-icon orange"><el-icon><Calendar /></el-icon></div>
        <div class="adm-stat-label">近 7 天</div>
        <div class="adm-stat-value">{{ recentCount }}<small>次</small></div>
        <div class="adm-stat-foot">平均每天 {{ avgDaily }} 次</div>
      </div>
      <div class="adm-stat">
        <div class="adm-stat-icon purple"><el-icon><Cpu /></el-icon></div>
        <div class="adm-stat-label">识别模型</div>
        <div class="adm-stat-value model-value">{{ settings.aiModel }}</div>
        <div class="adm-stat-foot">{{ settings.aiVision ? '视觉识别能力已开启' : '视觉识别能力已关闭' }}</div>
      </div>
    </section>

    <div class="adm-toolbar">
      <div class="adm-toolbar-left">
        <div class="seg">
          <button v-for="tab in statusTabs" :key="tab.value" type="button" class="seg-btn"
            :class="{ active: status === tab.value }" @click="status = tab.value">
            {{ tab.label }}
          </button>
        </div>
      </div>
      <div class="adm-toolbar-right">
        <span class="adm-hint">照片保存在后端 uploads 目录 · 仅本机可见</span>
      </div>
    </div>

    <div v-if="filtered.length" class="scan-grid">
      <div v-for="scan in filtered" :key="scan.id" class="scan-card">
        <div class="scan-cover" @click="openPreview(scan)">
          <el-image :src="scan.imageUrl" fit="cover" class="scan-image">
            <template #error>
              <div class="scan-fallback">
                <span>🥬</span>
                <small>图片已清理</small>
              </div>
            </template>
          </el-image>
          <span class="scan-status" :class="scan.status === 'done' ? 'success' : 'gray'">
            {{ scan.status === 'done' ? '识别完成' : '识别失败' }}
          </span>
          <div class="scan-overlay">
            <el-icon><ZoomIn /></el-icon>
            查看大图
          </div>
        </div>
        <div class="scan-body">
          <div class="scan-title">识别记录 #{{ scan.id }}</div>
          <div class="scan-time">{{ formatDateTime(scan.createdAt) }} · {{ relativeTime(scan.createdAt) }}</div>
          <div class="scan-foot">
            <span class="adm-tag gray">家庭空间 1</span>
            <div class="scan-foot-actions">
              <span class="scan-action" @click="openPreview(scan)">详情</span>
              <span class="scan-action danger" @click="removeScan(scan)">删除</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="adm-panel scan-empty">
      <div class="adm-empty">
        <div class="adm-empty-icon">📷</div>
        <div v-if="!loading">还没有识别记录，去前台拍一张食材照片试试吧</div>
        <div v-else>正在加载识别记录…</div>
        <el-button type="primary" round style="margin-top: 14px" @click="$router.push('/scan')">前往拍照识别</el-button>
      </div>
    </div>

    <div class="flow-grid">
      <section class="adm-panel">
        <div class="adm-panel-head">
          <div class="adm-panel-title">🧠 AI 识别流程</div>
          <span class="adm-tag" :class="settings.aiVision ? 'green' : 'gray'">
            {{ settings.aiVision ? '运行中' : '已关闭' }}
          </span>
        </div>
        <div class="flow-list">
          <div v-for="(step, index) in flow" :key="step.title" class="flow-item">
            <span class="flow-no">{{ index + 1 }}</span>
            <div>
              <div class="flow-title">{{ step.title }}</div>
              <div class="flow-sub">{{ step.sub }}</div>
            </div>
          </div>
        </div>
      </section>

      <section class="adm-panel">
        <div class="adm-panel-head">
          <div class="adm-panel-title">📌 记录说明</div>
        </div>
        <ul class="note-list">
          <li>照片上传后会由视觉模型识别食材名称、分类与大约数量。</li>
          <li>低置信度或食材库中不存在的项目会标记为待确认，默认不勾选入库。</li>
          <li>识别结果需用户确认后才会写入库存，避免误识别影响库存数据。</li>
          <li>没有配置 AI Key 时会自动使用内置演示数据，方便课堂演示。</li>
        </ul>
        <div class="note-actions">
          <el-button round type="primary" plain @click="$router.push('/admin/ingredients')">维护食材库</el-button>
          <el-button round @click="$router.push('/admin/logs')">查看操作日志</el-button>
        </div>
      </section>
    </div>

    <el-dialog v-model="previewVisible" width="600px" class="adm-dialog scan-dialog" append-to-body>
      <template #header>
        <div class="preview-head">
          <span>识别记录 #{{ current?.id }}</span>
          <span class="adm-tag green">{{ current?.status === 'done' ? '识别完成' : '识别失败' }}</span>
        </div>
      </template>
      <el-image v-if="current" :src="current.imageUrl" fit="contain" class="preview-image">
        <template #error>
          <div class="preview-fallback">🥬 图片文件已被清理</div>
        </template>
      </el-image>
      <div v-if="current" class="preview-meta">
        <div><span>上传时间</span><b>{{ formatDateTime(current.createdAt) }}</b></div>
        <div><span>家庭空间</span><b>家庭空间 1</b></div>
        <div><span>识别状态</span><b>{{ current.status === 'done' ? '已完成' : '识别失败' }}</b></div>
      </div>
      <template #footer>
        <el-button @click="previewVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  Calendar,
  Camera,
  CircleCheck,
  Cpu,
  Delete as DeleteIcon,
  PictureRounded,
  Refresh,
  ZoomIn,
} from '@element-plus/icons-vue';
import { scanApi } from '../../api';
import {
  formatDateTime,
  loadSettings,
  relativeTime,
  type AdminSettings,
} from '../../admin/store';

const scans = ref<any[]>([]);
const loading = ref(false);
const status = ref('');
const previewVisible = ref(false);
const current = ref<any>(null);
const settings = ref<AdminSettings>(loadSettings());

const statusTabs = [
  { label: '全部', value: '' },
  { label: '识别完成', value: 'done' },
  { label: '识别失败', value: 'failed' },
];

const flow = [
  { title: '上传照片', sub: '用户拍摄冰箱内部或购买食材的照片' },
  { title: 'AI 视觉识别', sub: '识别食材名称、分类、数量与包装日期' },
  { title: '用户确认', sub: '低置信度项目标黄，用户勾选后批量入库' },
  { title: '写入库存', sub: '生成批次库存记录并同步到前台首页' },
];

const filtered = computed(() => scans.value.filter((s) => !status.value || s.status === status.value));
const doneCount = computed(() => scans.value.filter((s) => s.status === 'done').length);
const successRate = computed(() => (scans.value.length ? Math.round((doneCount.value / scans.value.length) * 100) : 0));
const recentCount = computed(
  () => scans.value.filter((s) => Date.now() - new Date(s.createdAt).getTime() < 7 * 86400000).length,
);
const avgDaily = computed(() => (recentCount.value / 7).toFixed(1));

async function load() {
  loading.value = true;
  try {
    scans.value = (await scanApi.history()) as any;
  } catch {
    /* 错误提示由 axios 拦截器处理 */
  } finally {
    loading.value = false;
  }
}

function openPreview(scan: any) {
  current.value = scan;
  previewVisible.value = true;
}

async function removeScan(scan: any) {
  try {
    await ElMessageBox.confirm(
      `确定删除识别记录 #${scan.id} 及其图片吗？此操作不可撤销。`,
      '删除识别记录',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' },
    );
  } catch {
    return;
  }
  try {
    await scanApi.remove(scan.id);
    ElMessage.success('识别记录已删除');
    if (current.value?.id === scan.id) previewVisible.value = false;
    await load();
  } catch {
    /* 错误提示由 axios 拦截器处理 */
  }
}

async function clearAll() {
  if (!scans.value.length) return;
  try {
    await ElMessageBox.confirm(
      `确定一键删除全部 ${scans.value.length} 条识别记录及其图片吗？此操作不可撤销。`,
      '一键删除识别记录',
      { confirmButtonText: '全部删除', cancelButtonText: '取消', type: 'warning' },
    );
  } catch {
    return;
  }
  try {
    await scanApi.clear();
    ElMessage.success('识别记录已全部删除');
    previewVisible.value = false;
    current.value = null;
    await load();
  } catch {
    /* 错误提示由 axios 拦截器处理 */
  }
}

load();
</script>

<style scoped>
.model-value {
  font-size: 15px !important;
  font-family: 'SFMono-Regular', Consolas, monospace;
  letter-spacing: -0.3px;
  margin-top: 14px !important;
  line-height: 1.35;
  word-break: break-word;
}

.seg {
  display: inline-flex;
  padding: 3px;
  border-radius: 10px;
  background: #f3f7fb;
  gap: 2px;
}

.seg-btn {
  border: none;
  background: transparent;
  padding: 5px 14px;
  border-radius: 8px;
  font-size: 12px;
  color: #64748b;
  cursor: pointer;
  transition: all 0.16s ease;
  font-family: inherit;
}

.seg-btn:hover {
  color: var(--brand);
}

.seg-btn.active {
  background: #fff;
  color: var(--brand-dark);
  font-weight: 600;
  box-shadow: 0 3px 8px rgba(37, 99, 168, 0.1);
}

.scan-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 16px;
}

.scan-card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 16px;
  overflow: hidden;
  box-shadow: var(--shadow);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.scan-card:hover {
  transform: translateY(-3px);
  box-shadow: var(--shadow-hover);
}

.scan-cover {
  position: relative;
  cursor: pointer;
  overflow: hidden;
}

.scan-image {
  width: 100%;
  height: 148px;
  display: block;
}

.scan-fallback {
  width: 100%;
  height: 148px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  background: linear-gradient(140deg, #eef7ff, #dcecfb);
}

.scan-fallback span {
  font-size: 30px;
}

.scan-fallback small {
  font-size: 10px;
  color: #8aa8c4;
}

.scan-status {
  position: absolute;
  left: 9px;
  top: 9px;
  font-size: 10px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.92);
  color: #64748b;
  backdrop-filter: blur(4px);
}

.scan-status.success {
  color: #15803d;
}

.scan-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  background: rgba(15, 43, 68, 0.42);
  color: #fff;
  font-size: 12px;
  opacity: 0;
  transition: opacity 0.18s ease;
}

.scan-cover:hover .scan-overlay {
  opacity: 1;
}

.scan-body {
  padding: 11px 13px 12px;
}

.scan-title {
  font-size: 12.5px;
  font-weight: 600;
  color: #334155;
}

.scan-time {
  font-size: 10.5px;
  color: #94a3b8;
  margin-top: 3px;
}

.scan-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 9px;
  padding-top: 8px;
  border-top: 1px dashed #eef3f8;
}

.scan-action {
  font-size: 11px;
  color: var(--brand);
  cursor: pointer;
}

.scan-foot-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.scan-action.danger {
  color: #dc2626;
}

.scan-empty {
  margin-bottom: 16px;
}

.flow-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.flow-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.flow-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 9px 10px;
  border-radius: 12px;
  background: #f8fbfe;
}

.flow-no {
  width: 22px;
  height: 22px;
  border-radius: 7px;
  background: var(--brand-light);
  color: var(--brand-dark);
  font-size: 11px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.flow-title {
  font-size: 12.5px;
  font-weight: 600;
  color: #334155;
}

.flow-sub {
  font-size: 11px;
  color: #94a3b8;
  margin-top: 2px;
  line-height: 1.5;
}

.note-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.note-list li {
  font-size: 12px;
  line-height: 1.75;
  color: #64748b;
}

.note-list li::marker {
  color: var(--brand);
}

.note-actions {
  display: flex;
  gap: 8px;
  margin-top: 16px;
  flex-wrap: wrap;
}

.preview-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 700;
}

.preview-image {
  width: 100%;
  max-height: 420px;
  border-radius: 14px;
  background: #f7fafd;
}

.preview-fallback {
  height: 260px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  color: #94a3b8;
  background: linear-gradient(140deg, #eef7ff, #dcecfb);
  border-radius: 14px;
}

.preview-meta {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-top: 14px;
}

.preview-meta div {
  padding: 9px 10px;
  border-radius: 10px;
  background: #f8fbfe;
}

.preview-meta span {
  display: block;
  font-size: 10px;
  color: #94a3b8;
  margin-bottom: 3px;
}

.preview-meta b {
  font-size: 11.5px;
  color: #334155;
}

@media (max-width: 1180px) {
  .scan-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 980px) {
  .flow-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 760px) {
  .scan-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .preview-meta {
    grid-template-columns: 1fr;
  }
}
</style>
