import { createRouter, createWebHistory } from 'vue-router';
import MainLayout from '../layouts/MainLayout.vue';
import AdminLayout from '../layouts/AdminLayout.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      component: MainLayout,
      children: [
        { path: '', name: 'home', component: () => import('../views/Home.vue') },
        { path: 'inventory', name: 'inventory', component: () => import('../views/Inventory.vue') },
        { path: 'scan', name: 'scan', component: () => import('../views/Scan.vue') },
        { path: 'recipes', name: 'recipes', component: () => import('../views/Recipes.vue') },
        { path: 'recipes/:id', name: 'recipe-detail', component: () => import('../views/RecipeDetail.vue') },
        { path: 'shopping', name: 'shopping', component: () => import('../views/Shopping.vue') },
        { path: 'stats', name: 'stats', component: () => import('../views/Stats.vue') },
      ],
    },
    {
      path: '/admin',
      component: AdminLayout,
      children: [
        { path: '', name: 'admin-dashboard', component: () => import('../views/admin/AdminDashboard.vue') },
        { path: 'ingredients', name: 'admin-ingredients', component: () => import('../views/admin/AdminIngredients.vue') },
        { path: 'recipes', name: 'admin-recipes', component: () => import('../views/admin/AdminRecipes.vue') },
        { path: 'scans', name: 'admin-scans', component: () => import('../views/admin/AdminScans.vue') },
        { path: 'logs', name: 'admin-logs', component: () => import('../views/admin/AdminLogs.vue') },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});

router.afterEach((to) => {
  const titles: Record<string, string> = {
    home: '首页',
    inventory: '我的冰箱',
    scan: '拍照识别',
    recipes: '菜单编排',
    shopping: '采购清单',
    stats: '数据统计',
    'admin-dashboard': '数据总览',
    'admin-ingredients': '食材库管理',
    'admin-recipes': '菜谱库管理',
    'admin-scans': '识别记录',
    'admin-logs': '操作日志',
  };
  const title = titles[to.name as string];
  document.title = title ? `${title} · 冰箱管家` : '冰箱管家 · AI 家庭食材管理';
});

export default router;
