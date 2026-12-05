const BASE = ''

async function req(url, options = {}) {
  const opts = {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  }
  const res = await fetch(BASE + url, opts)
  const text = await res.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : {}
  } catch {
    data = { raw: text }
  }
  if (!res.ok) {
    throw new Error(data?.error || data?.detail || `请求失败 (${res.status})`)
  }
  return data
}

export const api = {
  getConfig: () => req('/config'),
  saveConfig: (body) => req('/config', { method: 'POST', body: JSON.stringify(body) }),
  demoSeed: () => req('/demo/seed', { method: 'POST' }),

  getItems: (params = {}) => {
    const qs = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== null) qs.set(k, String(v))
    })
    const q = qs.toString()
    return req('/items' + (q ? `?${q}` : ''))
  },
  addItemsBatch: (items, recognitionId = null) =>
    req('/items/batch', { method: 'POST', body: JSON.stringify({ items, recognition_id: recognitionId }) }),
  patchItem: (id, body) => req(`/items/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteItem: (id) => req(`/items/${id}`, { method: 'DELETE' }),
  consumeItem: (id, quantity) => req(`/items/${id}/consume`, { method: 'POST', body: JSON.stringify({ quantity }) }),
  discardItem: (id, quantity, reason) =>
    req(`/items/${id}/discard`, { method: 'POST', body: JSON.stringify({ quantity, reason }) }),
  visionRecognize: (body = {}) => req('/vision/recognize', { method: 'POST', body: JSON.stringify(body) }),

  getMenu: () => req('/menu'),
  generateMenu: (body = {}) => req('/menu/generate', { method: 'POST', body: JSON.stringify(body) }),
  cookMenu: (id, body = {}) => req(`/menu/${id}/cook`, { method: 'POST', body: JSON.stringify(body) }),
  undoCookMenu: (id) => req(`/menu/${id}/undo-cook`, { method: 'POST' }),
  replaceMenu: (id, body) => req(`/menu/${id}/replace`, { method: 'POST', body: JSON.stringify(body) }),

  getShopping: () => req('/shopping'),
  addShopping: (body) => req('/shopping', { method: 'POST', body: JSON.stringify(body) }),
  shoppingFromMenu: (planIds = null) =>
    req('/shopping/from-menu', { method: 'POST', body: JSON.stringify({ plan_ids: planIds }) }),
  patchShopping: (id, checked) => req(`/shopping/${id}`, { method: 'PATCH', body: JSON.stringify({ checked }) }),
  deleteShopping: (id) => req(`/shopping/${id}`, { method: 'DELETE' }),
  shoppingToItem: (id, body = {}) => req(`/shopping/${id}/to-item`, { method: 'POST', body: JSON.stringify(body) }),

  getStatsWaste: (range = 'month') => req(`/stats/waste?range=${encodeURIComponent(range)}`),
  getStatsOverview: () => req('/stats/overview'),

  getCategories: () => req('/admin/categories'),
  addCategory: (body) => req('/admin/categories', { method: 'POST', body: JSON.stringify(body) }),
  editCategory: (id, body) => req(`/admin/categories/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteCategory: (id) => req(`/admin/categories/${id}`, { method: 'DELETE' }),

  getRecipes: () => req('/admin/recipes'),
  addRecipe: (body) => req('/admin/recipes', { method: 'POST', body: JSON.stringify(body) }),
  editRecipe: (id, body) => req(`/admin/recipes/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteRecipe: (id) => req(`/admin/recipes/${id}`, { method: 'DELETE' }),

  getRecognitions: (status = '') => req('/admin/recognitions' + (status ? `?status=${encodeURIComponent(status)}` : '')),
  getLogs: (params = {}) => {
    const qs = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, v)
    })
    const q = qs.toString()
    return req('/admin/logs' + (q ? `?${q}` : ''))
  },
  clearLogs: () => req('/admin/logs', { method: 'DELETE' }),
  exportLogs: (params = {}) => {
    const qs = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, v)
    })
    const q = qs.toString()
    return req('/admin/logs/export' + (q ? `?${q}` : ''))
  },

  agentChat: (body) => req('/agent/chat', { method: 'POST', body: JSON.stringify(body) })
}
