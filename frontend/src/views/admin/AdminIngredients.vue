<template>
  <div class="adm-page">
    <div class="adm-page-head">
      <div>
        <h1 class="adm-page-title">食材库管理</h1>
        <p class="adm-page-sub">维护食材基础档案、默认保质期与采购分区，供库存和菜谱统一引用。</p>
      </div>
      <div class="adm-head-actions">
        <el-button round :loading="loading" @click="load">
          <el-icon><Refresh /></el-icon> 刷新
        </el-button>
        <el-button type="primary" round @click="openCreate">
          <el-icon><Plus /></el-icon> 新增食材
        </el-button>
      </div>
    </div>

    <section class="adm-stat-grid">
      <div class="adm-stat">
        <div class="adm-stat-icon green"><el-icon><Food /></el-icon></div>
        <div class="adm-stat-label">食材档案</div>
        <div class="adm-stat-value">{{ ingredients.length }}<small>种</small></div>
        <div class="adm-stat-foot">供库存录入与菜谱引用</div>
      </div>
      <div class="adm-stat">
        <div class="adm-stat-icon"><el-icon><CollectionTag /></el-icon></div>
        <div class="adm-stat-label">分类覆盖</div>
        <div class="adm-stat-value">{{ categoryCount }}<small>类</small></div>
        <div class="adm-stat-foot">{{ categorySummary }}</div>
      </div>
      <div class="adm-stat">
        <div class="adm-stat-icon orange"><el-icon><Star /></el-icon></div>
        <div class="adm-stat-label">家庭常备品</div>
        <div class="adm-stat-value">{{ stapleCount }}<small>种</small></div>
        <div class="adm-stat-foot">按组别统一归类管理</div>
      </div>
      <div class="adm-stat">
        <div class="adm-stat-icon cyan"><el-icon><ShoppingCart /></el-icon></div>
        <div class="adm-stat-label">采购分区</div>
        <div class="adm-stat-value">{{ zoneCount }}<small>个</small></div>
        <div class="adm-stat-foot">采购清单按分区自动排序</div>
      </div>
    </section>

    <div class="adm-toolbar">
      <div class="adm-toolbar-left">
        <el-input v-model="filters.keyword" class="adm-search" placeholder="搜索食材名称" clearable>
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-select v-model="filters.category" placeholder="全部分类" clearable style="width: 132px">
          <el-option label="全部分类" value="" />
          <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
        </el-select>
        <el-select v-model="filters.zone" placeholder="全部分区" clearable style="width: 142px">
          <el-option label="全部分区" value="" />
          <el-option v-for="z in zones" :key="z" :label="z" :value="z" />
        </el-select>
        <el-checkbox v-model="filters.stapleOnly">只看家庭常备品</el-checkbox>
      </div>
      <div class="adm-toolbar-right">
        <span class="adm-hint">当前显示 {{ filtered.length }} / {{ ingredients.length }} 条</span>
      </div>
    </div>

    <section class="adm-panel adm-table-panel">
      <el-table :data="filtered" class="adm-table" row-key="id" v-loading="loading">
        <el-table-column label="食材" min-width="210">
          <template #default="{ row }">
            <div class="ing-cell">
              <div class="ing-icon">{{ row.icon || '🥘' }}</div>
              <div>
                <div class="ing-name">{{ row.name }}</div>
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="分类" width="110">
          <template #default="{ row }">
            <span class="adm-tag" :class="categoryClass(row.category)">{{ row.category }}</span>
          </template>
        </el-table-column>

        <el-table-column label="默认单位" width="94" align="center">
          <template #default="{ row }">
            <span class="unit-chip">{{ row.defaultUnit }}</span>
          </template>
        </el-table-column>

        <el-table-column label="建议保质期" width="130">
          <template #default="{ row }">
            <span class="unit-chip">{{ row.shelfLife }} 天</span>
          </template>
        </el-table-column>

        <el-table-column label="采购分区" width="120">
          <template #default="{ row }">
            <span class="adm-tag gray">{{ row.supermarketZone || '其他' }}</span>
          </template>
        </el-table-column>

        <el-table-column label="组别" width="130">
          <template #default="{ row }">
            <span v-if="row.isStaple" class="adm-tag orange">家庭常备品</span>
            <span v-else class="adm-cell-sub" style="margin: 0">—</span>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="132" align="right">
          <template #default="{ row }">
            <div class="adm-row-actions">
              <el-button text type="primary" size="small" @click="openEdit(row)">编辑</el-button>
              <el-button text type="danger" size="small" @click="remove(row)">删除</el-button>
            </div>
          </template>
        </el-table-column>

        <template #empty>
          <div class="adm-empty">
            <div class="adm-empty-icon">🥕</div>
            没有找到符合条件的食材
          </div>
        </template>
      </el-table>
    </section>

    <el-dialog v-model="dialogVisible" :title="editingId ? '编辑食材档案' : '新增食材档案'" width="620px" class="adm-dialog"
      append-to-body>
      <el-form :model="form" label-position="top">
        <div class="adm-form-row">
          <el-form-item label="食材名称" required>
            <el-input v-model="form.name" placeholder="例如：紫甘蓝" maxlength="20" />
          </el-form-item>
          <el-form-item label="食材分类">
            <el-select v-model="form.category" filterable allow-create default-first-option style="width: 100%">
              <el-option v-for="c in allCategories" :key="c" :label="c" :value="c" />
            </el-select>
          </el-form-item>
          <el-form-item label="默认单位">
            <el-input v-model="form.defaultUnit" placeholder="个 / 克 / 盒" maxlength="6" />
          </el-form-item>
        </div>

        <el-form-item label="图标">
          <div class="icon-field">
            <div class="icon-preview">{{ form.icon || '🥘' }}</div>
            <el-input v-model="form.icon" placeholder="输入一个 Emoji" maxlength="4" style="width: 160px" />
            <div class="icon-options">
              <button v-for="icon in iconOptions" :key="icon" type="button" class="icon-option"
                :class="{ active: form.icon === icon }" @click="form.icon = icon">{{ icon }}</button>
            </div>
          </div>
        </el-form-item>

        <div class="adm-form-row">
          <el-form-item label="建议保质期（天）">
            <el-input-number v-model="form.shelfLife" :min="0" :max="3650" style="width: 100%" />
          </el-form-item>
          <el-form-item label="采购分区">
            <el-select v-model="form.supermarketZone" filterable allow-create default-first-option style="width: 100%">
              <el-option v-for="z in zoneOptions" :key="z" :label="z" :value="z" />
            </el-select>
          </el-form-item>
        </div>

        <div class="staple-box">
          <div class="staple-main">
            <el-switch v-model="form.isStaple" />
            <div>
              <div class="staple-title">归入家庭常备品组别</div>
              <div class="staple-sub">家庭常备品作为一种组别，用于食材分类和筛选，不再设置库存阈值。</div>
            </div>
          </div>
        </div>

        <div class="adm-form-tip" style="margin-top: 10px">
          修改保质期只影响之后新增的库存记录，不会修改已有食材的到期日。
        </div>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">{{ editingId ? '保存修改' : '创建档案' }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  CollectionTag,
  Food,
  Plus,
  Refresh,
  Search,
  ShoppingCart,
  Star,
} from '@element-plus/icons-vue';
import { ingredientApi } from '../../api';
import { appendLog, currentAdminName } from '../../admin/store';

const route = useRoute();
const router = useRouter();
const ingredients = ref<any[]>([]);
const loading = ref(false);
const saving = ref(false);
const dialogVisible = ref(false);
const editingId = ref<number | null>(null);

const filters = reactive({
  keyword: '',
  category: '',
  zone: '',
  stapleOnly: false,
});

const form = reactive<any>({
  name: '',
  category: '蔬菜',
  defaultUnit: '份',
  shelfLife: 7,
  icon: '🥘',
  supermarketZone: '其他',
  isStaple: false,
});

const iconOptions = ['🍅', '🥦', '🥬', '🥕', '🥔', '🫑', '🍆', '🌽', '🍎', '🍌', '🍇', '🍊', '🥩', '🍗', '🥚', '🥛', '🐟', '🦐', '🍚', '🍜', '🧂', '🍄'];
const defaultCategories = ['蔬菜', '水果', '肉类', '水产', '蛋奶', '主食', '调料', '其他'];
const zoneOptions = ['蔬果区', '肉蛋奶区', '粮油调味区', '冷冻食品区', '其他'];

const categories = computed(() => Array.from(new Set(ingredients.value.map((i) => i.category))).sort());
const allCategories = computed(() => Array.from(new Set([...defaultCategories, ...categories.value])));
const zones = computed(() => Array.from(new Set(ingredients.value.map((i) => i.supermarketZone).filter(Boolean))));
const categoryCount = computed(() => categories.value.length);
const stapleCount = computed(() => ingredients.value.filter((i) => i.isStaple).length);
const zoneCount = computed(() => zones.value.length);
const categorySummary = computed(() =>
  categories.value.slice(0, 4).map((c) => `${c} ${ingredients.value.filter((i) => i.category === c).length}`).join(' · ') || '暂无数据',
);

const filtered = computed(() =>
  ingredients.value.filter((i) => {
    const keyword = filters.keyword.trim().toLowerCase();
    const matchKeyword = !keyword || i.name.toLowerCase().includes(keyword);
    const matchCategory = !filters.category || i.category === filters.category;
    const matchZone = !filters.zone || i.supermarketZone === filters.zone;
    const matchStaple = !filters.stapleOnly || i.isStaple;
    return matchKeyword && matchCategory && matchZone && matchStaple;
  }),
);

if (route.query.new) openCreate();

function categoryClass(category: string) {
  const map: Record<string, string> = {
    蔬菜: 'green',
    水果: 'orange',
    肉类: 'red',
    水产: 'cyan',
    蛋奶: 'purple',
    主食: 'orange',
    调料: 'gray',
  };
  return map[category] || 'gray';
}

async function load() {
  loading.value = true;
  try {
    ingredients.value = (await ingredientApi.list()) as any;
  } catch {
    /* 错误提示由 axios 拦截器处理 */
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  editingId.value = null;
  Object.assign(form, {
    name: '',
    category: '蔬菜',
    defaultUnit: '份',
    shelfLife: 7,
    icon: '🥘',
    supermarketZone: '其他',
    isStaple: false,
  });
  dialogVisible.value = true;
}

function openEdit(row: any) {
  editingId.value = row.id;
  Object.assign(form, {
    name: row.name,
    category: row.category,
    defaultUnit: row.defaultUnit,
    shelfLife: row.shelfLife ?? 7,
    icon: row.icon || '🥘',
    supermarketZone: row.supermarketZone || '其他',
    isStaple: !!row.isStaple,
  });
  dialogVisible.value = true;
}

async function save() {
  if (!form.name.trim()) {
    ElMessage.warning('请填写食材名称');
    return;
  }
  const payload = {
    name: form.name.trim(),
    category: form.category || '其他',
    defaultUnit: form.defaultUnit || '份',
    shelfLife: form.shelfLife,
    icon: form.icon,
    supermarketZone: form.supermarketZone,
    isStaple: form.isStaple,
  };
  saving.value = true;
  try {
    if (editingId.value) {
      await ingredientApi.update(editingId.value, payload);
      appendLog({
        operator: currentAdminName(),
        role: '超级管理员',
        action: '编辑食材档案',
        target: payload.name,
        level: 'success',
      });
      ElMessage.success('食材档案已更新');
    } else {
      await ingredientApi.create(payload);
      appendLog({
        operator: currentAdminName(),
        role: '超级管理员',
        action: '新增食材档案',
        target: payload.name,
        level: 'success',
      });
      ElMessage.success('食材档案已创建');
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
      `确定删除「${row.name}」的食材档案吗？已被库存或菜谱引用的食材无法删除。`,
      '删除食材',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' },
    );
  } catch {
    return;
  }
  try {
    await ingredientApi.remove(row.id);
    appendLog({
      operator: currentAdminName(),
      role: '超级管理员',
      action: '删除食材档案',
      target: row.name,
      level: 'warn',
    });
    ElMessage.success('食材档案已删除');
    await load();
  } catch {
    /* 错误提示由 axios 拦截器处理 */
  }
}

load();
</script>

<style scoped>
.ing-cell {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
}

.ing-icon {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: #f5faff;
  border: 1px solid #eaf3fb;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  flex-shrink: 0;
}

.ing-name {
  font-size: 13px;
  font-weight: 600;
  color: #1f2937;
}

.ing-sub {
  font-size: 11px;
  color: #94a3b8;
  margin-top: 2px;
  max-width: 230px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.unit-chip {
  display: inline-block;
  padding: 2px 9px;
  border-radius: 7px;
  background: #f4f8fc;
  border: 1px solid #eaf1f8;
  font-size: 11px;
  color: #64748b;
}

.shelf-row {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 10.5px;
  color: #64748b;
}

.shelf-row span {
  padding: 2px 7px;
  border-radius: 6px;
  background: #f7fafd;
  border: 1px solid #eef3f8;
  white-space: nowrap;
}

.icon-field {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.icon-preview {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  background: #f5faff;
  border: 1px solid #eaf3fb;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
}

.icon-options {
  display: flex;
  gap: 3px;
  flex-wrap: wrap;
}

.icon-option {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  cursor: pointer;
  font-size: 15px;
  line-height: 1;
  transition: all 0.15s ease;
}

.icon-option:hover {
  background: #f0f7fe;
}

.icon-option.active {
  background: var(--brand-light);
  border-color: #bcd8f1;
}

.staple-box {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  border-radius: 14px;
  background: #f7fbfe;
  border: 1px solid #eaf2fa;
  flex-wrap: wrap;
}

.staple-main {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.staple-title {
  font-size: 12.5px;
  font-weight: 700;
  color: #334155;
}

.staple-sub {
  font-size: 11px;
  color: #94a3b8;
  margin-top: 2px;
  max-width: 340px;
  line-height: 1.5;
}

.threshold-item {
  margin-bottom: 0;
}
</style>
