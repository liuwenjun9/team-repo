<template>
  <div class="page">
    <div class="page-header">
      <div>
        <h1 class="page-title">我的冰箱</h1>
        <p class="page-subtitle">按批次记录每一份食材，先到期先消耗，减少浪费。</p>
      </div>
      <div class="header-actions">
        <el-button round @click="load">
          <el-icon>
            <Refresh />
          </el-icon> 刷新
        </el-button>
        <el-button type="primary" round @click="openAdd">
          <el-icon>
            <Plus />
          </el-icon> 添加食材
        </el-button>
      </div>
    </div>

    <div class="toolbar card">
      <div class="tabs">
        <button v-for="tab in locationTabs" :key="tab.value" class="tab"
          :class="{ active: filters.location === tab.value }" @click="selectLocation(tab.value)">
          {{ tab.label }}
          <span class="tab-count">{{ countByLocation(tab.value) }}</span>
        </button>
      </div>
      <div class="toolbar-right">
        <el-select v-model="filters.name" placeholder="全部食材" clearable class="name-select">
          <el-option v-for="name in nameOptions" :key="name" :label="name" :value="name" />
        </el-select>
        <el-input v-model="filters.keyword" placeholder="搜索食材" clearable class="search" @input="load">
          <template #prefix><el-icon>
              <Search />
            </el-icon></template>
        </el-input>
        <el-select v-model="filters.status" placeholder="全部状态" clearable class="status-select" @change="load">
          <el-option label="全部状态" value="" />
          <el-option label="🔴 3 天内（临期）" value="expiring" />
          <el-option label="🟡 4–7 天" value="yellow" />
          <el-option label="🟢 7 天以上" value="green" />
          <el-option label="⚪ 已过期" value="expired" />
        </el-select>
      </div>
    </div>

    <div class="summary-row">
      <span class="summary-item">共 <b>{{ displayItems.length }}</b> 条记录</span>
      <span class="summary-item">临期 <b class="warn">{{ summary.expiring || 0 }}</b></span>
      <span class="summary-item">已过期 <b class="muted-count">{{ summary.expired || 0 }}</b></span>
      <span class="level-legend">
        <i class="dot green" /> 7 天以上
        <i class="dot yellow" /> 4–7 天
        <i class="dot red" /> 3 天内
        <i class="dot gray" /> 过期
      </span>
    </div>

    <div v-if="displayItems.length" class="inventory-grid">
      <div v-for="item in displayItems" :key="item.id" class="inv-card card" :class="[item.status, item.level]">
        <div class="inv-top">
          <div class="inv-icon">{{ item.icon }}</div>
          <div class="inv-title">
            <div class="inv-name">{{ item.name }}</div>
            <div class="inv-cat">{{ item.category }} · {{ item.location }}</div>
          </div>
          <el-dropdown trigger="hover" @command="(cmd) => onCommand(cmd, item)">
            <span class="inv-more"><el-icon>
                <MoreFilled />
              </el-icon></span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="edit">编辑信息</el-dropdown-item>
                <el-dropdown-item command="delete" divided>删除记录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>

        <div class="inv-qty">
          <span class="qty-num">{{ item.quantity }}</span>
          <span class="qty-unit">{{ item.unit }}</span>
        </div>

        <div class="inv-tags">
          <span class="pill"
            :class="item.status === 'expired' ? 'gray' : item.level === 'red' ? 'danger' : item.level === 'yellow' ? 'warn' : ''">
            {{ expiryText(item) }}
          </span>
        </div>

        <div class="inv-expire">入库：{{ formatDateTime(item.createdAt) }}</div>
        <div class="inv-expire">到期日：{{ formatDate(item.expireDate) }}</div>

        <div class="inv-actions">
          <el-button size="small" round @click="openConsume(item)">用掉</el-button>
          <el-button size="small" round @click="openWaste(item)">丢弃</el-button>
        </div>
      </div>
    </div>

    <el-empty v-else description="这里还没有食材，先拍张照或手动添加吧">
      <el-button type="primary" round @click="openAdd">添加第一份食材</el-button>
    </el-empty>

    <!-- 添加 / 编辑 -->
    <el-dialog v-model="dialogVisible" :title="editing ? '编辑食材' : '添加食材'" width="440px" class="food-dialog">
      <el-form :model="form" label-position="top">
        <el-form-item label="食材名称">
          <el-select v-model="form.name" filterable allow-create default-first-option placeholder="搜索或输入食材名称"
            :disabled="editing" style="width: 100%" @change="onNameChange">
            <el-option v-for="ing in ingredients" :key="ing.id" :label="ing.name" :value="ing.name">
              <span>{{ ing.icon }} {{ ing.name }}</span>
              <span class="option-cat">{{ ing.category }}</span>
            </el-option>
          </el-select>
        </el-form-item>

        <div class="form-row">
          <el-form-item label="数量" class="grow">
            <el-input-number v-model="form.quantity" :min="0.1" :step="1" :precision="2" style="width: 100%" />
          </el-form-item>
          <el-form-item label="单位" class="unit">
            <el-input v-model="form.unit" />
          </el-form-item>
        </div>

        <div class="form-row">
          <el-form-item label="存放位置" class="grow">
            <el-radio-group v-model="form.location">
              <el-radio-button value="冷藏">冷藏</el-radio-button>
              <el-radio-button value="冷冻">冷冻</el-radio-button>
              <el-radio-button value="常温">常温</el-radio-button>
            </el-radio-group>
          </el-form-item>
        </div>

        <div class="form-row">
          <el-form-item label="到期日（不填按品类自动估算）" class="grow">
            <el-date-picker v-model="form.expireDate" type="date" value-format="YYYY-MM-DD" placeholder="选择日期"
              style="width: 100%" />
          </el-form-item>
          <el-form-item label="价格（可选）" class="price">
            <el-input-number v-model="form.price" :min="0" :precision="2" style="width: 100%" />
          </el-form-item>
        </div>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>

    <!-- 用掉 -->
    <el-dialog v-model="consumeVisible" title="用掉食材" width="360px">
      <div class="dialog-food">
        <span class="dialog-icon">{{ current?.icon }}</span>
        <div>
          <div class="dialog-name">{{ current?.name }}</div>
          <div class="muted">当前 {{ current?.quantity }}{{ current?.unit }}</div>
        </div>
      </div>
      <el-form label-position="top">
        <el-form-item label="用掉数量">
          <el-input-number v-model="consumeForm.quantity" :min="0.1" :max="current?.quantity || 1" :precision="2"
            style="width: 100%" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="consumeVisible = false">取消</el-button>
        <el-button type="primary" @click="doConsume">确认</el-button>
      </template>
    </el-dialog>

    <!-- 丢弃 -->
    <el-dialog v-model="wasteVisible" title="丢弃食材" width="380px">
      <div class="dialog-food">
        <span class="dialog-icon">{{ current?.icon }}</span>
        <div>
          <div class="dialog-name">{{ current?.name }}</div>
          <div class="muted">丢弃会计入浪费统计</div>
        </div>
      </div>
      <el-form label-position="top">
        <el-form-item label="丢弃数量">
          <el-input-number v-model="wasteForm.quantity" :min="0.1" :max="current?.quantity || 1" :precision="2"
            style="width: 100%" />
        </el-form-item>
        <el-form-item label="原因">
          <el-select v-model="wasteForm.reason" placeholder="请选择原因" style="width: 100%">
            <el-option v-for="r in wasteReasons" :key="r" :label="r" :value="r" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="wasteVisible = false">取消</el-button>
        <el-button type="danger" @click="doWaste">确认丢弃</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Plus, Refresh, Search, MoreFilled } from '@element-plus/icons-vue';
import { ingredientApi, inventoryApi } from '../api';
import { dateOnly, formatDate as formatDateValue } from '../utils/date';

const route = useRoute();
const items = ref<any[]>([]);
const ingredients = ref<any[]>([]);
const summary = ref<any>({});

const filters = reactive({
  location: '',
  status: (route.query.status as string) || '',
  keyword: '',
  name: '',
});

const locationTabs = [
  { label: '全部', value: '' },
  { label: '冷藏', value: '冷藏' },
  { label: '冷冻', value: '冷冻' },
  { label: '常温', value: '常温' },
];

const dialogVisible = ref(false);
const editing = ref(false);
const saving = ref(false);
const form = reactive<any>({
  id: null,
  name: '',
  quantity: 1,
  unit: '份',
  location: '冷藏',
  expireDate: '',
  price: null,
});

const current = ref<any>(null);
const consumeVisible = ref(false);
const consumeForm = reactive({ quantity: 1 });
const wasteVisible = ref(false);
const wasteForm = reactive({ quantity: 1, reason: '过期' });
const wasteReasons = ['过期', '变质', '做多了', '不喜欢吃', '其他'];

const allBatches = ref<any[]>([]);

const nameOptions = computed(() =>
  Array.from(new Set(allBatches.value.map((item) => item.name))).sort((a, b) => a.localeCompare(b, 'zh-CN')),
);

const displayItems = computed(() =>
  filters.name ? items.value.filter((item) => item.name === filters.name) : items.value,
);

async function load() {
  const params: any = {};
  if (filters.location) params.location = filters.location;
  if (filters.status) {
    if (['red', 'yellow', 'green'].includes(filters.status)) params.level = filters.status;
    else params.status = filters.status;
  }
  if (filters.keyword) params.keyword = filters.keyword;
  const [list, sum, all] = await Promise.all([
    inventoryApi.list(params),
    inventoryApi.summary(filters.location || undefined),
    inventoryApi.list(),
  ]);
  items.value = list as any;
  summary.value = sum;
  allBatches.value = all as any;
}

function countByLocation(location: string) {
  if (!location) return summary.value.total ?? summary.value.count ?? 0;
  return summary.value.locations?.[location] || 0;
}

function selectLocation(location: string) {
  if (filters.location === location) return;
  filters.location = location;
  filters.name = '';
  load();
}

function expiryText(item: any) {
  if (item.daysLeft < 0) return `已过期 ${-item.daysLeft} 天`;
  if (item.daysLeft === 0) return '今天到期';
  return `${item.daysLeft} 天后到期`;
}

function formatDate(value: string) {
  return formatDateValue(value);
}

function formatDateTime(value: string) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function onNameChange(name: string) {
  const ing = ingredients.value.find((i) => i.name === name);
  if (ing) form.unit = ing.defaultUnit;
}

function openAdd() {
  editing.value = false;
  Object.assign(form, { id: null, name: '', quantity: 1, unit: '份', location: '冷藏', expireDate: '', price: null });
  dialogVisible.value = true;
}

function onCommand(cmd: string, item: any) {
  if (cmd === 'edit') {
    editing.value = true;
    Object.assign(form, {
      id: item.id,
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      location: item.location,
      expireDate: dateOnly(item.expireDate),
      price: item.price,
    });
    dialogVisible.value = true;
  }
  if (cmd === 'delete') removeItem(item);
}

async function save() {
  if (!form.name) return ElMessage.warning('请选择或输入食材名称');
  if (!form.quantity || form.quantity <= 0) return ElMessage.warning('数量必须大于 0');
  saving.value = true;
  try {
    if (editing.value) {
      await inventoryApi.update(form.id, {
        quantity: form.quantity,
        unit: form.unit,
        location: form.location,
        expireDate: form.expireDate || undefined,
        price: form.price,
      });
      ElMessage.success('已更新');
    } else {
      await inventoryApi.add({ ...form });
      ElMessage.success('已加入冰箱');
    }
    dialogVisible.value = false;
    await load();
  } finally {
    saving.value = false;
  }
}

function openConsume(item: any) {
  current.value = item;
  consumeForm.quantity = item.quantity;
  consumeVisible.value = true;
}

async function doConsume() {
  await inventoryApi.consume(current.value.id, { quantity: consumeForm.quantity });
  ElMessage.success('已记录消耗');
  consumeVisible.value = false;
  await load();
}

function openWaste(item: any) {
  current.value = item;
  wasteForm.quantity = item.quantity;
  wasteForm.reason = '过期';
  wasteVisible.value = true;
}

async function doWaste() {
  await inventoryApi.waste(current.value.id, { quantity: wasteForm.quantity, reason: wasteForm.reason });
  ElMessage.success('已记录丢弃，感谢你如实记录');
  wasteVisible.value = false;
  await load();
}

async function removeItem(item: any) {
  await ElMessageBox.confirm(`确定删除「${item.name}」这条库存记录吗？`, '删除确认', { type: 'warning' });
  await inventoryApi.remove(item.id);
  ElMessage.success('已删除');
  await load();
}

onMounted(async () => {
  await load();
  ingredients.value = (await ingredientApi.list()) as any;
});
</script>

<style scoped>
.header-actions {
  display: flex;
  gap: 10px;
}

.toolbar {
  padding: 14px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}

.tabs {
  display: flex;
  gap: 6px;
  background: #f3f7fc;
  padding: 4px;
  border-radius: 12px;
}

.tab {
  border: none;
  background: transparent;
  padding: 7px 14px;
  border-radius: 9px;
  font-size: 13px;
  color: #5b6b7a;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 6px;
  transition: all 0.18s ease;
}

.tab.active {
  background: #fff;
  color: var(--brand-dark);
  font-weight: 600;
  box-shadow: 0 2px 8px rgba(31, 122, 77, 0.1);
}

.tab-count {
  font-size: 11px;
  background: #e6eef7;
  border-radius: 999px;
  padding: 1px 6px;
}

.tab.active .tab-count {
  background: var(--brand-light);
  color: var(--brand-dark);
}

.toolbar-right {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.name-select {
  width: 130px;
}

.search {
  width: 170px;
}

.status-select {
  width: 150px;
}

.summary-row {
  display: flex;
  gap: 22px;
  padding: 4px 2px 14px;
  font-size: 13px;
  color: var(--muted);
  flex-wrap: wrap;
}

.summary-item b {
  color: var(--text);
  font-size: 15px;
}

.summary-item b.warn {
  color: #d97706;
}

.summary-item b.danger {
  color: #dc2626;
}

.summary-item b.muted-count {
  color: #8a96a3;
}

.level-legend {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}

.level-legend .dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
  margin-left: 8px;
}

.level-legend .dot.green {
  background: #22c55e;
  margin-left: 0;
}

.level-legend .dot.yellow {
  background: #f59e0b;
}

.level-legend .dot.red {
  background: #ef4444;
}

.level-legend .dot.gray {
  background: #9aa5af;
}

.inventory-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 14px;
}

.inv-card {
  padding: 16px;
  position: relative;
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.inv-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 14px 34px rgba(31, 122, 77, 0.12);
}

.inv-card.expiring {
  border-color: #f5d9a8;
}

.inv-card.green {
  border-left: 4px solid #22c55e;
}

.inv-card.yellow {
  border-left: 4px solid #f59e0b;
  background: #fffdf7;
}

.inv-card.red {
  border-left: 4px solid #ef4444;
  background: #fffafa;
}

/* 已过期统一用灰色，和“3 天内”红色区分开 */
.inv-card.expired {
  border-color: #dfe4e9;
  border-left: 4px solid #9aa5af;
  background: #f7f8f9;
}

.inv-top {
  display: flex;
  align-items: center;
  gap: 10px;
}

.inv-icon {
  width: 42px;
  height: 42px;
  border-radius: 13px;
  background: #f4f9f6;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 21px;
}

.inv-title {
  flex: 1;
  min-width: 0;
}

.inv-name {
  font-size: 15px;
  font-weight: 700;
}

.inv-cat {
  font-size: 11px;
  color: var(--muted);
  margin-top: 2px;
}

.inv-more {
  color: #93a4b5;
  cursor: pointer;
  display: flex;
  padding: 4px;
}

.inv-qty {
  margin: 14px 0 10px;
  display: flex;
  align-items: baseline;
  gap: 4px;
}

.qty-num {
  font-size: 28px;
  font-weight: 700;
  color: var(--brand-dark);
  line-height: 1;
}

.qty-unit {
  font-size: 12px;
  color: var(--muted);
}

.inv-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}

.inv-expire {
  font-size: 11px;
  color: #9ca3af;
}

.inv-actions {
  display: flex;
  gap: 8px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed var(--border);
}

.inv-actions .el-button {
  flex: 1;
  margin: 0;
}

.option-cat {
  float: right;
  color: #9ca3af;
  font-size: 12px;
}

.form-row {
  display: flex;
  gap: 12px;
}

.form-row .grow {
  flex: 1;
}

.form-row .unit {
  width: 100px;
}

.form-row .price {
  width: 140px;
}

.dialog-food {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  background: #f6fafe;
  border-radius: 12px;
  margin-bottom: 16px;
}

.dialog-icon {
  font-size: 26px;
}

.dialog-name {
  font-weight: 600;
}

@media (max-width: 768px) {
  .header-actions .el-button span {
    display: none;
  }

  .toolbar {
    padding: 10px;
  }

  .tabs {
    width: 100%;
    overflow-x: auto;
  }

  .toolbar-right {
    width: 100%;
  }

  .search {
    flex: 1;
    width: auto;
  }

  .status-select {
    width: 130px;
  }

  .inventory-grid {
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
  }

  .inv-card {
    padding: 12px;
  }

  .qty-num {
    font-size: 22px;
  }

  .inv-actions {
    flex-direction: column;
  }
}
</style>
