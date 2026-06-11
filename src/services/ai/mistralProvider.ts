import type { GenerationLog } from '@/types/common';
import { buildMetadataPrompt, buildPromptArchitectText, buildSinglePromptArchitectText } from './promptTemplates';

/**
 * Mistral AI Provider
 * Vision models (per docs.mistral.ai/capabilities/vision):
 *   - pixtral-12b-2409 (Pixtral 12B)
 *   - pixtral-large-latest (Pixtral Large)
 *   - mistral-small-2506 (Mistral Small 3.2)
 *   - mistral-medium-2508 (Mistral Medium 3.1)
 *   - mistral-large-2512 (Mistral Large 3)
 *
 * Image format: { type: 'image_url', image_url: '<data_url_or_public_url>' }
 * Note: Mistral uses flat `image_url: string`, NOT nested `image_url: { url: string }`
 */

export async function mistralGenerateMetadata(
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
  // All current Mistral vision models support images natively
  const hasImage = !!base64Data;

  const prompt = buildMetadataPrompt(file.name, isVector, hasImage, autoCategory, existingTitles, batchIndex);

  onLog?.({
    timestamp: new Date().toLocaleTimeString(),
    filename: file.name,
    status: 'retrying',
    message: `Attempting with Mistral (${model}) Key #${(keyIndex ?? 0) + 1}...`,
    apiKeyIndex: keyIndex,
    provider: 'mistral',
  });

  // Build content array per Mistral docs
  const content: any[] = [{ type: 'text', text: prompt }];
  if (hasImage && base64Data) {
    // Mistral uses flat image_url (string), NOT { url: string }
    const imageUrl = base64Data.startsWith('data:') ? base64Data : `data:image/jpeg;base64,${base64Data}`;
    content.push({ type: 'image_url', image_url: imageUrl });
  }

  console.log(`[MistralProvider] Sending metadata request: model=${model}, hasImage=${hasImage}, contentParts=${content.length}`);

  const response = await fetch('https://api.mistral.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content }],
      response_format: { type: 'json_object' },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error(`[MistralProvider] API error ${response.status}:`, errorText);
    throw new Error(`Mistral API error ${response.status}: ${errorText}`);
  }

  const data = await response.json();
  console.log(`[MistralProvider] Metadata response received`);
  const rawContent = data.choices?.[0]?.message?.content || '{}';
  const result = JSON.parse(rawContent);
  if (typeof result.keywords === 'string') {
    result.keywords = result.keywords.split(',').map((k: string) => k.trim()).filter((k: string) => k.length > 0);
  }
  return result;
}

export async function mistralGeneratePrompt(
  apiKey: string,
  base64Image: string,
  _mimeType: string,
  count: number,
  model: string,
): Promise<any> {
  const prompt = buildPromptArchitectText(count);

  // Build content array per Mistral docs
  const content: any[] = [{ type: 'text', text: prompt }];
  // Mistral uses flat image_url (string), NOT { url: string }
  const imageUrl = base64Image.startsWith('data:') ? base64Image : `data:image/jpeg;base64,${base64Image}`;
  content.push({ type: 'image_url', image_url: imageUrl });

  console.log(`[MistralProvider] Sending prompt request: model=${model}`);

  const response = await fetch('https://api.mistral.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content }],
      response_format: { type: 'json_object' },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error(`[MistralProvider] Prompt API error ${response.status}:`, errorText);
    throw new Error(`Mistral API error ${response.status}: ${errorText}`);
  }

  const data = await response.json();
  const rawContent = data.choices?.[0]?.message?.content || '{}';
  const parsed = JSON.parse(rawContent);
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
 * Generate a SINGLE prompt variation using Mistral.
 * Compatible with Pixtral (pixtral-12b-2409, pixtral-large-latest)
 * and Mistral vision models (mistral-small-latest, etc.)
 */
export async function mistralGenerateSinglePrompt(
  apiKey: string,
  base64Image: string,
  _mimeType: string,
  index: number,
  model: string,
  customStyle: string = '',
  zeroText: boolean = true,
): Promise<{ id: string; data: any }> {
  const prompt = buildSinglePromptArchitectText(index, customStyle, zeroText);

  const imageUrl = base64Image.startsWith('data:') ? base64Image : `data:image/jpeg;base64,${base64Image}`;
  const content: any[] = [
    { type: 'text', text: prompt },
    { type: 'image_url', image_url: imageUrl },
  ];

  console.log(`[MistralProvider] Single prompt #${index + 1}: model=${model}, style="${customStyle}", zeroText=${zeroText}`);

  const response = await fetch('https://api.mistral.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content }],
      response_format: { type: 'json_object' },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error(`[MistralProvider] Single prompt API error ${response.status}:`, errorText);
    throw new Error(`Mistral API error ${response.status}: ${errorText}`);
  }

  const data = await response.json();
  const rawContent = data.choices?.[0]?.message?.content;
  if (typeof rawContent !== 'string') throw new Error('Mistral returned empty response');

  const parsed = JSON.parse(rawContent);
  const { id, ...rest } = parsed;

  if (!id || !rest.prompt) {
    throw new Error('Invalid response structure from Mistral');
  }

  return { id, data: rest };
}
