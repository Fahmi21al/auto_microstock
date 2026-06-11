import Groq from 'groq-sdk';
import type { GenerationLog } from '@/types/common';
import { buildMetadataPrompt, buildPromptArchitectText, buildSinglePromptArchitectText } from './promptTemplates';

export async function groqGenerateMetadata(
  apiKey: string,
  file: File,
  base64Data: string | undefined,
  autoCategory: boolean,
  existingTitles: string[],
  model: string,
  onLog?: (log: GenerationLog) => void,
  keyIndex?: number,
  batchIndex?: number,
): Promise<any> {
  const groq = new Groq({ apiKey, dangerouslyAllowBrowser: true });
  const isVector = ['eps', 'svg', 'ai'].includes(file.name.split('.').pop()?.toLowerCase() || '');
  const hasImage = !!base64Data && model.includes('vision');

  const prompt = buildMetadataPrompt(file.name, isVector, hasImage, autoCategory, existingTitles, batchIndex);

  onLog?.({
    timestamp: new Date().toLocaleTimeString(),
    filename: file.name,
    status: 'retrying',
    message: `Attempting with Groq (${model}) Key #${(keyIndex ?? 0) + 1}...`,
    apiKeyIndex: keyIndex,
    provider: 'groq',
  });

  const messages: any[] = [{
    role: 'user',
    content: [
      { type: 'text', text: prompt + '\n\nIMPORTANT: Return ONLY raw JSON. No markdown formatting. The JSON should match: {"title": "...", "description": "...", "keywords": "word1, word2, ...", "adobeCategoryId": "...", "shutterstockCategory1": "...", "shutterstockCategory2": "...", "isIllustration": boolean}' },
    ],
  }];

  if (base64Data && model.includes('vision')) {
    messages[0].content.push({ type: 'image_url', image_url: { url: base64Data } });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  try {
    const completion = await groq.chat.completions.create({
      messages, model,
      response_format: { type: 'json_object' },
    }, { signal: controller.signal });

    clearTimeout(timeoutId);
    const result = JSON.parse(completion.choices[0].message.content || '{}');
    if (typeof result.keywords === 'string') {
      result.keywords = result.keywords.split(',').map((k: string) => k.trim()).filter((k: string) => k.length > 0);
    }
    return result;
  } catch (err: any) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') throw new Error('Groq request timed out after 30 seconds');
    throw err;
  }
}

export async function groqGeneratePrompt(
  apiKey: string,
  base64Image: string,
  _mimeType: string,
  count: number,
  model: string,
): Promise<any> {
  const groq = new Groq({ apiKey, dangerouslyAllowBrowser: true });
  const prompt = buildPromptArchitectText(count) + '\n\nReturn ONLY raw JSON.';

  const messages: any[] = [{
    role: 'user',
    content: [
      { type: 'text', text: prompt },
    ],
  }];

  if (model.includes('vision')) {
    messages[0].content.push({ type: 'image_url', image_url: { url: base64Image } });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 60000);

  try {
    const completion = await groq.chat.completions.create({
      messages, model,
      response_format: { type: 'json_object' },
    }, { signal: controller.signal });

    clearTimeout(timeoutId);
    const parsed = JSON.parse(completion.choices[0].message.content || '{}');
    const output: Record<string, any> = {};
    if (parsed.architectures && Array.isArray(parsed.architectures)) {
      parsed.architectures.forEach((arch: any) => {
        const { id, ...data } = arch;
        output[id] = data;
      });
    }
    return output;
  } catch (err: any) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') throw new Error('Groq request timed out');
    throw err;
  }
}

/**
 * Generate a SINGLE prompt variation using Groq.
 * Used for sequential one-by-one processing.
 */
export async function groqGenerateSinglePrompt(
  apiKey: string,
  base64Image: string,
  _mimeType: string,
  index: number,
  model: string,
  customStyle: string = '',
  zeroText: boolean = true,
): Promise<{ id: string; data: any }> {
  const groq = new Groq({ apiKey, dangerouslyAllowBrowser: true });
  const prompt = buildSinglePromptArchitectText(index, customStyle, zeroText) + '\n\nReturn ONLY a valid JSON object. No markdown formatting.';

  console.log(`[GroqProvider] Single prompt #${index + 1}: model=${model}, style="${customStyle}", zeroText=${zeroText}`);

  const messages: any[] = [{
    role: 'user',
    content: [
      { type: 'text', text: prompt },
    ],
  }];

  if (model.includes('vision')) {
    messages[0].content.push({ type: 'image_url', image_url: { url: base64Image } });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 120000);

  try {
    const completion = await groq.chat.completions.create({
      messages, model,
      response_format: { type: 'json_object' },
    }, { signal: controller.signal });

    clearTimeout(timeoutId);
    const rawContent = completion.choices[0].message.content || '{}';
    const parsed = JSON.parse(rawContent);
    const { id, ...data } = parsed;

    if (!id || !data.prompt) {
      throw new Error('Invalid response structure from Groq');
    }

    return { id, data };
  } catch (err: any) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') throw new Error('Groq request timed out (120s)');
    throw err;
  }
}
