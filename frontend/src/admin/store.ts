/**
 * 管理后台本地数据层
 * 操作日志属于后台运营数据，当前单机版没有对应数据表，
 * 因此保存在浏览器 localStorage 中，刷新后仍然保留。
 */
import { reactive } from 'vue';

export interface AdminLog {
  id: number;
  time: string;
  operator: string;
  role: string;
  action: string;
  target: string;
  level: 'info' | 'success' | 'warn';
}

export interface AdminSettings {
  siteName: string;
  announcement: string;
  aiVision: boolean;
  aiRecipe: boolean;
  aiModel: string;
  aiBaseUrl: string;
  allowRegister: boolean;
  maintenance: boolean;
  autoExpiryWarnDays: number;
  lowStockDefault: number;
  wasteAlertRate: number;
  dataRetentionDays: number;
  backupAt: string;
}

const LOGS_KEY = 'fk_admin_logs_v2';
const SETTINGS_KEY = 'fk_admin_settings_v1';

// 清理旧版演示数据：后台账号、登录状态与旧日志不再保留
try {
  localStorage.removeItem('fk_admin_users_v1');
  localStorage.removeItem('fk_admin_users_v2');
  localStorage.removeItem('fk_admin_logs_v1');
  localStorage.removeItem('fk_admin_token');
  localStorage.removeItem('fk_admin_name');
} catch {
  /* 忽略隐私模式下的存储异常 */
}

function daysAgo(days: number, time = '10:24') {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const [hh, mm] = time.split(':').map(Number);
  d.setHours(hh, mm, 0, 0);
  return d.toISOString();
}

const seedLogs: AdminLog[] = [];

const seedSettings: AdminSettings = {
  siteName: '冰箱管家',
  announcement: '欢迎使用冰箱管家管理后台。本周请优先关注临期食材与低库存常备品，及时补充采购清单。',
  aiVision: true,
  aiRecipe: true,
  aiModel: 'DeepSeek V4.1 Flash 1017',
  aiBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  allowRegister: false,
  maintenance: false,
  autoExpiryWarnDays: 3,
  lowStockDefault: 2,
  wasteAlertRate: 5,
  dataRetentionDays: 180,
  backupAt: daysAgo(0, '03:00'),
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 忽略隐私模式下的存储失败 */
  }
}

export function loadLogs(): AdminLog[] {
  return read<AdminLog[]>(LOGS_KEY, seedLogs.map((l) => ({ ...l })));
}

export function saveLogs(logs: AdminLog[]) {
  write(LOGS_KEY, logs);
}

export function appendLog(log: Omit<AdminLog, 'id' | 'time'>) {
  const logs = loadLogs();
  logs.unshift({
    ...log,
    id: Date.now(),
    time: new Date().toISOString(),
  });
  saveLogs(logs.slice(0, 200));
}

export function loadSettings(): AdminSettings {
  const saved = read<Partial<AdminSettings>>(SETTINGS_KEY, {});
  const settings = { ...seedSettings, ...saved };
  // 迁移旧版浏览器缓存里的模型名称，避免仍显示 qwen
  if (!settings.aiModel || /qwen/i.test(settings.aiModel)) settings.aiModel = seedSettings.aiModel;
  return settings;
}

export function saveSettings(settings: AdminSettings) {
  write(SETTINGS_KEY, settings);
}

/** 管理后台展示名称 */
export const adminProfile = reactive({
  name: '管理员',
});

/** 当前管理员名称，用于操作日志记录 */
export function currentAdminName() {
  return adminProfile.name || '管理员';
}

export function relativeTime(value: string) {
  if (!value) return '-';
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return value;
  const diff = Date.now() - time;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} 天前`;
  return new Date(value).toLocaleDateString('zh-CN');
}

export function formatDateTime(value: string) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
