import { ref } from 'vue';

/**
 * 全局智能体的跨页面通信。
 * 智能体挂载在前台布局中，菜单编排页通过这里接收新菜单和刷新信号。
 */
export const agentBridge = {
  /** 智能体刚生成、等待菜单编排页消费的菜单 */
  pendingPlan: ref<any>(null),
  /** 智能体修改库存 / 忌口后通知页面刷新 */
  refreshTick: ref(0),
};
