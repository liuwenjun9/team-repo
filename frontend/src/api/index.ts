import axios from 'axios';
import { ElMessage } from 'element-plus';

const http = axios.create({ baseURL: '/api', timeout: 60000 });

http.interceptors.response.use(
  (res) => res.data,
  (error) => {
    const message =
      error?.response?.data?.message ||
      error?.message ||
      '网络异常，请稍后再试';
    ElMessage.error(Array.isArray(message) ? message[0] : message);
    return Promise.reject(error);
  },
);

export default http;

export const ingredientApi = {
  list: (keyword = '') => http.get('/ingredients', { params: { keyword } }),
  categories: () => http.get('/ingredients/categories'),
  create: (data: any) => http.post('/ingredients', data),
  update: (id: number, data: any) => http.patch(`/ingredients/${id}`, data),
  remove: (id: number) => http.delete(`/ingredients/${id}`),
};

export const inventoryApi = {
  list: (params: any = {}) => http.get('/inventory', { params }),
  summary: (location?: string) => http.get('/inventory/summary', { params: { location } }),
  expiring: (days = 5) => http.get('/inventory/expiring', { params: { days } }),
  add: (data: any) => http.post('/inventory', data),
  bulk: (items: any[]) => http.post('/inventory/bulk', { items }),
  update: (id: number, data: any) => http.patch(`/inventory/${id}`, data),
  remove: (id: number) => http.delete(`/inventory/${id}`),
  consume: (id: number, data: any) => http.post(`/inventory/${id}/consume`, data),
  waste: (id: number, data: any) => http.post(`/inventory/${id}/waste`, data),
};

export const recipeApi = {
  list: (params: any = {}) => http.get('/recipes', { params }),
  recommend: (mealType?: string) => http.get('/recipes/recommend', { params: { mealType } }),
  detail: (id: number) => http.get(`/recipes/${id}`),
  create: (data: any) => http.post('/recipes', data),
  update: (id: number, data: any) => http.patch(`/recipes/${id}`, data),
  remove: (id: number) => http.delete(`/recipes/${id}`),
  cook: (id: number, data: any) => http.post(`/recipes/${id}/cook`, data),
  undo: (cookingId: number) => http.delete(`/cooking/${cookingId}`),
};

export const shoppingApi = {
  list: () => http.get('/shopping'),
  add: (data: any) => http.post('/shopping', data),
  update: (id: number, data: any) => http.patch(`/shopping/${id}`, data),
  remove: (id: number) => http.delete(`/shopping/${id}`),
  fromRecipe: (data: any) => http.post('/shopping/from-recipe', data),
  fromMenu: () => http.post('/shopping/from-menu'),
  checkout: (ids?: number[]) => http.post('/shopping/checkout', { ids }),
};

export const menuApi = {
  plan: (days = 3, options: { maxMinutes?: number | null; taste?: string | null } = {}) =>
    http.get('/menu/plan', { params: { days, ...options } }),
  shopping: () => http.get('/menu/shopping'),
};

export const agentApi = {
  preferences: () => http.get('/agent/preferences'),
  parsePreferences: (text: string) => http.post('/agent/preferences/parse', { text }),
  updatePreferences: (data: { dislikes?: string[]; tastes?: string[] }) => http.patch('/preferences', data),
  steps: (recipeId: number) => http.post(`/agent/recipes/${recipeId}/steps`),
  tools: () => http.get('/agent/tools'),
  act: (instruction: string) => http.post('/agent/act', { instruction }),
  chat: (messages: { role: 'user' | 'assistant'; content: string }[]) => http.post('/agent/chat', { messages }),
};

export const statsApi = {
  overview: () => http.get('/stats/overview'),
  charts: () => http.get('/stats/charts'),
  wasteMonth: (month?: string) => http.get('/stats/waste/month', { params: { month } }),
};

export const scanApi = {
  scan: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return http.post('/scan', form);
  },
  history: () => http.get('/scan/history'),
  remove: (id: number) => http.delete(`/scan/${id}`),
  clear: () => http.delete('/scan'),
};
