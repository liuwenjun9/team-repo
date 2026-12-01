<template>
  <div class="adm-page">
    <div class="adm-page-head">
      <div>
        <h1 class="adm-page-title">菜谱库管理</h1>
        <p class="adm-page-sub">维护菜谱内容、所需食材与烹饪步骤，为前台菜单编排和智能推荐提供内容。</p>
      </div>
      <div class="adm-head-actions">
        <el-button round :loading="loading" @click="load">
          <el-icon><Refresh /></el-icon> 刷新
        </el-button>
        <el-button type="primary" round @click="openCreate">
          <el-icon><Plus /></el-icon> 新增菜谱
        </el-button>
      </div>
    </div>

    <section class="adm-stat-grid">
      <div class="adm-stat">
        <div class="adm-stat-icon green"><el-icon><Collection /></el-icon></div>
        <div class="adm-stat-label">菜谱总数</div>
        <div class="adm-stat-value">{{ recipes.length }}<small>道</small></div>
        <div class="adm-stat-foot">供前台菜单编排和智能推荐使用</div>
      </div>
      <div class="adm-stat">
        <div class="adm-stat-icon"><el-icon><Timer /></el-icon></div>
        <div class="adm-stat-label">平均用时</div>
        <div class="adm-stat-value">{{ avgMinutes }}<small>分钟</small></div>
        <div class="adm-stat-foot">最快 {{ fastest }} 分钟即可完成</div>
      </div>
    </section>

    <div class="adm-toolbar">
      <div class="adm-toolbar-left">
        <el-input v-model="filters.keyword" class="adm-search" placeholder="搜索菜谱名称" clearable>
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
      </div>
      <div class="adm-toolbar-right">
        <span class="adm-hint">当前显示 {{ filtered.length }} / {{ recipes.length }} 道</span>
      </div>
    </div>

    <section class="adm-panel adm-table-panel">
      <el-table :data="filtered" class="adm-table" row-key="id" v-loading="loading" @row-click="openPreview">
        <el-table-column label="菜谱" min-width="250">
          <template #default="{ row }">
            <div class="recipe-cell">
              <div class="adm-cover" :style="{ background: gradientOf(row) }">{{ row.name.slice(0, 1) }}</div>
              <div class="recipe-copy">
                <div class="recipe-name">{{ row.name }}</div>
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="用时" width="88" align="center">
          <template #default="{ row }">
            <span class="cell-strong">{{ row.minutes }}</span><span class="cell-unit"> 分钟</span>
          </template>
        </el-table-column>

        <el-table-column label="难度" width="90">
          <template #default="{ row }">
            <span class="adm-tag" :class="difficultyClass(row.difficulty)">{{ row.difficulty }}</span>
          </template>
        </el-table-column>

        <el-table-column label="份量" width="76" align="center">
          <template #default="{ row }">
            <span class="cell-strong">{{ row.servings }}</span><span class="cell-unit"> 人份</span>
          </template>
        </el-table-column>

        <el-table-column label="所需食材" min-width="180">
          <template #default="{ row }">
            <div class="ing-preview">
              <span v-for="item in (row.items || []).slice(0, 3)" :key="item.name" class="ing-chip">
                {{ item.name }}
              </span>
              <span v-if="!(row.items || []).length" class="adm-cell-sub" style="margin: 0">未配置食材</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="180" align="right">
          <template #default="{ row }">
            <div class="adm-row-actions" @click.stop>
              <el-button text type="primary" size="small" @click="openPreview(row)">预览</el-button>
              <el-button text type="primary" size="small" @click="openEdit(row)">编辑</el-button>
              <el-button text type="danger" size="small" @click="remove(row)">删除</el-button>
            </div>
          </template>
        </el-table-column>

        <template #empty>
          <div class="adm-empty">
            <div class="adm-empty-icon">🍳</div>
            没有找到符合条件的菜谱
          </div>
        </template>
      </el-table>
    </section>

    <!-- 新增 / 编辑 -->
    <el-dialog v-model="dialogVisible" :title="editingId ? '编辑菜谱' : '新增菜谱'" width="760px" class="adm-dialog"
      append-to-body>
      <el-form :model="form" label-position="top">
        <el-form-item label="菜谱名称" required>
          <el-input v-model="form.name" placeholder="例如：蒜蓉西兰花" maxlength="30" />
        </el-form-item>

        <div class="adm-form-row">
          <el-form-item label="用时（分钟）">
            <el-input-number v-model="form.minutes" :min="1" :max="600" style="width: 100%" />
          </el-form-item>
          <el-form-item label="份量（人份）">
            <el-input-number v-model="form.servings" :min="1" :max="20" style="width: 100%" />
          </el-form-item>
          <el-form-item label="难度">
            <el-select v-model="form.difficulty" style="width: 100%">
              <el-option label="简单" value="简单" />
              <el-option label="中等" value="中等" />
              <el-option label="较难" value="较难" />
            </el-select>
          </el-form-item>
        </div>

        <el-form-item label="标签（逗号分隔）">
          <el-input v-model="form.tags" placeholder="例如：下饭,快手,经典" maxlength="60" />
        </el-form-item>

        <el-form-item label="封面颜色">
          <div class="color-row">
            <button v-for="color in coverOptions" :key="color" type="button" class="color-dot"
              :class="{ active: form.cover === color }" :style="{ background: color }" @click="form.cover = color" />
            <span class="cover-preview" :style="{ background: form.cover }">{{ form.name.slice(0, 1) || '菜' }}</span>
          </div>
        </el-form-item>

        <div class="adm-sub-head">
          <span>所需食材 <small class="sub-count">{{ form.items.length }} 项</small></span>
          <el-button text type="primary" size="small" @click="addItem">
            <el-icon><Plus /></el-icon> 添加食材
          </el-button>
        </div>

        <div v-if="form.items.length" class="ing-form-list">
          <div v-for="(item, index) in form.items" :key="index" class="ing-form-row">
            <el-select v-model="item.ingredientId" filterable placeholder="选择食材" style="flex: 1.5"
              @change="(value) => onIngredientChange(item, value)">
              <el-option v-for="ing in ingredients" :key="ing.id" :label="ing.name" :value="ing.id">
                <span>{{ ing.icon }} {{ ing.name }}</span>
                <span class="option-sub">{{ ing.category }}</span>
              </el-option>
            </el-select>
            <el-input-number v-model="item.amount" :min="0.1" :precision="1" :controls="false" placeholder="用量"
              style="width: 96px" />
            <el-input v-model="item.unit" placeholder="单位" style="width: 86px" />
            <el-checkbox v-model="item.optional" label="可选" />
            <el-button text type="danger" size="small" @click="form.items.splice(index, 1)">
              <el-icon><Delete /></el-icon>
            </el-button>
          </div>
        </div>
        <div v-else class="form-empty">还没有添加食材，点击右上角「添加食材」开始配置。</div>

        <div class="adm-sub-head">
          <span>烹饪步骤 <small class="sub-count">{{ form.steps.length }} 步</small></span>
          <el-button text type="primary" size="small" @click="addStep">
            <el-icon><Plus /></el-icon> 添加步骤
          </el-button>
        </div>

        <div v-if="form.steps.length" class="step-form-list">
          <div v-for="(step, index) in form.steps" :key="index" class="step-form-row">
            <span class="step-no">{{ Number(index) + 1 }}</span>
            <el-input v-model="step.content" type="textarea" :rows="1" autosize maxlength="200"
              :placeholder="`第 ${Number(index) + 1} 步的做法`" />
            <el-button text type="danger" size="small" @click="form.steps.splice(index, 1)">
              <el-icon><Delete /></el-icon>
            </el-button>
          </div>
        </div>
        <div v-else class="form-empty">还没有烹饪步骤，添加步骤后前台会按顺序展示。</div>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">{{ editingId ? '保存修改' : '创建菜谱' }}</el-button>
      </template>
    </el-dialog>

    <!-- 预览抽屉 -->
    <el-drawer v-model="previewVisible" size="440px" class="adm-drawer">
      <template #header>
        <div class="preview-head">
          <div class="adm-cover" :style="{ background: gradientOf(current) }">{{ current?.name?.slice(0, 1) }}</div>
          <div>
            <div class="preview-title">{{ current?.name }}</div>
            <div class="preview-sub">{{ current?.minutes }} 分钟</div>
          </div>
        </div>
      </template>
      <template v-if="current">
        <p class="preview-desc">{{ current.description || '暂无简介' }}</p>
        <div class="preview-meta">
          <div><span>难度</span><b>{{ current.difficulty }}</b></div>
          <div><span>份量</span><b>{{ current.servings }} 人份</b></div>
          <div><span>食材</span><b>{{ current.items?.length || 0 }} 种</b></div>
          <div><span>步骤</span><b>{{ current.steps?.length || 0 }} 步</b></div>
        </div>

        <div class="preview-section">
          <div class="preview-section-title">🛒 所需食材</div>
          <div class="preview-ing-list">
            <div v-for="item in current.items" :key="item.name" class="preview-ing">
              <span>{{ item.icon || '🥘' }} {{ item.name }}</span>
              <span>{{ item.amount }}{{ item.unit }}<i v-if="item.optional">（可选）</i></span>
            </div>
          </div>
        </div>

        <div class="preview-section">
          <div class="preview-section-title">👩‍🍳 烹饪步骤</div>
          <div class="preview-steps">
            <div v-for="(step, index) in current.steps" :key="step.id || index" class="preview-step">
              <span class="step-no">{{ Number(index) + 1 }}</span>
              <p>{{ step.content }}</p>
            </div>
          </div>
        </div>

        <div class="preview-actions">
          <el-button type="primary" round @click="openEdit(current)">编辑菜谱</el-button>
          <el-button round @click="$router.push(`/recipes/${current.id}`)">前台查看</el-button>
        </div>
      </template>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  Collection,
  Delete,
  Plus,
  Refresh,
  Search,
  Timer,
} from '@element-plus/icons-vue';
import { ingredientApi, recipeApi } from '../../api';
import { appendLog, currentAdminName } from '../../admin/store';

const route = useRoute();
const router = useRouter();
const recipes = ref<any[]>([]);
const ingredients = ref<any[]>([]);
const loading = ref(false);
const saving = ref(false);
const dialogVisible = ref(false);
const previewVisible = ref(false);
const editingId = ref<number | null>(null);
const current = ref<any>(null);

const filters = reactive({ keyword: '' });

const form = reactive<any>({
  name: '',
  minutes: 20,
  servings: 2,
  difficulty: '简单',
  tags: '',
  cover: '#3a86c8',
  items: [] as any[],
  steps: [] as any[],
});

const coverOptions = ['#3a86c8', '#14b8a6', '#f59e0b', '#ef4444', '#8b5cf6', '#22c55e', '#ec4899', '#0ea5e9', '#a16207', '#64748b'];

const filtered = computed(() =>
  recipes.value.filter((r) => {
    const keyword = filters.keyword.trim().toLowerCase();
    return !keyword || r.name.toLowerCase().includes(keyword);
  }),
);

const avgMinutes = computed(() => {
  if (!recipes.value.length) return 0;
  return Math.round(recipes.value.reduce((s, r) => s + r.minutes, 0) / recipes.value.length);
});
const fastest = computed(() => (recipes.value.length ? Math.min(...recipes.value.map((r) => r.minutes)) : 0));

if (route.query.new) openCreate();

function difficultyClass(difficulty: string) {
  return difficulty === '简单' ? 'green' : difficulty === '中等' ? 'orange' : 'red';
}

function gradientOf(row: any) {
  const color = row?.cover || '#3a86c8';
  return `linear-gradient(145deg, ${color}, ${color}bb)`;
}

async function load() {
  loading.value = true;
  try {
    const [list, ings] = await Promise.all([recipeApi.list(), ingredientApi.list()]);
    recipes.value = list as any;
    ingredients.value = ings as any;
  } catch {
    /* 错误提示由 axios 拦截器处理 */
  } finally {
    loading.value = false;
  }
}

function emptyItem() {
  return { ingredientId: null, amount: 1, unit: '份', optional: false };
}

function openCreate() {
  editingId.value = null;
  Object.assign(form, {
    name: '',
    minutes: 20,
    servings: 2,
    difficulty: '简单',
    tags: '',
    cover: coverOptions[0],
    items: [emptyItem()],
    steps: [{ content: '' }],
  });
  dialogVisible.value = true;
}

function openEdit(row: any) {
  editingId.value = row.id;
  Object.assign(form, {
    name: row.name,
    minutes: row.minutes,
    servings: row.servings,
    difficulty: row.difficulty,
    tags: row.tags || '',
    cover: row.cover || coverOptions[0],
    items: (row.items || []).map((item: any) => ({
      ingredientId: item.ingredientId,
      amount: item.amount,
      unit: item.unit,
      optional: !!item.optional,
    })),
    steps: (row.steps || []).map((step: any) => ({ content: step.content })),
  });
  previewVisible.value = false;
  dialogVisible.value = true;
}

function openPreview(row: any) {
  current.value = row;
  previewVisible.value = true;
}

function addItem() {
  form.items.push(emptyItem());
}

function addStep() {
  form.steps.push({ content: '' });
}

function onIngredientChange(item: any, id: number) {
  const ing = ingredients.value.find((i) => i.id === id);
  if (ing) item.unit = ing.defaultUnit || '份';
}

async function save() {
  if (!form.name.trim()) {
    ElMessage.warning('请填写菜谱名称');
    return;
  }
  const payload = {
    name: form.name.trim(),
    minutes: form.minutes,
    servings: form.servings,
    difficulty: form.difficulty,
    tags: form.tags,
    cover: form.cover,
    items: form.items
      .filter((i: any) => i.ingredientId && Number(i.amount) > 0)
      .map((i: any) => ({
        ingredientId: i.ingredientId,
        amount: i.amount,
        unit: i.unit || '份',
        optional: i.optional,
      })),
    steps: form.steps.map((s: any) => String(s.content || '').trim()).filter(Boolean),
  };
  saving.value = true;
  try {
    if (editingId.value) {
      await recipeApi.update(editingId.value, payload);
      appendLog({
        operator: currentAdminName(),
        role: '超级管理员',
        action: '更新菜谱内容',
        target: payload.name,
        level: 'success',
      });
      ElMessage.success('菜谱已更新');
    } else {
      await recipeApi.create(payload);
      appendLog({
        operator: currentAdminName(),
        role: '超级管理员',
        action: '新增菜谱',
        target: payload.name,
        level: 'success',
      });
      ElMessage.success('菜谱已创建');
    }
    dialogVisible.value = false;
    router.replace({ query: {} });
    await load();
  } catch {
    /* 错误提示由 axios 拦截器处理 */
  } finally {
    saving.value = false;
  }
}

async function remove(row: any) {
  try {
    await ElMessageBox.confirm(
      `确定删除菜谱「${row.name}」吗？已有烹饪记录的菜谱无法删除。`,
      '删除菜谱',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' },
    );
  } catch {
    return;
  }
  try {
    await recipeApi.remove(row.id);
    appendLog({
      operator: currentAdminName(),
      role: '超级管理员',
      action: '删除菜谱',
      target: row.name,
      level: 'warn',
    });
    ElMessage.success('菜谱已删除');
    await load();
  } catch {
    /* 错误提示由 axios 拦截器处理 */
  }
}

load();
</script>

<style scoped>
.adm-stat-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

@media (max-width: 1180px) {
  .adm-stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.recipe-cell {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
}

.recipe-copy {
  min-width: 0;
}

.recipe-name {
  font-size: 13.5px;
  font-weight: 600;
  color: #1f2937;
}

.cell-strong {
  font-size: 13px;
  font-weight: 700;
  color: #334155;
}

.cell-unit {
  font-size: 10.5px;
  color: #94a3b8;
}

.ing-preview {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
  align-items: center;
}

.ing-chip {
  font-size: 10.5px;
  padding: 2px 7px;
  border-radius: 6px;
  background: #f4f8fc;
  border: 1px solid #eaf1f8;
  color: #64748b;
  white-space: nowrap;
}

.adm-table :deep(.el-table__row) {
  cursor: pointer;
}

/* 编辑表单 */
.sub-count {
  font-size: 10.5px;
  font-weight: 400;
  color: #94a3b8;
  margin-left: 4px;
}

.color-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.color-dot {
  width: 24px;
  height: 24px;
  border-radius: 8px;
  border: 2px solid transparent;
  cursor: pointer;
  transition: all 0.15s ease;
}

.color-dot:hover {
  transform: scale(1.1);
}

.color-dot.active {
  border-color: #fff;
  box-shadow: 0 0 0 2px var(--brand);
}

.cover-preview {
  margin-left: 8px;
  width: 30px;
  height: 30px;
  border-radius: 9px;
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.ing-form-list,
.step-form-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ing-form-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border-radius: 12px;
  background: #f8fbfe;
  border: 1px solid #eef4fa;
}

.option-sub {
  float: right;
  font-size: 11px;
  color: #a0b3c5;
  margin-left: 12px;
}

.form-empty {
  padding: 18px;
  border-radius: 12px;
  border: 1px dashed #dceafa;
  background: #fbfdff;
  text-align: center;
  font-size: 11.5px;
  color: #94a3b8;
}

.step-form-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px;
  border-radius: 12px;
  background: #f8fbfe;
  border: 1px solid #eef4fa;
}

.step-no {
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
  margin-top: 4px;
}

/* 预览 */
.preview-head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.preview-title {
  font-size: 16px;
  font-weight: 700;
  color: #1f2937;
}

.preview-sub {
  font-size: 11.5px;
  color: #94a3b8;
  margin-top: 3px;
}

.preview-desc {
  font-size: 12.5px;
  line-height: 1.8;
  color: #64748b;
  margin: 0 0 14px;
  padding: 12px 14px;
  border-radius: 12px;
  background: #f7fbfe;
  border: 1px solid #eef4fa;
}

.preview-meta {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  padding-bottom: 16px;
  border-bottom: 1px dashed var(--border);
}

.preview-meta div {
  text-align: center;
  padding: 8px 4px;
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
  font-size: 12px;
  color: #334155;
}

.preview-section {
  padding-top: 16px;
}

.preview-section-title {
  font-size: 12.5px;
  font-weight: 700;
  color: #475569;
  margin-bottom: 8px;
}

.preview-ing-list {
  display: flex;
  flex-direction: column;
}

.preview-ing {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 2px;
  font-size: 12px;
  color: #64748b;
  border-bottom: 1px dashed #eef3f8;
}

.preview-ing i {
  font-style: normal;
  font-size: 10px;
  color: #94a3b8;
  margin-left: 4px;
}

.preview-steps {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.preview-step {
  display: flex;
  gap: 9px;
}

.preview-step p {
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
  color: #64748b;
}

.preview-actions {
  display: flex;
  gap: 8px;
  margin-top: 20px;
}

.preview-actions .el-button {
  flex: 1;
}
</style>
