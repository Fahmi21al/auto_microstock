import type { ProviderID } from '@/types/provider';
import type { GenerationLog } from '@/types/common';
import { geminiGenerateMetadata, geminiGeneratePrompt, geminiGenerateSinglePrompt } from './geminiProvider';
import { groqGenerateMetadata, groqGeneratePrompt, groqGenerateSinglePrompt } from './groqProvider';
import { mistralGenerateMetadata, mistralGeneratePrompt, mistralGenerateSinglePrompt } from './mistralProvider';
import { openrouterGenerateMetadata, openrouterGeneratePrompt, openrouterGenerateSinglePrompt } from './openrouterProvider';

export async function generateMetadataWithProvider(
  provider: ProviderID,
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
  switch (provider) {
    case 'gemini':
      return geminiGenerateMetadata(apiKey, file, base64Data, autoCategory, existingTitles, model, onLog, keyIndex, batchIndex);
    case 'groq':
      return groqGenerateMetadata(apiKey, file, base64Data, autoCategory, existingTitles, model, onLog, keyIndex, batchIndex);
    case 'mistral':
      return mistralGenerateMetadata(apiKey, file, base64Data, autoCategory, existingTitles, model, onLog, keyIndex, batchIndex);
    case 'openrouter':
      return openrouterGenerateMetadata(apiKey, file, base64Data, autoCategory, existingTitles, model, onLog, keyIndex, batchIndex);
    default:
      throw new Error(`Unknown provider: ${provider}`);
  }
}

export async function generatePromptWithProvider(
  provider: ProviderID,
  apiKey: string,
  base64Image: string,
  mimeType: string,
  count: number,
  model: string,
): Promise<any> {
  switch (provider) {
    case 'gemini':
      return geminiGeneratePrompt(apiKey, base64Image, mimeType, count, model);
    case 'groq':
      return groqGeneratePrompt(apiKey, base64Image, mimeType, count, model);
    case 'mistral':
      return mistralGeneratePrompt(apiKey, base64Image, mimeType, count, model);
    case 'openrouter':
      return openrouterGeneratePrompt(apiKey, base64Image, mimeType, count, model);
    default:
      throw new Error(`Unknown provider: ${provider}`);
  }
}

/**
 * Generate a SINGLE prompt variation using the specified provider.
 * Used for sequential one-by-one processing with style and zeroText support.
 */
export async function generateSinglePromptWithProvider(
  provider: ProviderID,
  apiKey: string,
  base64Image: string,
  mimeType: string,
  index: number,
  model: string,
  customStyle: string = '',
  zeroText: boolean = true,
): Promise<{ id: string; data: any }> {
  switch (provider) {
    case 'gemini':
      return geminiGenerateSinglePrompt(apiKey, base64Image, mimeType, index, model, customStyle, zeroText);
    case 'groq':
      return groqGenerateSinglePrompt(apiKey, base64Image, mimeType, index, model, customStyle, zeroText);
    case 'mistral':
      return mistralGenerateSinglePrompt(apiKey, base64Image, mimeType, index, model, customStyle, zeroText);
    case 'openrouter':
      return openrouterGenerateSinglePrompt(apiKey, base64Image, mimeType, index, model, customStyle, zeroText);
    default:
      throw new Error(`Unknown provider: ${provider}`);
  }
}
