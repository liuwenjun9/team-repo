<template>
  <div class="adm-shell">
    <div v-if="mobileOpen" class="adm-backdrop" @click="mobileOpen = false" />

    <aside class="adm-sidebar" :class="{ open: mobileOpen }">
      <div class="adm-logo">
        <div class="adm-logo-mark"><img src="/logo.png" alt="冰箱管家" /></div>
        <div class="adm-logo-copy">
          <div class="adm-logo-name">冰箱管家</div>
          <div class="adm-logo-sub">智能冰箱后台管理</div>
        </div>
      </div>

      <nav class="adm-nav">
        <div v-for="group in navGroups" :key="group.label" class="adm-nav-group">
          <div class="adm-nav-label">{{ group.label }}</div>
          <router-link v-for="item in group.items" :key="item.path" :to="item.path" class="adm-nav-item"
            :class="{ active: isActive(item.path) }" @click="mobileOpen = false">
            <el-icon>
              <component :is="item.icon" />
            </el-icon>
            <span>{{ item.label }}</span>
            <span v-if="item.badge" class="adm-nav-badge">{{ item.badge }}</span>
          </router-link>
        </div>
      </nav>

      <div class="adm-sidebar-footer">
        <!-- <div class="adm-admin-chip">
          <div class="adm-admin-avatar">{{ adminName.slice(0, 1) }}</div>
          <div class="adm-admin-info">
            <div class="adm-admin-name">{{ adminName }}</div>
            <div class="adm-admin-role">超级管理员</div>
          </div>
          <span class="adm-online" />
        </div> -->
        <div class="adm-side-links">
          <button type="button" class="adm-side-link" @click="goFront">
            <el-icon>
              <HomeFilled />
            </el-icon>
            返回前台
          </button>
        </div>
      </div>
    </aside>

    <main class="adm-main">
      <header class="adm-topbar">
        <div class="adm-topbar-left">
          <button type="button" class="adm-icon-btn mobile-only" @click="mobileOpen = true">
            <el-icon>
              <Expand />
            </el-icon>
          </button>
          <div>
            <div class="adm-topbar-title">{{ pageTitle }}</div>
            <div class="adm-topbar-sub">{{ today }} </div>
          </div>
        </div>

        <div class="adm-topbar-right">
          <el-dropdown trigger="click" @command="onCommand">
            <div class="adm-topbar-user">
              <div class="adm-topbar-avatar">{{ adminName.slice(0, 1) }}</div>
              <div class="adm-topbar-user-info">
                <div class="adm-topbar-user-name">{{ adminName }}</div>
                <div class="adm-topbar-user-role">超级管理员</div>
              </div>
              <el-icon class="adm-caret">
                <ArrowDown />
              </el-icon>
            </div>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="front">
                  <el-icon>
                    <HomeFilled />
                  </el-icon> 返回前台
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </header>

      <router-view v-slot="{ Component }">
        <transition name="adm-fade" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>

      <!-- <footer class="adm-footer">
        <span>冰箱管家 · 家庭食材管理平台</span>
        <span>管理后台 v1.0 · 数据仅保存在本机</span>
      </footer> -->
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  ArrowDown,
  Collection,
  DataLine,
  Document,
  Expand,
  Food,
  HomeFilled,
  PictureRounded,
} from '@element-plus/icons-vue';
import { adminProfile } from '../admin/store';
import '../admin/admin.css';

const route = useRoute();
const router = useRouter();
const mobileOpen = ref(false);

const adminName = computed(() => adminProfile.name || '管理员');

const navGroups: {
  label: string;
  items: { path: string; label: string; icon: any; badge?: string }[];
}[] = [
    {
      label: '工作台',
      items: [{ path: '/admin', label: '数据总览', icon: DataLine }],
    },
    {
      label: '内容管理',
      items: [
        { path: '/admin/ingredients', label: '食材库', icon: Food },
        { path: '/admin/recipes', label: '菜谱库', icon: Collection },
        { path: '/admin/scans', label: '识别记录', icon: PictureRounded },
      ],
    },
    {
      label: '系统',
      items: [{ path: '/admin/logs', label: '操作日志', icon: Document }],
    },
  ];

const titles: Record<string, string> = {
  'admin-dashboard': '数据总览',
  'admin-ingredients': '食材库管理',
  'admin-recipes': '菜谱库管理',
  'admin-scans': '拍照识别记录',
  'admin-logs': '操作日志',
};

const pageTitle = computed(() => titles[route.name as string] || '管理控制台');

const today = new Date().toLocaleDateString('zh-CN', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  weekday: 'long',
});

function isActive(path: string) {
  if (path === '/admin') return route.path === '/admin';
  return route.path.startsWith(path);
}

function goFront() {
  router.push('/');
}

function onCommand(command: string) {
  if (command === 'front') goFront();
}
</script>

<style scoped>
.adm-shell {
  min-height: 100vh;
  background:
    radial-gradient(circle at 92% 0%, rgba(221, 238, 255, 0.75) 0%, transparent 34%),
    var(--bg);
}

.adm-sidebar {
  position: fixed;
  inset: 0 auto 0 0;
  width: 238px;
  padding: 24px 16px 18px;
  display: flex;
  flex-direction: column;
  background:
    radial-gradient(circle at 12% 4%, rgba(255, 255, 255, 0.92) 0%, transparent 42%),
    linear-gradient(180deg, #f0f8ff 0%, #dcecfb 52%, #cde2f8 100%);
  border-right: 1px solid #d3e5f7;
  box-shadow: 6px 0 28px rgba(37, 99, 168, 0.06);
  z-index: 40;
  transition: transform 0.22s ease;
}

.adm-logo {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 0 8px 22px;
}

.adm-logo-mark {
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
  flex-shrink: 0;
}

.adm-logo-mark img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.adm-logo-name {
  font-size: 17px;
  font-weight: 700;
  letter-spacing: 0.8px;
  color: #1e4c74;
}

.adm-logo-sub {
  font-size: 10px;
  color: #6b8fae;
  margin-top: 2px;
  letter-spacing: 0.5px;
}

.adm-nav {
  flex: 1;
  overflow-y: auto;
  padding-right: 2px;
}

.adm-nav::-webkit-scrollbar {
  width: 4px;
}

.adm-nav-group+.adm-nav-group {
  margin-top: 16px;
}

.adm-nav-label {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.2px;
  color: #8aa8c4;
  padding: 0 14px 7px;
}

.adm-nav-item {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 10px 14px;
  border-radius: 11px;
  color: #4d7698;
  font-size: 13.5px;
  transition: all 0.18s ease;
}

.adm-nav-item+.adm-nav-item {
  margin-top: 3px;
}

.adm-nav-item:hover {
  background: rgba(255, 255, 255, 0.62);
  color: var(--brand-dark);
}

.adm-nav-item.active {
  background: #ffffff;
  color: var(--brand-dark);
  font-weight: 600;
  box-shadow: 0 6px 18px rgba(37, 99, 168, 0.14);
}

.adm-nav-badge {
  margin-left: auto;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: #fdecec;
  color: #b42318;
  font-size: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.adm-sidebar-footer {
  padding-top: 14px;
}

.adm-admin-chip {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 10px 11px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.9);
}

.adm-admin-avatar,
.adm-topbar-avatar {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  background: linear-gradient(145deg, #5ea3dc, #2f6fae);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  box-shadow: 0 5px 12px rgba(47, 111, 174, 0.28);
}

.adm-admin-info {
  min-width: 0;
  flex: 1;
}

.adm-admin-name {
  font-size: 12.5px;
  font-weight: 600;
  color: #214e74;
}

.adm-admin-role {
  font-size: 10.5px;
  color: #7b9bb8;
  margin-top: 1px;
}

.adm-online {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #22c55e;
  box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.16);
}

.adm-side-links {
  display: inline-flex;
  width: fit-content;
  gap: 6px;
  margin-top: 8px;
  background-color: rgba(255, 255, 255, 0.92);
  border: 1px solid #d7e7f6;
  border-radius: 999px;
  color: #3c678c;
  box-shadow: 0 10px 26px rgba(37, 99, 168, 0.18);
  transition: all 0.18s ease;

}

.adm-side-link {
  flex: 0 0 auto;
  width: auto;
  white-space: nowrap;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 4px;
  border: none;
  background: transparent;
  color: #5c7f9d;
  font-size: 15px;
  padding: 7px 14px;
  border-radius: 9px;
  cursor: pointer;
  transition: all 0.16s ease;
  font-family: inherit;
}

.adm-side-link .el-icon {
  font-size: 16px;
}

.adm-side-link:hover {
  background: rgba(255, 255, 255, 0.7);
  color: var(--brand-dark);
}

.adm-side-link.danger:hover {
  background: #fff1f1;
  color: #dc2626;
}

.adm-main {
  margin-left: 238px;
  min-height: 100vh;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.adm-topbar {
  height: 76px;
  padding: 0 28px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  background: rgba(242, 247, 252, 0.88);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid rgba(226, 235, 243, 0.85);
  position: sticky;
  top: 0;
  z-index: 30;
}

.adm-topbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.adm-topbar-title {
  font-size: 17px;
  font-weight: 700;
  color: #172b40;
}

.adm-topbar-sub {
  font-size: 11.5px;
  color: var(--muted);
  margin-top: 2px;
}

.adm-topbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.adm-icon-btn {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  border: 1px solid #e2ebf3;
  background: #fff;
  color: #5c7f9d;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.16s ease;
  font-size: 16px;
}

.adm-icon-btn:hover {
  color: var(--brand);
  border-color: #cfe2f5;
  background: #f7fbff;
  transform: translateY(-1px);
}

.adm-topbar-user {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 9px 5px 5px;
  border-radius: 12px;
  cursor: pointer;
  transition: background 0.16s ease;
}

.adm-topbar-user:hover {
  background: rgba(255, 255, 255, 0.85);
}

.adm-topbar-user-info {
  line-height: 1.25;
}

.adm-topbar-user-name {
  font-size: 12.5px;
  font-weight: 600;
  color: #334155;
}

.adm-topbar-user-role {
  font-size: 10.5px;
  color: #94a3b8;
}

.adm-caret {
  font-size: 12px;
  color: #94a3b8;
}

.adm-footer {
  margin-top: auto;
  padding: 18px 28px 22px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  color: #9db2c6;
  font-size: 11px;
}

.adm-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 43, 68, 0.32);
  backdrop-filter: blur(2px);
  z-index: 35;
}

.mobile-only {
  display: none;
}

.adm-fade-enter-active,
.adm-fade-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
}

.adm-fade-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.adm-fade-leave-to {
  opacity: 0;
}

@media (max-width: 1024px) {
  .adm-sidebar {
    transform: translateX(-100%);
    box-shadow: 12px 0 40px rgba(15, 43, 68, 0.18);
  }

  .adm-sidebar.open {
    transform: translateX(0);
  }

  .adm-main {
    margin-left: 0;
  }

  .adm-topbar {
    height: 66px;
    padding: 0 16px;
  }

  .mobile-only {
    display: flex;
  }

  .adm-topbar-user-info,
  .adm-caret {
    display: none;
  }

  .adm-footer {
    padding: 16px;
    justify-content: center;
    text-align: center;
  }
}
</style>
