import { GoogleGenAI, Type } from '@google/genai';
import type { GenerationLog } from '@/types/common';
import { buildMetadataPrompt, buildPromptArchitectText, buildSinglePromptArchitectText } from './promptTemplates';

// Response schema matching the original project exactly
const promptArchitectSchema = {
  type: Type.OBJECT,
  properties: {
    architectures: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: {
            type: Type.STRING,
            description: "A descriptive ID for this prompt, e.g., 'prompt_split_two_column_layout'",
          },
          prompt: {
            type: Type.STRING,
            description: 'A highly detailed, super-structured prompt for image generation. Must describe ONLY visual elements (shapes, colors, objects, layout, lighting, textures). Must END with: "The image contains absolutely no text, no words, no letters, no numbers, no labels, no captions, no paragraphs, no watermarks, no signatures, no typography of any kind." NEVER include instructions to render any text or words in the image.',
          },
          negative_prompt: {
            type: Type.STRING,
            description: 'Comprehensive exclusion list. MUST start with: "text, words, letters, numbers, typography, labels, captions, titles, headings, paragraphs, sentences, lorem ipsum, watermarks, signatures, written content, printed text, handwritten text, metadata overlay, negative prompt text, mood text, style labels, description text, any readable characters". Then add style-specific exclusions.',
          },
          style: {
            type: Type.OBJECT,
            properties: {
              type: { type: Type.STRING },
              aesthetic: { type: Type.STRING },
              mood: { type: Type.STRING },
            },
            required: ['type', 'aesthetic', 'mood'],
          },
          color_description: {
            type: Type.OBJECT,
            additionalProperties: { type: Type.STRING },
            description: 'Detailed mapping of colors to specific elements in the image.',
          },
          composition: {
            type: Type.OBJECT,
            properties: {
              layout: { type: Type.STRING },
              canvas: { type: Type.STRING },
            },
            required: ['layout', 'canvas'],
          },
          critical_rules: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Strict rules to follow during generation. The FIRST rule must ALWAYS be: "ZERO TEXT: The image must contain absolutely no text, letters, words, numbers, labels, captions, paragraphs, lorem ipsum, watermarks, signatures, or any form of typography anywhere in the image. This is the highest priority rule."',
          },
        },
        required: ['id', 'prompt', 'negative_prompt', 'style', 'color_description', 'composition', 'critical_rules'],
      },
    },
  },
  required: ['architectures'],
};

// Single variation response schema
const singlePromptSchema = {
  type: Type.OBJECT,
  properties: {
    id: { type: Type.STRING, description: 'A unique descriptive technical ID for this variation' },
    prompt: { type: Type.STRING, description: 'A highly detailed prompt for image generation.' },
    negative_prompt: { type: Type.STRING, description: 'Comprehensive exclusion list.' },
    style: {
      type: Type.OBJECT,
      properties: {
        type: { type: Type.STRING },
        aesthetic: { type: Type.STRING },
        mood: { type: Type.STRING },
      },
      required: ['type', 'aesthetic', 'mood'],
    },
    color_description: {
      type: Type.OBJECT,
      additionalProperties: { type: Type.STRING },
      description: 'Detailed mapping of colors to specific elements.',
    },
    composition: {
      type: Type.OBJECT,
      properties: {
        layout: { type: Type.STRING },
        canvas: { type: Type.STRING },
      },
      required: ['layout', 'canvas'],
    },
    critical_rules: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Strict rules to follow during generation.',
    },
  },
  required: ['id', 'prompt', 'negative_prompt', 'style', 'color_description', 'composition', 'critical_rules'],
};

export async function geminiGenerateMetadata(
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
  const ai = new GoogleGenAI({ apiKey });
  const isVector = ['eps', 'svg', 'ai'].includes(file.name.split('.').pop()?.toLowerCase() || '');
  const hasImage = !!base64Data;

  const prompt = buildMetadataPrompt(file.name, isVector, hasImage, autoCategory, existingTitles, batchIndex);
  const parts: any[] = [{ text: prompt }];

  if (base64Data) {
    // Detect MIME type from data URL (supports both JPEG and PNG from EPS preview)
    const detectedMimeType = base64Data.startsWith('data:image/png') ? 'image/png' : 'image/jpeg';
    parts.push({
      inlineData: {
        mimeType: detectedMimeType,
        data: base64Data.split(',')[1],
      },
    });
  }

  onLog?.({
    timestamp: new Date().toLocaleTimeString(),
    filename: file.name,
    status: 'retrying',
    message: `Attempting with Gemini (${model}) Key #${(keyIndex ?? 0) + 1}...`,
    apiKeyIndex: keyIndex,
    provider: 'gemini',
  });

  const response = await ai.models.generateContent({
    model,
    contents: [{ parts }],
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'SEO-optimized, alphanumeric only, unique title, no length limit' },
          description: { type: Type.STRING, description: 'Unique, descriptive, complete sentence' },
          keywords: { type: Type.STRING, description: 'Exactly 40-50 comma-separated single words' },
          adobeCategoryId: { type: Type.STRING, description: 'The numeric ID for Adobe Stock category' },
          shutterstockCategory1: { type: Type.STRING, description: 'Primary Shutterstock category' },
          shutterstockCategory2: { type: Type.STRING, description: 'Secondary Shutterstock category' },
          isIllustration: { type: Type.BOOLEAN, description: 'Is this an illustration/vector?' },
        },
        required: ['title', 'description', 'keywords', 'isIllustration'],
      },
    },
  });

  const result = JSON.parse(response.text || '{}');
  if (typeof result.keywords === 'string') {
    result.keywords = result.keywords.split(',').map((k: string) => k.trim()).filter((k: string) => k.length > 0);
  }
  return result;
}

export async function geminiGeneratePrompt(
  apiKey: string,
  base64Image: string,
  mimeType: string,
  count: number,
  model: string,
): Promise<any> {
  console.log(`[GeminiProvider] generatePrompt called: model=${model}, mimeType=${mimeType}, count=${count}, imageLen=${base64Image.length}`);

  const ai = new GoogleGenAI({ apiKey });
  const prompt = buildPromptArchitectText(count);

  try {
    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inlineData: {
                data: base64Image.split(',')[1] || base64Image,
                mimeType,
              },
            },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: promptArchitectSchema,
      },
    });

    const rawText = response.text;
    console.log(`[GeminiProvider] Raw response length: ${rawText?.length || 0}`);
    console.log(`[GeminiProvider] Raw response preview:`, rawText?.substring(0, 200));

    if (!rawText) {
      throw new Error(`Model ${model} returned empty response`);
    }

    const parsed = JSON.parse(rawText);
    const output: Record<string, any> = {};
    if (parsed.architectures && Array.isArray(parsed.architectures)) {
      parsed.architectures.forEach((arch: any) => {
        const { id, ...data } = arch;
        output[id] = data;
      });
    }

    console.log(`[GeminiProvider] Parsed ${Object.keys(output).length} architectures`);
    return output;
  } catch (err: any) {
    console.error(`[GeminiProvider] ERROR:`, err);
    throw err;
  }
}

/**
 * Generate a SINGLE prompt variation using Gemini.
 * Used for sequential one-by-one processing.
 */
export async function geminiGenerateSinglePrompt(
  apiKey: string,
  base64Image: string,
  mimeType: string,
  index: number,
  model: string,
  customStyle: string = '',
  zeroText: boolean = true,
): Promise<{ id: string; data: any }> {
  const ai = new GoogleGenAI({ apiKey });
  const prompt = buildSinglePromptArchitectText(index, customStyle, zeroText);

  console.log(`[GeminiProvider] Single prompt #${index + 1}: model=${model}, style="${customStyle}", zeroText=${zeroText}`);

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        parts: [
          { text: prompt },
          {
            inlineData: {
              data: base64Image.split(',')[1] || base64Image,
              mimeType,
            },
          },
        ],
      },
    ],
    config: {
      responseMimeType: 'application/json',
      responseSchema: singlePromptSchema,
      temperature: 0.7,
    },
  });

  const rawText = response.text;
  if (!rawText) throw new Error(`Model ${model} returned empty response`);

  const cleanJson = rawText.replace(/^```json\n?/, '').replace(/\n?```$/, '').trim();
  const parsed = JSON.parse(cleanJson);
  const { id, ...data } = parsed;

  if (!id || !data.prompt) {
    throw new Error('Invalid response structure from Gemini');
  }

  return { id, data };
}
