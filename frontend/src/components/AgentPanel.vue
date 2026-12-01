<template>
  <div class="agent-widget">
    <!-- 页面右侧的智能体入口，默认收起 -->
    <button type="button" class="agent-launcher" :class="{ active: open }" title="AI 冰箱助手" aria-label="打开 AI 冰箱助手"
      @click="open = !open">
      <img :src="naiwaIcon" alt="AI 冰箱助手" class="launcher-img" />
      <i class="launcher-dot" />
    </button>

    <!-- 点击入口后从右侧滑出对话面板 -->
    <el-drawer v-model="open" direction="rtl" size="460px" :with-header="false" class="agent-drawer">
      <div class="drawer-shell">
        <AgentChat @plan="handlePlan" @open-plan="handleOpenPlan" @refresh="handleRefresh" @close="open = false" />
      </div>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AgentChat from './AgentChat.vue';
import naiwaIcon from './naiwa2.png';
import { agentBridge } from '../composables/agentBridge';

const route = useRoute();
const router = useRouter();
const open = ref(false);

/** 智能体在任意页面生成菜单时，把结果交给菜单编排页 */
function handlePlan(plan: any) {
  if (!plan?.daysPlan) return;
  agentBridge.pendingPlan.value = plan;
  if (route.name !== 'recipes') router.push('/recipes');
}

/** 点击“查看完整菜单”：收起面板并定位到菜单区域 */
async function handleOpenPlan(plan: any) {
  if (plan?.daysPlan) agentBridge.pendingPlan.value = plan;
  open.value = false;
  if (route.name !== 'recipes') await router.push('/recipes');
  await nextTick();
  window.setTimeout(() => {
    document.querySelector('.menu-summary')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 350);
}

/** 智能体修改库存 / 忌口后，通知当前页面刷新 */
function handleRefresh() {
  agentBridge.refreshTick.value += 1;
}
</script>

<style scoped>
.agent-launcher {
  position: fixed;
  top: 18vh;
  right: 26px;
  z-index: 1200;
  width: 58px;
  height: 58px;
  padding: 5px;
  border: 1px solid #d9e9f8;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.95);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 10px 26px rgba(37, 99, 168, 0.22);
  backdrop-filter: blur(10px);
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}

.agent-launcher:hover {
  transform: translateY(-2px) scale(1.04);
  border-color: #bcd8f1;
  box-shadow: 0 14px 32px rgba(37, 99, 168, 0.28);
}

.agent-launcher.active {
  border-color: #8db9e0;
  box-shadow: 0 0 0 4px rgba(58, 134, 200, 0.12), 0 14px 32px rgba(37, 99, 168, 0.28);
}

.launcher-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  border-radius: 50%;
  pointer-events: none;
}

.launcher-dot {
  position: absolute;
  right: 2px;
  bottom: 6px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #22c55e;
  border: 2px solid #fff;
  box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.14);
}

.drawer-shell {
  height: 100%;
  min-height: 0;
}

/* 抽屉内容不留内边距，完整复用原对话面板格式 */
:global(.agent-drawer .el-drawer__body) {
  padding: 0;
  height: 100%;
  overflow: hidden;
}

:global(.agent-drawer) {
  background: #fff;
}

@media (max-width: 900px) {
  .agent-launcher {
    top: auto;
    right: 14px;
    bottom: calc(82px + env(safe-area-inset-bottom));
    width: 54px;
    height: 54px;
  }

  :global(.agent-drawer) {
    width: 100% !important;
  }
}
</style>
