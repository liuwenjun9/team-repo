// 常见单位的粗略换算。无法换算时按原数量处理，由用户在前端确认。
const GROUPS: Record<string, number>[] = [
  { 克: 1, 千克: 1000 },
  { 毫升: 1, 升: 1000 },
  { 头: 10, 瓣: 1 },
  { 块: 10, 片: 1 },
];

export function convertQty(quantity: number, from?: string, to?: string) {
  if (!from || !to || from === to) return quantity;
  for (const group of GROUPS) {
    if (from in group && to in group) {
      return (quantity * group[from]) / group[to];
    }
  }
  return quantity;
}
