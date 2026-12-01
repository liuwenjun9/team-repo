<template>
  <div class="page scan-page">
    <div class="page-header">
      <div>
        <h1 class="page-title">拍照识别入库</h1>
        <p class="page-subtitle">拍一张冰箱或食材照片，AI 自动识别，确认后一键入库。</p>
      </div>
      <el-tag v-if="provider" round :type="provider === 'ai' ? 'success' : 'warning'" effect="light">
        {{ provider === 'ai' ? 'AI 识别' : '演示识别' }}
      </el-tag>
    </div>

    <div v-if="!result" class="scan-layout">
      <div class="card upload-card">
        <el-upload drag :show-file-list="false" accept="image/*" :http-request="handleUpload" :disabled="loading"
          class="uploader">
          <div v-if="loading" class="uploading">
            <div class="scan-anim">
              <div class="scan-line" />
              <div class="scan-emoji">🧊</div>
            </div>
            <div class="uploading-title">正在识别食材…</div>
            <div class="uploading-desc">AI 正在看你的冰箱，大约需要几秒钟</div>
          </div>
          <div v-else class="upload-idle">
            <div class="upload-icon">📷</div>
            <div class="upload-title">点击或拖拽图片到这里</div>
            <div class="upload-desc">支持 JPG / PNG，建议拍冰箱内部或刚买回来的食材</div>
            <el-button type="primary" round class="upload-btn">选择图片</el-button>
          </div>
        </el-upload>
      </div>

      <div class="side-tips">
        <div class="card tip-card">
          <div class="tip-title">📌 拍摄小技巧</div>
          <ul>
            <li>光线充足，尽量拍到食材全貌</li>
            <li>包装袋正面朝上，方便识别品类</li>
            <li>食材重叠时，可以分几张拍摄</li>
            <li>识别结果可以逐项修改，不用担心不准</li>
          </ul>
        </div>
        <div class="card tip-card">
          <div class="tip-title">🔒 关于隐私</div>
          <p>照片只用于本次识别并保存在本机，不会公开展示。</p>
        </div>
      </div>
    </div>

    <div v-else class="result-layout">
      <div class="card preview-card">
        <img :src="previewUrl" class="preview-img" alt="识别图片" />
        <div class="preview-meta">
          <span class="pill">{{ result.items.length }} 样食材</span>
          <el-button text type="primary" @click="reset">重新拍照</el-button>
        </div>
      </div>

      <div class="card result-card">
        <div class="result-head">
          <div>
            <div class="section-title" style="margin-bottom: 4px">识别结果</div>
            <div class="muted small">标黄项表示没认准，请确认后勾选；只入库已勾选的食材。</div>
          </div>
          <el-button type="primary" round :loading="saving" :disabled="!selectedCount" @click="confirmImport">
            确认入库（{{ selectedCount }}）
          </el-button>
        </div>

        <el-alert v-if="warning" :title="warning" type="warning" :closable="false" show-icon class="warning" />
        <div v-if="reviewCount" class="review-tip">
          ⚠️ 有 {{ reviewCount }} 项没认准，已标黄并默认不勾选，请人工确认。
        </div>

        <div class="select-all">
          <el-checkbox :model-value="allSelected" @change="toggleAll">全选</el-checkbox>
          <span class="muted small">已选 {{ selectedCount }} / {{ result.items.length }}</span>
        </div>

        <div class="item-list">
          <div v-for="(item, index) in result.items" :key="index" class="item-row"
            :class="{ review: item.needsReview, unchecked: !item.selected }">
            <el-checkbox v-model="item.selected" />
            <div class="item-icon">{{ item.icon }}</div>
            <div class="item-fields">
              <el-input v-model="item.name" size="small" class="name-input" />
              <div class="field-line">
                <el-input-number v-model="item.quantity" :min="0.1" :precision="2" size="small"
                  controls-position="right" class="qty" />
                <el-input v-model="item.unit" size="small" class="unit" />
                <el-select v-model="item.location" size="small" class="loc">
                  <el-option label="冷藏" value="冷藏" />
                  <el-option label="冷冻" value="冷冻" />
                  <el-option label="常温" value="常温" />
                </el-select>
                <el-date-picker v-model="item.expireDate" type="date" value-format="YYYY-MM-DD" size="small"
                  placeholder="到期日" class="date" />
              </div>
            </div>

            <div class="item-right">
              <el-tag v-if="item.needsReview" size="small" type="warning" round>待确认</el-tag>
              <el-tag size="small"
                :type="item.confidence >= 0.9 ? 'success' : item.confidence >= 0.7 ? 'warning' : 'info'" round>
                {{ Math.round((item.confidence || 0.8) * 100) }}%
              </el-tag>
              <el-button text type="danger" size="small" @click="removeItem(Number(index))">删除</el-button>
            </div>
          </div>
        </div>

        <div class="result-actions">
          <el-button round @click="reset">取消</el-button>
          <el-button round @click="$router.push('/inventory')">去冰箱看看</el-button>
          <el-button type="primary" round :loading="saving" :disabled="!selectedCount" @click="confirmImport">
            确认入库（{{ selectedCount }}）
          </el-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { scanApi, inventoryApi } from '../api';
import { dateOnly } from '../utils/date';

const router = useRouter();
const loading = ref(false);
const saving = ref(false);
const result = ref<any>(null);
const previewUrl = ref('');
const provider = ref('');
const warning = ref('');

const selectedCount = computed(() => (result.value?.items || []).filter((i: any) => i.selected).length);
const reviewCount = computed(() => (result.value?.items || []).filter((i: any) => i.needsReview).length);
const allSelected = computed(() => {
  const items = result.value?.items || [];
  return items.length > 0 && items.every((i: any) => i.selected);
});

function toggleAll(value: any) {
  for (const item of result.value?.items || []) item.selected = !!value;
}

async function handleUpload(options: any) {
  const file: File = options.file;
  if (!file) return;
  previewUrl.value = URL.createObjectURL(file);
  loading.value = true;
  result.value = null;
  try {
    const data: any = await scanApi.scan(file);
    if (Array.isArray(data.items)) {
      data.items = data.items.map((item: any) => ({
        ...item,
        selected: !item.needsReview,
        expireDate: dateOnly(item.expireDate),
      }));
    }
    result.value = data;
    provider.value = data.provider;
    warning.value = data.warning || '';
    if (data.items?.length) {
      ElMessage.success(`识别到 ${data.items.length} 样食材，请确认`);
    } else {
      ElMessage.warning('没有识别到食材，请换一张照片试试');
    }
  } finally {
    loading.value = false;
  }
}

function removeItem(index: number) {
  result.value.items.splice(index, 1);
}

function reset() {
  result.value = null;
  previewUrl.value = '';
  provider.value = '';
  warning.value = '';
}

async function confirmImport() {
  const selected = (result.value?.items || []).filter((i: any) => i.selected);
  if (!selected.length) return ElMessage.warning('请先勾选要入库的食材');
  saving.value = true;
  try {
    await inventoryApi.bulk(
      selected.map((i: any) => ({
        name: i.name,
        quantity: i.quantity,
        unit: i.unit,
        location: i.location,
        expireDate: i.expireDate,
      })),
    );
    ElMessage.success(`已加入 ${selected.length} 样食材`);
    reset();
    router.push('/inventory');
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.scan-layout {
  display: grid;
  grid-template-columns: 1.6fr 1fr;
  gap: 16px;
  align-items: start;
}

.upload-card {
  padding: 18px;
}

.uploader {
  width: 100%;
}

.uploader :deep(.el-upload) {
  width: 100%;
}

.uploader :deep(.el-upload-dragger) {
  width: 100%;
  padding: 0;
  border: 2px dashed #cfe4d7;
  border-radius: 18px;
  background: linear-gradient(160deg, #f6fafe, #eef5fc);
  transition: all 0.2s ease;
}

.uploader :deep(.el-upload-dragger:hover) {
  border-color: var(--brand);
}

.upload-idle {
  padding: 70px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.upload-icon {
  font-size: 52px;
  margin-bottom: 14px;
}

.upload-title {
  font-size: 17px;
  font-weight: 700;
}

.upload-desc {
  font-size: 13px;
  color: var(--muted);
  margin: 8px 0 18px;
}

.upload-btn {
  pointer-events: none;
}

.uploading {
  padding: 70px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.scan-anim {
  position: relative;
  width: 90px;
  height: 90px;
  border-radius: 22px;
  background: #fff;
  box-shadow: 0 14px 30px rgba(31, 122, 77, 0.14);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  margin-bottom: 18px;
}

.scan-emoji {
  font-size: 44px;
}

.scan-line {
  position: absolute;
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(90deg, transparent, #3a86c8, transparent);
  animation: scan 1.6s ease-in-out infinite;
}

@keyframes scan {

  0%,
  100% {
    top: 10px;
    opacity: 0.4;
  }

  50% {
    top: 78px;
    opacity: 1;
  }
}

.uploading-title {
  font-size: 16px;
  font-weight: 600;
}

.uploading-desc {
  font-size: 12px;
  color: var(--muted);
  margin-top: 6px;
}

.side-tips {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.tip-card {
  padding: 20px;
}

.tip-title {
  font-weight: 700;
  font-size: 15px;
  margin-bottom: 10px;
}

.tip-card ul {
  margin: 0;
  padding-left: 18px;
  color: #5b6b7a;
  font-size: 13px;
  line-height: 2;
}

.tip-card p {
  margin: 0;
  color: #5b6b7a;
  font-size: 13px;
  line-height: 1.8;
}

.result-layout {
  display: grid;
  grid-template-columns: 340px 1fr;
  gap: 16px;
  align-items: start;
}

.preview-card {
  padding: 14px;
}

.preview-img {
  width: 100%;
  height: 300px;
  object-fit: cover;
  border-radius: 14px;
  background: #f3f7fc;
}

.preview-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 12px;
}

.result-card {
  padding: 20px;
}

.result-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.small {
  font-size: 12px;
}

.warning {
  margin-bottom: 12px;
}

.review-tip {
  font-size: 12px;
  color: #b45309;
  background: #fff8ec;
  border: 1px solid #f5d9a8;
  border-radius: 10px;
  padding: 8px 12px;
  margin-bottom: 10px;
}

.select-all {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 0;
}

.item-list {
  display: flex;
  flex-direction: column;
}

.item-row {
  display: flex;
  gap: 12px;
  padding: 12px 8px;
  border-bottom: 1px dashed var(--border);
  align-items: flex-start;
  border-radius: 10px;
}

.item-row.review {
  background: #fffaf0;
  border: 1px solid #f5d9a8;
  margin: 4px 0;
}

.item-row.unchecked {
  opacity: 0.62;
}

.item-row:last-child {
  border-bottom: none;
}

.item-icon {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: #f4f9fe;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  flex-shrink: 0;
}

.item-fields {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.name-input {
  max-width: 180px;
}

.field-line {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.qty {
  width: 100px;
}

.unit {
  width: 68px;
}

.loc {
  width: 88px;
}

.date {
  width: 140px;
}

.item-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
}

.result-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
  margin-top: 12px;
}

@media (max-width: 900px) {

  .scan-layout,
  .result-layout {
    grid-template-columns: 1fr;
  }

  .preview-img {
    height: 220px;
  }

  .result-head {
    flex-direction: column;
  }

  .result-head .el-button {
    width: 100%;
  }

  .item-row {
    flex-wrap: wrap;
  }

  .name-input {
    max-width: none;
  }
}
</style>
