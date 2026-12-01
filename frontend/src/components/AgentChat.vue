<template>
  <div class="agent-card card">
    <header class="agent-head">
      <div class="head-left">
        <div class="agent-avatar">
          <span><img src="./naiwa2.png" alt="" class="naiwa"></span>
          <span class="spark">✦</span>
        </div>
        <div>
          <div class="agent-title">
            AI冰箱助手
          </div>
          <div class="agent-sub"><i class="status-dot" />会排菜单 · 会改库存 · 会读数据</div>
        </div>
      </div>
      <div class="head-right">
        <button class="ghost-btn" type="button" :disabled="loading || !messages.length" @click="reset">
          清空对话
        </button>
        <button class="close-btn" type="button" title="收起对话" aria-label="收起对话" @click="emit('close')">
          ×
        </button>
      </div>
    </header>

    <div ref="scrollRef" class="agent-body" :class="{ welcomeMode: !messages.length }">
      <div v-if="!messages.length" class="welcome">
        <h2>Hi~我是您的AI冰箱助手小蛙</h2>
        <p>我能帮您查看库存,食材入库,编排菜单,生成清单,记住忌口,计算统计。</p>
        <div class="suggestions">
          <button v-for="item in suggestions" :key="item.label" type="button" class="suggestion"
            @click="send(item.text)">
            <span class="s-icon">{{ item.icon }}</span>
            <span class="s-text">{{ item.label }}</span>
            <span class="s-arrow">↗</span>
          </button>
        </div>
      </div>

      <div v-else class="chat-list">
        <div v-for="(msg, index) in messages" :key="index" class="turn" :class="msg.role">
          <div v-if="msg.role === 'assistant'"><img src="./naiwa1.jpg" alt="冰箱助手" class="naiwa">
          </div>
          <div class="turn-main">
            <div v-if="msg.role === 'assistant'" class="sender">小娃</div>
            <div class="bubble" :class="{ typingBubble: msg.loading }">
              <span v-if="msg.loading" class="typing"><i /><i /><i /></span>
              <div v-else class="content" v-html="render(msg.content)" />
            </div>

            <div v-if="msg.tools?.length" class="tool-row">
              <span v-for="(tool, ti) in msg.tools" :key="ti" class="tool-chip" :class="{ failed: tool.ok === false }">
                {{ tool.ok === false ? '⚠️' : '✓' }} {{ tool.label || tool.name }}
              </span>
            </div>

            <div v-if="msg.plan" class="plan-card">
              <div class="plan-head">
                <span>🗓️ 已生成 {{ msg.plan.days }} 天菜单</span>
                <span class="plan-minutes">{{ msg.plan.totalMinutes }} 分钟</span>
              </div>
              <div class="plan-days">
                <div v-for="day in msg.plan.daysPlan" :key="day.day" class="plan-day">
                  <div class="plan-day-label">{{ day.label }}</div>
                  <div class="plan-meals">
                    <span v-for="meal in day.meals.filter((m) => !m.empty)" :key="meal.mealType" class="plan-meal">
                      <small>{{ meal.mealLabel }}</small>{{ meal.recipe.name }}<em>{{ meal.recipe.minutes }}′</em>
                    </span>
                    <span v-if="!day.meals.some((m) => !m.empty)" class="plan-empty">未排</span>
                  </div>
                </div>
              </div>
              <div class="constraints">
                <span v-for="c in msg.plan.constraints" :key="c.key" class="constraint" :class="{ bad: !c.ok }"
                  :title="c.detail">
                  {{ c.ok ? '✓' : '!' }} {{ c.label }}
                </span>
              </div>
              <button class="plan-link" type="button" @click="showPlan(msg.plan)">在下方查看完整菜单 ↓</button>
            </div>

            <div v-if="msg.notice" class="notice">{{ msg.notice }}</div>
          </div>
        </div>
        <div ref="bottomRef" />
      </div>
    </div>

    <div class="composer-wrap">
      <div class="composer" :class="{ focused }">
        <textarea ref="inputRef" v-model="input" rows="1" placeholder="给小蛙发消息，例如：给我排未来三天的菜单" @focus="focused = true"
          @blur="focused = false" @input="autoGrow" @keydown.enter.exact.prevent="send()" @keydown.enter.shift.stop />
        <div class="composer-foot">
          <div class="quick-modes">
            <button type="button" class="mode" @click="fill('menu')">🍽️ 一句话排菜单</button>
            <button type="button" class="mode" @click="fill('expiring')">🧊 查临期</button>
            <button type="button" class="mode" @click="fill('preference')">🧠 记口味</button>
          </div>
          <div class="send-wrap">
            <span v-if="input.trim()" class="char-count">{{ input.trim().length }}</span>
            <button type="button" class="send-btn" :disabled="loading || !input.trim()" @click="send()">
              <span v-if="!loading">↑</span>
              <span v-else class="send-loading">···</span>
            </button>
          </div>
        </div>
      </div>
      <div class="fineprint">Agent 会读取并修改本机冰箱数据，重要操作可在对应页面核对。</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { agentApi } from '../api';

type ToolCall = { name: string; label?: string; ok?: boolean };
type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
  loading?: boolean;
  tools?: ToolCall[];
  plan?: any;
  notice?: string;
};

const emit = defineEmits<{
  (event: 'plan', plan: any): void;
  (event: 'open-plan', plan: any): void;
  (event: 'refresh'): void;
  (event: 'close'): void;
}>();

const suggestions = [
  { icon: '🍽️', label: '排未来三天菜单，且每天做饭不超过 25 分钟', text: '帮我排未来三天菜单，且每天做饭不超过 25 分钟' },
  { icon: '🥗', label: '随便吃点清淡的', text: '随便吃点清淡的' },
  { icon: '🧊', label: '还有什么食材快坏了？', text: '还有什么食材快坏了？' },
  { icon: '🧠', label: '记住：我不吃香菜', text: '记住：我不吃香菜' },
  { icon: '🛒', label: '再买点鸡蛋和牛奶', text: '再买点鸡蛋和牛奶' },
  { icon: '📊', label: '上周浪费了多少东西？', text: '上周浪费了多少东西？' },
];

const messages = ref<ChatMessage[]>([]);
const input = ref('');
const loading = ref(false);
const focused = ref(false);
const scrollRef = ref<HTMLElement | null>(null);
const bottomRef = ref<HTMLElement | null>(null);
const inputRef = ref<HTMLTextAreaElement | null>(null);

const fillMap: Record<string, string> = {
  menu: '给我排未来三天的菜单,且每天做饭不超过 25 分钟',
  expiring: '还有什么食材快坏了？',
  preference: '记住：我不吃香菜',
};

function fill(key: string) {
  input.value = fillMap[key] || '';
  nextTick(() => {
    inputRef.value?.focus();
    autoGrow();
  });
}

function autoGrow() {
  const el = inputRef.value;
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(120, el.scrollHeight)}px`;
}

function reset() {
  if (loading.value) return;
  messages.value = [];
  input.value = '';
  nextTick(() => {
    if (inputRef.value) inputRef.value.style.height = 'auto';
  });
}

function render(content: string) {
  const escaped = String(content || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return escaped
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/^[-•]\s+/gm, '• ')
    .replace(/\n/g, '<br/>');
}

function scrollToBottom() {
  nextTick(() => {
    const el = scrollRef.value;
    if (el) el.scrollTop = el.scrollHeight;
  });
}

function showPlan(plan: any) {
  emit('open-plan', plan);
}

async function send(text?: string) {
  const content = String(text ?? input.value).trim();
  if (!content || loading.value) return;

  const history = messages.value
    .filter((m) => !m.loading && m.content)
    .map((m) => ({ role: m.role, content: m.content }));

  messages.value.push({ role: 'user', content });
  const assistant: ChatMessage = { role: 'assistant', content: '', loading: true };
  messages.value.push(assistant);
  input.value = '';
  loading.value = true;
  focused.value = false;
  nextTick(() => {
    if (inputRef.value) inputRef.value.style.height = 'auto';
  });
  scrollToBottom();

  try {
    const res: any = await agentApi.chat([...history, { role: 'user', content }]);
    assistant.loading = false;
    assistant.content = res?.answer || '操作完成了，不过我没有拿到可展示的结果。';
    assistant.tools = Array.isArray(res?.toolCalls)
      ? res.toolCalls.map((t: any) => ({ name: t.name, label: t.label || t.name, ok: t.ok !== false }))
      : [];

    const results = Array.isArray(res?.results) ? res.results : [];
    const planResult = results.find((r: any) => r?.name === 'plan_menu' && r.ok !== false)?.result;
    if (planResult?.daysPlan) {
      assistant.plan = planResult;
      emit('plan', planResult);
    }

    const changed = results.some(
      (r: any) =>
        r.ok !== false &&
        ['plan_menu', 'add_items', 'generate_shopping_list', 'remember_preference'].includes(r?.name),
    );
    if (changed && !planResult) {
      emit('refresh');
      if (results.some((r: any) => r?.name === 'remember_preference' && r.ok !== false)) {
        ElMessage.success('偏好已更新');
      }
    }
    if (results.some((r: any) => r?.name === 'add_items' && r.ok !== false)) {
      ElMessage.success('食材已入库');
    }
  } catch (error: any) {
    assistant.loading = false;
    assistant.content = '这次没有连接上 Agent，请确认后端已经启动后再试一次。';
    assistant.notice = error?.message || '';
  } finally {
    loading.value = false;
    scrollToBottom();
  }
}
</script>

<style scoped>
:deep(.naiwa) {
  width: 50px;
  height: 50pX;
  background-color: rgba(242, 247, 252, 0.88);

}

.agent-card {
  margin-bottom: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 0;
  border-radius: 0;
  box-shadow: none;
  background:
    radial-gradient(circle at 12% 0%, rgba(121, 180, 240, 0.16) 0%, transparent 42%),
    #fff;
}

.agent-head {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 16px 20px;
  border-bottom: 1px solid rgba(226, 235, 243, 0.9);
}

.head-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.close-btn {
  width: 30px;
  height: 30px;
  border: 1px solid var(--border);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.7);
  color: #6b7f93;
  font-family: inherit;
  font-size: 18px;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.16s ease;
}

.close-btn:hover {
  color: var(--brand-dark);
  border-color: #bcd8f1;
  background: #fff;
}

.head-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.agent-avatar {
  position: relative;
  width: 58px;
  height: 58px;
  border-radius: 14px;
  background: linear-gradient(150deg, #eff8ff, #dcecff);
  border: 1px solid rgba(237, 234, 93, 0.2);
  box-shadow: 0 6px 16px rgba(37, 99, 168, 0.12);
  flex-shrink: 0;
}

.agent-avatar img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.spark {
  position: absolute;
  right: -5px;
  top: -6px;
  font-size: 14px;
  color: #3a86c8;
  text-shadow: 0 1px 4px #fff;
}

.agent-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 800;
  letter-spacing: 0.2px;
}

.agent-badge {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 700;
  color: #2563a8;
  background: #e8f2fc;
  letter-spacing: 0.4px;
}

.agent-sub {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
  font-size: 11.5px;
  color: var(--muted);
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #22c55e;
  box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.14);
}

.ghost-btn {
  padding: 7px 13px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.7);
  color: #6b7f93;
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.16s ease;
}

.ghost-btn:hover:not(:disabled) {
  color: var(--brand-dark);
  border-color: #bcd8f1;
  background: #fff;
}

.ghost-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.agent-body {
  flex: 1;
  min-height: 0;
  height: auto;
  overflow-y: auto;
  padding: 22px 22px 10px;
  background: linear-gradient(180deg, rgba(247, 251, 255, 0.85), rgba(255, 255, 255, 0.55));
  scroll-behavior: smooth;
}

.agent-body.welcomeMode {
  display: flex;
  align-items: center;
  justify-content: center;
  height: auto;
  padding: 20px 22px;
}

.welcome {
  width: 100%;
  max-width: 760px;
  text-align: center;
}

.welcome-orb {
  position: relative;
  width: 58px;
  height: 58px;
  margin: 0 auto 14px;
  border-radius: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 30px;
  background: linear-gradient(150deg, #ffffff, #e3f0ff);
  border: 1px solid #d6e7f9;
  box-shadow: 0 14px 30px rgba(37, 99, 168, 0.14);
}

.welcome-orb i {
  position: absolute;
  right: -7px;
  top: -8px;
  font-style: normal;
  color: var(--brand);
  font-size: 18px;
}

.welcome h2 {
  margin: 0;
  font-size: 23px;
  font-weight: 800;
  letter-spacing: 0.5px;
}

.welcome p {
  margin: 8px auto 18px;
  max-width: 520px;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.7;
}

.suggestions {
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
  justify-content: center;
}

.suggestion {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 9px 14px;
  border: 1px solid #dbe8f5;
  border-radius: 999px;
  background: #fff;
  color: #36536b;
  font-family: inherit;
  font-size: 12.5px;
  cursor: pointer;
  box-shadow: 0 3px 10px rgba(37, 99, 168, 0.05);
  transition: all 0.17s ease;
}

.suggestion:hover {
  border-color: #a9cbe9;
  color: var(--brand-dark);
  transform: translateY(-1px);
  box-shadow: 0 8px 18px rgba(37, 99, 168, 0.12);
}

.s-icon {
  font-size: 14px;
}

.s-arrow {
  color: #a8bfd3;
  font-size: 11px;
}

.capabilities {
  display: flex;
  justify-content: center;
  gap: 16px;
  margin-top: 18px;
  color: #8ba2b6;
  font-size: 11px;
}

.chat-list {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding-bottom: 8px;


}

.turn {
  display: flex;
  gap: 10px;
  min-width: 0;
  align-items: flex-start;
}

.turn.user {
  justify-content: flex-end;
}

.turn-main {
  min-width: 0;
  max-width: min(82%, 760px);
}

.turn.user .turn-main {
  display: flex;
  justify-content: flex-end;
}

/* .mini-avatar {
  width: 30px;
  height: 30px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  background: linear-gradient(150deg, #196db6, #2363b1);
  border: 1px solid #f8dcd8;
  flex-shrink: 0;
  margin-top: 20px;
} */

.sender {
  font-size: 11px;
  font-weight: 700;
  color: #7b93a8;
  margin: 0 0 6px 4px;
}

.bubble {
  padding: 11px 15px;
  border-radius: 4px 16px 16px 16px;
  background: #f4f8fc;
  border: 1px solid #e7eff7;
  color: #253746;
  font-size: 13.5px;
  line-height: 1.75;
  word-break: break-word;
}

.turn.user .bubble {
  border-radius: 16px 4px 16px 16px;
  background: linear-gradient(135deg, #4b95d5, #2f76bb);
  border-color: transparent;
  color: #fff;
  box-shadow: 0 8px 20px rgba(47, 118, 187, 0.2);
}

.bubble :deep(code) {
  padding: 1px 5px;
  border-radius: 5px;
  background: rgba(58, 134, 200, 0.1);
  font-size: 12px;
}

.bubble :deep(strong) {
  color: #1f5d99;
}

.typing {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  padding: 3px 0;
}

.typing i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #7fa8cc;
  animation: blink 1.2s infinite ease-in-out;
}

.typing i:nth-child(2) {
  animation-delay: 0.16s;
}

.typing i:nth-child(3) {
  animation-delay: 0.32s;
}

@keyframes blink {

  0%,
  80%,
  100% {
    opacity: 0.3;
    transform: translateY(0);
  }

  40% {
    opacity: 1;
    transform: translateY(-2px);
  }
}

.tool-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 7px 0 0 4px;
}

.tool-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: 999px;
  background: #eef7f0;
  color: #2f7d4f;
  font-size: 10.5px;
  font-weight: 600;
}

.tool-chip.failed {
  background: #fdf0ee;
  color: #b42318;
}

.plan-card {
  margin-top: 9px;
  padding: 13px 14px;
  border-radius: 14px;
  border: 1px solid #dbe9f7;
  background: #fff;
  box-shadow: 0 8px 22px rgba(37, 99, 168, 0.07);
}

.plan-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12.5px;
  font-weight: 700;
  color: #2b4d68;
}

.plan-minutes {
  font-size: 11px;
  font-weight: 500;
  color: var(--muted);
}

.plan-days {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin: 10px 0 9px;
}

.plan-day {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}

.plan-day-label {
  width: 52px;
  flex-shrink: 0;
  font-size: 11px;
  font-weight: 700;
  color: var(--brand-dark);
  padding-top: 2px;
}

.plan-meals {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.plan-meal {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 7px;
  background: #f5f9fd;
  font-size: 11.5px;
  color: #33485a;
}

.plan-meal small {
  color: #90a6b9;
  font-size: 9.5px;
}

.plan-meal em {
  font-style: normal;
  font-size: 9.5px;
  color: #91a6b8;
}

.plan-empty {
  font-size: 11px;
  color: #b0bfcc;
}

.constraints {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 8px;
  border-top: 1px dashed #e6eef7;
}

.constraint {
  font-size: 10.5px;
  color: #2f7d4f;
  line-height: 1.5;
}

.constraint.bad {
  color: #b45309;
}

.plan-link {
  margin-top: 9px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--brand);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}

.plan-link:hover {
  color: var(--brand-dark);
  text-decoration: underline;
}

.notice {
  margin-top: 6px;
  font-size: 10.5px;
  color: #b42318;
}

.composer-wrap {
  flex-shrink: 0;
  padding: 12px 16px 10px;
  border-top: 1px solid rgba(226, 235, 243, 0.9);
  background: rgba(255, 255, 255, 0.86);
}

.composer {
  border: 1px solid #dbe7f3;
  border-radius: 16px;
  background: #f7fafd;
  padding: 10px 12px 8px;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
}

.composer.focused {
  border-color: #8db9e0;
  background: #fff;
  box-shadow: 0 0 0 4px rgba(58, 134, 200, 0.08);
}

.composer textarea {
  display: block;
  width: 100%;
  min-height: 42px;
  max-height: 120px;
  padding: 5px 4px;
  border: 0;
  outline: 0;
  resize: none;
  background: transparent;
  color: var(--text);
  font-family: inherit;
  font-size: 14px;
  line-height: 1.6;
}

.composer textarea::placeholder {
  color: #9aacbc;
}

.composer-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.quick-modes {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
}

.mode {
  padding: 5px 10px;
  border: 1px solid #e0ebf5;
  border-radius: 999px;
  background: #fff;
  color: #5b7892;
  font-family: inherit;
  font-size: 11px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.mode:hover {
  border-color: #b9d5ec;
  color: var(--brand-dark);
  background: #f8fcff;
}

.send-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.char-count {
  color: #a4b5c4;
  font-size: 11px;
}

.send-btn {
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 50%;
  background: linear-gradient(150deg, #4d96d5, #2f76bb);
  color: #fff;
  font-size: 19px;
  font-weight: 700;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 7px 16px rgba(47, 118, 187, 0.3);
  transition: transform 0.15s ease, opacity 0.15s ease;
}

.send-btn:hover:not(:disabled) {
  transform: translateY(-1px);
}

.send-btn:disabled {
  background: #d5e1ec;
  box-shadow: none;
  cursor: default;
}

.send-loading {
  font-size: 14px;
  letter-spacing: 1px;
}

.fineprint {
  margin-top: 6px;
  text-align: center;
  color: #a7b6c3;
  font-size: 10px;
}

@media (max-width: 900px) {
  .agent-body {
    height: auto;
    padding: 16px 14px 8px;
  }

  .agent-body.welcomeMode {
    height: auto;
  }

  .welcome h2 {
    font-size: 19px;
  }

  .suggestions {
    max-height: 174px;
    overflow-y: auto;
  }

  .capabilities {
    display: none;
  }

  .turn-main {
    max-width: 88%;
  }

  .quick-modes {
    display: none;
  }

  .agent-head {
    padding: 14px 15px;
  }

  .composer-wrap {
    padding: 10px 12px 8px;
  }
}
</style>
