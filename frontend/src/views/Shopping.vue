<template>
  <div class="page">
    <div class="page-header">
      <div>
        <h1 class="page-title">采购清单</h1>
        <p class="page-subtitle">菜单缺料和低库存常备品会自动汇总，按超市分区排好；勾选食材后加入右侧计划，确认再统一入库。</p>
      </div>
      <div class="header-actions">
        <el-button round :loading="generating" @click="generateFromMenu">
          <el-icon>
            <MagicStick />
          </el-icon> 从菜单生成
        </el-button>
        <el-button round @click="load">
          <el-icon>
            <Refresh />
          </el-icon> 刷新
        </el-button>
      </div>
    </div>

    <div class="add-bar card">
      <el-input v-model="newItem.name" placeholder="要买什么？例如：面条" class="add-name" @keyup.enter="addItem" />
      <el-input-number v-model="newItem.quantity" :min="0.1" :precision="2" class="add-qty" />
      <el-input v-model="newItem.unit" placeholder="单位" class="add-unit" />
      <el-button type="primary" round @click="addItem">
        <el-icon>
          <Plus />
        </el-icon> 添加
      </el-button>
    </div>

    <div class="shopping-grid">
      <div class="card list-card">
        <div class="list-head">
          <span class="section-title" style="margin: 0">待采购（{{ pending.length }}）</span>
          <div class="list-tools">
            <el-checkbox v-model="selectAll" :indeterminate="somePlanned" :disabled="!pending.length">全选</el-checkbox>
          </div>
        </div>

        <div v-if="pending.length">
          <div v-for="group in pendingGroups" :key="group.zone" class="zone-group">
            <div class="zone-head">
              <span>{{ zoneIcon(group.zone) }} {{ group.zone }}</span>
              <span class="muted small">{{ group.items.length }} 项</span>
            </div>
            <div v-for="item in group.items" :key="item.id" class="shop-item" :class="{ planned: isPlanned(item) }">
              <el-checkbox :model-value="isPlanned(item)" size="large" @change="(v) => togglePlan(item, v)" />
              <div class="shop-icon">{{ item.icon || iconOf(item.name) }}</div>
              <div class="shop-info">
                <div class="shop-name">{{ item.name }}</div>
                <div class="shop-meta">
                  {{ item.quantity }}{{ item.unit }}
                  <span v-if="item.source === 'menu'" class="pill gray tiny">菜单缺料</span>
                  <span v-else-if="item.source === 'staple'" class="pill gray tiny">常备品偏低</span>
                  <span v-else-if="item.source === 'recipe'" class="pill gray tiny">来自菜谱</span>
                </div>
              </div>
              <el-button text type="danger" size="small" @click="removeItem(item)">删除</el-button>
            </div>
          </div>
        </div>
        <div v-else class="empty">
          清单空空的，去菜单编排点「生成购物清单」试试
        </div>
      </div>

      <div class="side">
        <div class="card checkout-card">
          <div class="checkout-title">计划入库</div>
          <p class="muted small">勾选左侧食材后会加入这里，确认后统一加入冰箱库存。</p>
          <div class="checkout-count">
            <span>{{ planned.length }}</span> 件计划入库
          </div>

          <div v-if="planned.length" class="plan-list">
            <div v-for="item in planned" :key="item.id" class="plan-item">
              <span class="plan-icon">{{ item.icon || iconOf(item.name) }}</span>
              <span class="plan-name">{{ item.name }}</span>
              <span class="plan-qty">{{ item.quantity }}{{ item.unit }}</span>
              <button type="button" class="plan-remove" :title="`取消入库 ${item.name}`" :aria-label="`取消入库 ${item.name}`"
                @click="unselect(item)">×</button>
            </div>
          </div>
          <div v-else class="plan-empty">还没有计划入库的食材</div>

          <el-button type="primary" round size="large" class="checkout-btn" :loading="checkingOut"
            :disabled="!planned.length" @click="checkout">
            确认入库
          </el-button>
          <div class="checkout-tip">入库后会按食材默认保质期生成库存记录，可在冰箱里修改。</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { MagicStick, Plus, Refresh } from '@element-plus/icons-vue';
import { shoppingApi } from '../api';

const items = ref<any[]>([]);
const selectedIds = ref<number[]>([]);
const checkingOut = ref(false);
const generating = ref(false);
const newItem = reactive({ name: '', quantity: 1, unit: '份' });

const pending = computed(() => items.value);
const planned = computed(() => items.value.filter((i) => selectedIds.value.includes(i.id)));
const allPlanned = computed(() => items.value.length > 0 && planned.value.length === items.value.length);
const somePlanned = computed(() => planned.value.length > 0 && planned.value.length < items.value.length);
const selectAll = computed({
  get: () => allPlanned.value,
  set: (value: boolean) => {
    selectedIds.value = value ? items.value.map((item) => item.id) : [];
  },
});

function isPlanned(item: any) {
  return selectedIds.value.includes(item.id);
}

function togglePlan(item: any, value: any) {
  if (value) {
    if (!selectedIds.value.includes(item.id)) selectedIds.value = [...selectedIds.value, item.id];
  } else {
    unselect(item);
  }
}

function unselect(item: any) {
  selectedIds.value = selectedIds.value.filter((id) => id !== item.id);
}

function pruneSelection() {
  const ids = new Set(items.value.map((i) => i.id));
  selectedIds.value = selectedIds.value.filter((id) => ids.has(id));
}

const ZONE_ORDER = ['蔬果区', '肉蛋奶区', '粮油调味区', '其他'];
const pendingGroups = computed(() =>
  ZONE_ORDER.map((zone) => ({
    zone,
    items: pending.value.filter((i) => (i.zone || '其他') === zone),
  })).filter((g) => g.items.length),
);

function zoneIcon(zone: string) {
  if (zone === '蔬果区') return '🥬';
  if (zone === '肉蛋奶区') return '🥩';
  if (zone === '粮油调味区') return '🍚';
  return '🛒';
}

const iconMap: Record<string, string> = {
  牛奶: '🥛', 鸡蛋: '🥚', 面条: '🍜', 西红柿: '🍅', 土豆: '🥔',
  青椒: '🫑', 西兰花: '🥦', 鸡胸肉: '🍗', 牛腩: '🥩', 大蒜: '🧄',
};

function iconOf(name: string) {
  return iconMap[name] || '🛒';
}

async function load() {
  items.value = (await shoppingApi.list()) as any;
  pruneSelection();
}

async function addItem() {
  if (!newItem.name.trim()) return ElMessage.warning('请输入物品名称');
  await shoppingApi.add({ ...newItem });
  newItem.name = '';
  newItem.quantity = 1;
  ElMessage.success('已加入清单');
  await load();
}

async function generateFromMenu() {
  generating.value = true;
  try {
    const res: any = await shoppingApi.fromMenu();
    ElMessage.success(res.added ? `已从菜单编排加入 ${res.added} 样物品` : '清单已是最新，没有新增物品');
    items.value = res.items;
    pruneSelection();
  } finally {
    generating.value = false;
  }
}

async function removeItem(item: any) {
  await shoppingApi.remove(item.id);
  unselect(item);
  await load();
}

async function checkout() {
  if (!selectedIds.value.length) return;
  checkingOut.value = true;
  try {
    const res: any = await shoppingApi.checkout(selectedIds.value);
    ElMessage.success(`${res.count} 件物品已入库`);
    selectedIds.value = [];
    await load();
  } finally {
    checkingOut.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.add-bar {
  padding: 14px 16px;
  display: flex;
  gap: 10px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.header-actions {
  display: flex;
  gap: 10px;
}

.zone-group {
  padding-top: 8px;
}

.zone-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 700;
  color: var(--brand-dark);
  padding: 10px 0 6px;
  border-bottom: 1px solid var(--border);
}

.add-name {
  flex: 1;
  min-width: 160px;
}

.add-qty {
  width: 120px;
}

.add-unit {
  width: 90px;
}

.shopping-grid {
  display: grid;
  grid-template-columns: 1.5fr 1fr;
  gap: 16px;
  align-items: start;
}

.list-card {
  padding: 18px 20px;
}

.list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--border);
}

.list-tools {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}


.shop-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px dashed var(--border);
  transition: background 0.16s ease;
}

.shop-item.planned {
  padding-left: 8px;
  padding-right: 8px;
  border-radius: 10px;
  background: #f2f8ff;
}

.shop-item:last-child {
  border-bottom: none;
}

.shop-icon {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: #f4f9fe;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
}

.shop-info {
  flex: 1;
}

.shop-name {
  font-size: 14px;
  font-weight: 600;
}

.shop-meta {
  font-size: 12px;
  color: var(--muted);
  margin-top: 3px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.tiny {
  font-size: 10px;
  padding: 1px 6px;
}

.side {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.checkout-card {
  padding: 22px;
  background: linear-gradient(150deg, #ffffff, #edf5fd);
}

.checkout-title {
  font-size: 18px;
  font-weight: 700;
}

.checkout-count {
  margin: 16px 0;
  font-size: 13px;
  color: var(--muted);
}

.checkout-count span {
  font-size: 30px;
  font-weight: 700;
  color: var(--brand-dark);
  margin-right: 4px;
}

.plan-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 260px;
  margin: 0 0 16px;
  overflow-y: auto;
}

.plan-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid #e2eef9;
  border-radius: 10px;
  background: #fff;
}

.plan-icon {
  font-size: 16px;
}

.plan-name {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.plan-qty {
  font-size: 12px;
  color: var(--muted);
  flex-shrink: 0;
}

.plan-remove {
  width: 20px;
  height: 20px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: #fdecec;
  color: var(--danger);
  font-family: inherit;
  font-size: 14px;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.15s ease, color 0.15s ease;
}

.plan-remove:hover {
  background: var(--danger);
  color: #fff;
}

.plan-empty {
  padding: 18px 0 20px;
  text-align: center;
  font-size: 12px;
  color: #a3b2c2;
}

.checkout-btn {
  width: 100%;
}

.checkout-tip {
  font-size: 11px;
  color: #9ca3af;
  margin-top: 12px;
  line-height: 1.6;
}

@media (max-width: 900px) {
  .shopping-grid {
    grid-template-columns: 1fr;
  }

  .add-bar {
    padding: 10px;
  }

  .add-name {
    width: 100%;
    flex: 1 1 100%;
  }

  .add-qty {
    width: 110px;
  }

  .add-unit {
    width: 80px;
  }
}
</style>
