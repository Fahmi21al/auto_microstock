import type { GenerationLog } from '@/types/common';
import { buildMetadataPrompt, buildPromptArchitectText, buildSinglePromptArchitectText } from './promptTemplates';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

export async function openrouterGenerateMetadata(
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
  const isVector = ['eps', 'svg', 'ai'].includes(file.name.split('.').pop()?.toLowerCase() || '');
  const hasImage = !!base64Data;

  const prompt = buildMetadataPrompt(file.name, isVector, hasImage, autoCategory, existingTitles, batchIndex);

  onLog?.({
    timestamp: new Date().toLocaleTimeString(),
    filename: file.name,
    status: 'retrying',
    message: `Attempting with OpenRouter (${model}) Key #${(keyIndex ?? 0) + 1}...`,
    apiKeyIndex: keyIndex,
    provider: 'openrouter',
  });

  const content: any[] = [{ type: 'text', text: prompt + '\n\nIMPORTANT: Return ONLY raw JSON. No markdown formatting.' }];
  if (hasImage && base64Data) {
    content.push({ type: 'image_url', image_url: { url: base64Data } });
  }

  const response = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
      'HTTP-Referer': window.location.origin,
      'X-Title': 'Microstock Tools',
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content }],
      response_format: { type: 'json_object' },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenRouter API error ${response.status}: ${errorText}`);
  }

  const data = await response.json();
  const result = JSON.parse(data.choices[0].message.content || '{}');
  if (typeof result.keywords === 'string') {
    result.keywords = result.keywords.split(',').map((k: string) => k.trim()).filter((k: string) => k.length > 0);
  }
  return result;
}

export async function openrouterGeneratePrompt(
  apiKey: string,
  base64Image: string,
  _mimeType: string,
  count: number,
  model: string,
): Promise<any> {
  const prompt = buildPromptArchitectText(count) + '\n\nReturn ONLY raw JSON.';

  const content: any[] = [{ type: 'text', text: prompt }];
  content.push({ type: 'image_url', image_url: { url: base64Image } });

  const response = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
      'HTTP-Referer': window.location.origin,
      'X-Title': 'Microstock Tools',
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content }],
      response_format: { type: 'json_object' },
    }),
  });

  if (!response.ok) throw new Error(`OpenRouter API error ${response.status}`);

  const data = await response.json();
  const parsed = JSON.parse(data.choices[0].message.content || '{}');
  const output: Record<string, any> = {};
  if (parsed.architectures && Array.isArray(parsed.architectures)) {
    parsed.architectures.forEach((arch: any) => {
      const { id, ...rest } = arch;
      output[id] = rest;
    });
  }
  return output;
}

/**
 * Generate a SINGLE prompt variation using OpenRouter.
 * Used for sequential one-by-one processing.
 */
export async function openrouterGenerateSinglePrompt(
  apiKey: string,
  base64Image: string,
  _mimeType: string,
  index: number,
  model: string,
  customStyle: string = '',
  zeroText: boolean = true,
): Promise<{ id: string; data: any }> {
  const prompt = buildSinglePromptArchitectText(index, customStyle, zeroText) + '\n\nReturn ONLY a valid JSON object. No markdown formatting.';

  console.log(`[OpenRouterProvider] Single prompt #${index + 1}: model=${model}, style="${customStyle}", zeroText=${zeroText}`);

  const content: any[] = [
    { type: 'text', text: prompt },
    { type: 'image_url', image_url: { url: base64Image } },
  ];

  const response = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
      'HTTP-Referer': window.location.origin,
      'X-Title': 'Microstock Tools',
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content }],
      response_format: { type: 'json_object' },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenRouter API error ${response.status}: ${errorText}`);
  }

  const data = await response.json();
  const rawContent = data.choices[0]?.message?.content || '{}';
  const parsed = JSON.parse(rawContent);
  const { id, ...rest } = parsed;

  if (!id || !rest.prompt) {
    throw new Error('Invalid response structure from OpenRouter');
  }

  return { id, data: rest };
}
