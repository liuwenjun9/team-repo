<template>
  <div class="shell">
    <aside class="sidebar">
      <div class="logo">
        <div class="logo-mark"><img src="/logo.png" alt="冰箱管家" /></div>
        <div>
          <div class="logo-name">冰箱管家</div>
          <div class="logo-sub">智能冰箱食材管理</div>
        </div>
      </div>
      <!-- 侧导航 -->
      <nav class="nav">
        <router-link v-for="item in navs" :key="item.path" :to="item.path" class="nav-item"
          :class="{ active: isActive(item.path) }">
          <el-icon>
            <component :is="item.icon" />
          </el-icon>
          <span>{{ item.label }}</span>
        </router-link>
      </nav>

      <!-- <div class="sidebar-footer">
        <div class="family-chip">
          <el-icon>
            <Food />
          </el-icon>
          <div>
            <div class="family-name">我的冰箱</div>
            <div class="family-sub">单机版 · 数据保存在本机</div>
          </div>
        </div>
      </div> -->
    </aside>

    <main class="main">
      <header class="topbar">
        <div class="topbar-left">
          <div class="mobile-logo"><img src="/logo.png" alt="冰箱管家" /></div>
          <div>
            <div class="topbar-title">{{ pageTitle }}</div>
            <div class="topbar-sub">{{ today }}</div>
          </div>
        </div>
        <div class="topbar-right">
          <el-button class="scan-btn" type="primary" round @click="$router.push('/scan')">
            <el-icon>
              <Camera />
            </el-icon>
            <span class="scan-text">拍照入库</span>
          </el-button>
        </div>

        <!-- 显示当前路由对应的页面组件 -->
      </header>
      <router-view v-slot="{ Component }">
        <transition name="fade" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </main>

    <nav class="tabbar">
      <router-link v-for="item in mobileNavs" :key="item.path" :to="item.path" class="tab-item"
        :class="{ active: isActive(item.path), center: item.center }">
        <div class="tab-icon" :class="{ raised: item.center }">
          <el-icon>
            <component :is="item.icon" />
          </el-icon>
        </div>
        <span>{{ item.label }}</span>
      </router-link>
    </nav>

    <button type="button" class="admin-fab" title="进入管理后台" @click="$router.push('/admin')">
      <el-icon>
        <Setting />
      </el-icon>
      <span>管理后台</span>
    </button>

    <!-- 全局 AI 冰箱助手：前台所有页面可用，后台不挂载 -->
    <AgentPanel />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { HomeFilled, Food, Camera, Dish, ShoppingCart, TrendCharts, Setting } from '@element-plus/icons-vue';
import AgentPanel from '../components/AgentPanel.vue';

const route = useRoute();

const navs = [
  { path: '/', label: '首页', icon: HomeFilled },
  { path: '/inventory', label: '我的冰箱', icon: Food },
  { path: '/recipes', label: '菜单编排', icon: Dish },
  { path: '/shopping', label: '采购清单', icon: ShoppingCart },
  { path: '/stats', label: '数据统计', icon: TrendCharts },
];

const mobileNavs = [
  { path: '/', label: '首页', icon: HomeFilled },
  { path: '/inventory', label: '冰箱', icon: Food },
  { path: '/scan', label: '拍照', icon: Camera, center: true },
  { path: '/recipes', label: '菜单', icon: Dish },
  { path: '/shopping', label: '清单', icon: ShoppingCart },
];

const today = new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });

const pageTitles: Record<string, string> = {
  home: '家庭冰箱总览',
  inventory: '我的冰箱',
  scan: '拍照识别入库',
  recipes: '菜单编排',
  'recipe-detail': '菜谱详情',
  shopping: '采购清单',
  stats: '数据统计',
};

const pageTitle = computed(() => pageTitles[route.name as string] || '冰箱管家');

function isActive(path: string) {
  if (path === '/') return route.path === '/';
  return route.path.startsWith(path);
}
</script>

<style scoped>
.shell {
  min-height: 100vh;
}

.sidebar {
  position: fixed;
  inset: 0 auto 0 0;
  width: 232px;
  padding: 26px 18px 20px;
  background:
    radial-gradient(circle at 12% 4%, rgba(255, 255, 255, 0.9) 0%, transparent 42%),
    linear-gradient(180deg, #eef7ff 0%, #dcecfb 52%, #cde2f8 100%);
  color: #1e4c74;
  border-right: 1px solid #d3e5f7;
  box-shadow: 6px 0 28px rgba(37, 99, 168, 0.06);
  display: flex;
  flex-direction: column;
  z-index: 20;
}

.logo {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 8px 26px;
}

.logo-mark,
.mobile-logo {
  width: 42px;
  height: 42px;
  padding: 4px;
  border-radius: 14px;
  background: linear-gradient(150deg, #d9dee9 0%, #ffffff 100%);
  border: 1px solid rgba(74, 124, 78, 0.18);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  box-shadow: 0 6px 18px rgba(74, 124, 78, 0.14);
}

.logo-mark img,
.mobile-logo img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.logo-name {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 1px;
}

.logo-sub {
  font-size: 11px;
  color: #6b8fae;
  margin-top: 2px;
}

.nav {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 12px;
  color: #4d7698;
  font-size: 14px;
  transition: all 0.2s ease;
}

.nav-item :deep(.el-icon) {
  transition: transform 0.2s ease;
}

.nav-item:hover {
  background: rgba(255, 255, 255, 0.62);
  color: var(--brand-dark);
}

.nav-item:hover :deep(.el-icon) {
  transform: translateX(1px);
}

.nav-item.active {
  background: #ffffff;
  color: var(--brand-dark);
  font-weight: 600;
  box-shadow: 0 6px 18px rgba(37, 99, 168, 0.14);
}

.sidebar-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.85);
  color: #3c678c;
}

.family-chip {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.family-name {
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 110px;
}

.family-sub {
  font-size: 11px;
  color: #7b9bb8;
}

.admin-fab {
  position: fixed;
  left: 32px;
  bottom: 26px;
  z-index: 25;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 16px;
  border: 1px solid #d7e7f6;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.92);
  color: #3c678c;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  backdrop-filter: blur(10px);
  box-shadow: 0 10px 26px rgba(37, 99, 168, 0.18);
  transition: all 0.18s ease;
}

.admin-fab .el-icon {
  font-size: 15px;
}

.admin-fab:hover {
  background: #fff;
  color: var(--brand-dark);
  border-color: #bcd8f1;
  transform: translateY(-2px);
  box-shadow: 0 14px 32px rgba(37, 99, 168, 0.24);
}

.more {
  color: rgba(255, 255, 255, 0.7);
  cursor: pointer;
  display: flex;
}

.main {
  margin-left: 232px;
  min-height: 100vh;
}

.topbar {
  height: 78px;
  padding: 0 28px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: rgba(242, 247, 252, 0.88);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid rgba(226, 235, 243, 0.8);
  position: sticky;
  top: 0;
  z-index: 10;
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.mobile-logo {
  display: none;
}

.topbar-title {
  font-size: 18px;
  font-weight: 700;
}

.topbar-sub {
  font-size: 12px;
  color: var(--muted);
  margin-top: 2px;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 14px;
}

.scan-btn {
  box-shadow: 0 8px 20px rgba(58, 134, 200, 0.28);
}

.avatar {
  background: var(--brand-light);
  color: var(--brand-dark);
  font-weight: 700;
}

.tabbar {
  display: none;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
}

.fade-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.fade-leave-to {
  opacity: 0;
}

@media (max-width: 900px) {
  .sidebar {
    display: none;
  }

  .main {
    margin-left: 0;
  }

  .topbar {
    height: 68px;
    padding: 0 16px;
  }

  .admin-fab {
    right: 14px;
    bottom: calc(80px + env(safe-area-inset-bottom));
    padding: 9px 14px;
    font-size: 12px;
  }

  .mobile-logo {
    display: flex;
    width: 36px;
    height: 36px;
    padding: 3px;
    border-radius: 12px;
    background: linear-gradient(150deg, #f5fbf2 0%, #e5f2df 100%);
    border: 1px solid rgba(74, 124, 78, 0.18);
  }

  .topbar-title {
    font-size: 16px;
  }

  .scan-text {
    display: none;
  }

  .tabbar {
    display: flex;
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    height: 66px;
    padding-bottom: env(safe-area-inset-bottom);
    background: rgba(255, 255, 255, 0.96);
    backdrop-filter: blur(12px);
    border-top: 1px solid var(--border);
    z-index: 30;
    align-items: center;
    justify-content: space-around;
  }

  .tab-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    font-size: 11px;
    color: #93a4b5;
    flex: 1;
  }

  .tab-item.active {
    color: var(--brand);
    font-weight: 600;
  }

  .tab-icon {
    display: flex;
    font-size: 20px;
  }

  .tab-icon.raised {
    width: 46px;
    height: 46px;
    border-radius: 16px;
    background: linear-gradient(150deg, #5ea3dc, #2f6fae);
    color: #fff;
    align-items: center;
    justify-content: center;
    margin-top: -24px;
    box-shadow: 0 8px 20px rgba(58, 134, 200, 0.35);
    font-size: 22px;
  }

  .tab-item.center span {
    margin-top: 2px;
  }
}
</style>
