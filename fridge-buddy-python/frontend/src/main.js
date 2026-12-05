import { createApp } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import App from './App.vue'
import './styles/main.css'

import HomeView from './views/HomeView.vue'
import AgentChatView from './views/AgentChatView.vue'
import InventoryView from './views/InventoryView.vue'
import PhotoIntakeView from './views/PhotoIntakeView.vue'
import MenuPlanView from './views/MenuPlanView.vue'
import RecipeDetailView from './views/RecipeDetailView.vue'
import ShoppingListView from './views/ShoppingListView.vue'
import StatsView from './views/StatsView.vue'
import AdminOverviewView from './views/AdminOverviewView.vue'
import AdminCategoriesView from './views/AdminCategoriesView.vue'
import AdminRecipesView from './views/AdminRecipesView.vue'
import AdminRecognitionsView from './views/AdminRecognitionsView.vue'
import AdminLogsView from './views/AdminLogsView.vue'

const routes = [
  { path: '/', name: 'P1', component: HomeView, meta: { title: '首页', group: 'front' } },
  { path: '/agent', name: 'P2', component: AgentChatView, meta: { title: '智能体对话', group: 'front' } },
  { path: '/inventory', name: 'P3', component: InventoryView, meta: { title: '我的冰箱', group: 'front' } },
  { path: '/intake', name: 'P4', component: PhotoIntakeView, meta: { title: '拍照入库', group: 'front' } },
  { path: '/menu', name: 'P5', component: MenuPlanView, meta: { title: '菜单编排', group: 'front' } },
  { path: '/menu/:id', name: 'P6', component: RecipeDetailView, meta: { title: '菜谱详情', group: 'front' } },
  { path: '/shopping', name: 'P7', component: ShoppingListView, meta: { title: '采购清单', group: 'front' } },
  { path: '/stats', name: 'P8', component: StatsView, meta: { title: '数据统计', group: 'front' } },
  { path: '/admin', name: 'P9', component: AdminOverviewView, meta: { title: '数据总览', group: 'admin' } },
  { path: '/admin/categories', name: 'P10', component: AdminCategoriesView, meta: { title: '食材库管理', group: 'admin' } },
  { path: '/admin/recipes', name: 'P11', component: AdminRecipesView, meta: { title: '菜谱库管理', group: 'admin' } },
  { path: '/admin/recognitions', name: 'P12', component: AdminRecognitionsView, meta: { title: '识别记录', group: 'admin' } },
  { path: '/admin/logs', name: 'P13', component: AdminLogsView, meta: { title: '操作日志', group: 'admin' } }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

createApp(App).use(router).mount('#app')
