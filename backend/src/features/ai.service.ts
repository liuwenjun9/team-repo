import { Injectable, Logger } from '@nestjs/common';
import { readFileSync } from 'fs';
import { extname } from 'path';

export type RecognizedItem = {
  name: string;
  quantity: number;
  unit: string;
  location: string;
  confidence: number;
  expireDays?: number;
};

const MOCK_ITEMS: RecognizedItem[] = [
  { name: '西红柿', quantity: 3, unit: '个', location: '冷藏', confidence: 0.95, expireDays: 5 },
  { name: '鸡蛋', quantity: 6, unit: '个', location: '冷藏', confidence: 0.93, expireDays: 20 },
  { name: '西兰花', quantity: 1, unit: '颗', location: '冷藏', confidence: 0.9, expireDays: 4 },
  { name: '牛奶', quantity: 1, unit: '盒', location: '冷藏', confidence: 0.62, expireDays: 7 },
  { name: '鸡胸肉', quantity: 2, unit: '块', location: '冷冻', confidence: 0.86, expireDays: 60 },
];

@Injectable()
export class AiService {
  private logger = new Logger('AiService');

  get configured() {
    return !!process.env.AI_API_KEY;
  }

  private mimeOf(filePath: string) {
    const ext = extname(filePath).toLowerCase();
    if (ext === '.png') return 'image/png';
    if (ext === '.webp') return 'image/webp';
    return 'image/jpeg';
  }

  async recognize(filePath: string): Promise<{ items: RecognizedItem[]; provider: string; warning?: string }> {
    const apiKey = process.env.AI_API_KEY;
    if (!apiKey) {
      return { items: MOCK_ITEMS, provider: 'mock', warning: '未配置 AI_API_KEY，当前使用演示识别结果' };
    }

    try {
      const base64 = readFileSync(filePath).toString('base64');
      const mime = this.mimeOf(filePath);
      const baseUrl = (process.env.AI_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1').replace(/\/$/, '');
      const model = process.env.AI_VISION_MODEL || 'DeepSeek V4.1 Flash 1017';
      // 推理型视觉模型（如 deepseek-flash）默认会先输出一大段思考内容，
      // 复杂照片的思考 token 很容易占满 max_tokens，导致正文为空。
      // 识别任务是结构化输出，不需要思考过程，默认关闭（可用 AI_DISABLE_THINKING=false 恢复）。
      const disableThinking = process.env.AI_DISABLE_THINKING !== 'false';

      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(60000),
        body: JSON.stringify({
          model,
          temperature: 0.1,
          max_tokens: 4000,
          ...(disableThinking ? { thinking: { type: 'disabled' } } : {}),
          messages: [
            {
              role: 'system',
              content:
                '你是家庭冰箱食材识别助手。请识别图片中的可食用食材，只返回 JSON，不要解释。' +
                '格式：{"items":[{"name":"食材中文名","quantity":数量数字,"unit":"个/颗/盒/克/袋/瓶","location":"冷藏/冷冻/常温","confidence":0到1的小数,"expireDays":建议保质期天数}]}。' +
                '只能识别真实存在的食材；不确定的不要编造；调料和包装文字不要当作食材。',
            },
            {
              role: 'user',
              content: [
                { type: 'text', text: '请识别这张冰箱或食材照片里的食材，并估计数量和建议保质期。' },
                { type: 'image_url', image_url: { url: `data:${mime};base64,${base64}` } },
              ],
            },
          ],
        }),
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(`AI 接口返回 ${response.status}: ${text.slice(0, 200)}`);
      }
      const json: any = await response.json();
      const choice = json?.choices?.[0];
      const content: string = choice?.message?.content || '';
      if (!content.trim()) {
        throw new Error(
          choice?.finish_reason === 'length'
            ? 'AI 输出被截断（思考内容占满了 max_tokens，未返回正文），请把 AI_VISION_MODEL 换成非推理模型或关闭思考'
            : 'AI 返回内容为空',
        );
      }
      const parsed = this.parseJson(content);
      const items = Array.isArray(parsed) ? parsed : parsed?.items;
      if (!Array.isArray(items)) throw new Error('AI 未返回有效食材列表');

      // 注意：空数组是合法结果（照片里确实没有食材），不能当成失败并回退到演示数据。
      return {
        items: items
          .filter((i) => i && i.name)
          .map((i) => ({
            name: String(i.name).trim(),
            quantity: Number(i.quantity) > 0 ? Number(i.quantity) : 1,
            unit: String(i.unit || '份'),
            location: ['冷藏', '冷冻', '常温'].includes(i.location) ? i.location : '冷藏',
            confidence: Number(i.confidence) || 0.8,
            expireDays: Number(i.expireDays) > 0 ? Number(i.expireDays) : undefined,
          })),
        provider: 'ai',
      };
    } catch (error: any) {
      this.logger.error(`AI 识别失败，使用演示数据：${error.message}`);
      return {
        items: MOCK_ITEMS,
        provider: 'mock-fallback',
        warning: `AI 识别失败，已使用演示数据（${error.message}）`,
      };
    }
  }

  private async request(messages: any[], extra: any = {}) {
    const apiKey = process.env.AI_API_KEY;
    if (!apiKey) return null;
    const baseUrl = (process.env.AI_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1').replace(/\/$/, '');
    const model = process.env.AI_TEXT_MODEL || process.env.AI_VISION_MODEL || 'DeepSeek V4.1 Flash 1017';
    const disableThinking = process.env.AI_DISABLE_THINKING !== 'false';
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(60000),
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 1800,
        ...(disableThinking ? { thinking: { type: 'disabled' } } : {}),
        messages,
        ...extra,
      }),
    });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`AI 接口返回 ${response.status}: ${text.slice(0, 200)}`);
    }
    const json: any = await response.json();
    return json?.choices?.[0]?.message || null;
  }

  async chat(system: string, user: string): Promise<string | null> {
    try {
      const message = await this.request([
        { role: 'system', content: system },
        { role: 'user', content: user },
      ]);
      return message?.content?.trim() || null;
    } catch (error: any) {
      this.logger.error(`AI 文本生成失败：${error.message}`);
      return null;
    }
  }

  async chatWithTools(messages: any[], tools: any[]): Promise<any | null> {
    try {
      return await this.request(messages, { tools, tool_choice: 'auto' });
    } catch (error: any) {
      this.logger.error(`AI 工具调用失败：${error.message}`);
      return null;
    }
  }

  parseJson(content: string) {
    let text = String(content || '').trim();
    text = text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    const start = Math.min(
      ...[text.indexOf('{'), text.indexOf('[')].filter((i) => i >= 0),
    );
    if (Number.isFinite(start) && start > 0) text = text.slice(start);
    const end = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
    if (end >= 0) text = text.slice(0, end + 1);
    return JSON.parse(text);
  }
}
