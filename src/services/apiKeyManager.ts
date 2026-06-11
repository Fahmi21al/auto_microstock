import { PROVIDER_CONFIGS, type ProviderID } from '@/types/provider';
import type { GenerationLog } from '@/types/common';
import { generateMetadataWithProvider, generatePromptWithProvider, generateSinglePromptWithProvider } from './ai/providerFactory';

interface KeyPool {
  [provider: string]: {
    keys: string[];
    rateLimited: Set<number>;
  };
}

/**
 * Centralized API Key Manager with rotation, rate-limit tracking, and cooldown.
 * Used by both MetadataGenerator and PromptArchitect.
 */
export class ApiKeyRotator {
  private keyPool: KeyPool = {};

  constructor(
    private allKeys: Record<string, string[]>,
    private models: Record<string, string>,
  ) {
    for (const [provider, keys] of Object.entries(allKeys)) {
      this.keyPool[provider] = { keys, rateLimited: new Set() };
    }
  }

  getNextKey(provider: string): { key: string; index: number } | null {
    const pool = this.keyPool[provider];
    if (!pool) return null;

    for (let i = 0; i < pool.keys.length; i++) {
      if (!pool.rateLimited.has(i)) {
        return { key: pool.keys[i], index: i };
      }
    }
    return null;
  }

  markRateLimited(provider: string, index: number) {
    this.keyPool[provider]?.rateLimited.add(index);
    // Auto-reset after 60 seconds
    setTimeout(() => {
      this.keyPool[provider]?.rateLimited.delete(index);
    }, 60000);
  }

  async generateMetadataWithRotation(
    file: File,
    base64Data: string | undefined,
    autoCategory: boolean,
    existingTitles: string[],
    providerOrder: ProviderID[],
    onLog?: (log: GenerationLog) => void,
    batchIndex?: number,
  ): Promise<any> {
    for (const provider of providerOrder) {
      const pool = this.keyPool[provider];
      if (!pool || pool.keys.length === 0) continue;

      for (let i = 0; i < pool.keys.length; i++) {
        if (pool.rateLimited.has(i)) continue;

        try {
          const result = await generateMetadataWithProvider(
            provider as ProviderID,
            pool.keys[i],
            file,
            base64Data,
            autoCategory,
            existingTitles,
            this.models[provider] || '',
            onLog,
            i,
            batchIndex,
          );

          // Post-generation duplicate check: if title already exists, make it unique
          if (result.title && existingTitles.length > 0) {
            const normalizeTitle = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, '');
            const normalizedNew = normalizeTitle(result.title);
            const isDuplicate = existingTitles.some(t => normalizeTitle(t) === normalizedNew);
            if (isDuplicate) {
              // Extract unique elements from filename to differentiate
              const fileNum = file.name.match(/\d+/)?.[0] || String(batchIndex ?? Math.floor(Math.random() * 999));
              result.title = `${result.title} Variation ${fileNum}`;
              onLog?.({
                timestamp: new Date().toLocaleTimeString(),
                filename: file.name,
                status: 'retrying',
                message: `Duplicate title detected, appended differentiator`,
                provider,
              });
            }
          }

          onLog?.({
            timestamp: new Date().toLocaleTimeString(),
            filename: file.name,
            status: 'success',
            message: `Generated using ${provider} Key #${i + 1}`,
            apiKeyIndex: i,
            provider,
          });

          return result;
        } catch (error: any) {
          const isRateLimit = error?.message?.includes('429') || error?.message?.toLowerCase().includes('quota') || error?.message?.toLowerCase().includes('rate');
          
          if (isRateLimit) {
            this.markRateLimited(provider, i);
          }

          onLog?.({
            timestamp: new Date().toLocaleTimeString(),
            filename: file.name,
            status: 'error',
            message: `${provider} Key #${i + 1} failed: ${error?.message || 'Unknown error'}`,
            apiKeyIndex: i,
            provider,
          });
        }
      }

      // All keys for this provider exhausted, try next
      onLog?.({
        timestamp: new Date().toLocaleTimeString(),
        filename: file.name,
        status: 'retrying',
        message: `All ${provider} keys exhausted, trying next provider...`,
        provider,
      });
    }

    throw new Error('All available AI providers failed. Please check your API keys and try again.');
  }

  async generatePromptWithRotation(
    base64Image: string,
    mimeType: string,
    count: number,
    providerOrder: ProviderID[],
    onLog?: (log: GenerationLog) => void,
  ): Promise<any> {
    const errors: string[] = [];

    for (const provider of providerOrder) {
      const pool = this.keyPool[provider];
      if (!pool || pool.keys.length === 0) {
        console.log(`[Rotator] Skipping ${provider}: no keys`);
        continue;
      }

      // Check if current model has vision capability
      const model = this.models[provider] || '';
      const providerConfig = PROVIDER_CONFIGS.find(p => p.id === provider);
      const modelConfig = providerConfig?.models.find(m => m.id === model);
      
      if (modelConfig && !modelConfig.vision) {
        console.warn(`[Rotator] Skipping ${provider} (${model}): NOT a vision model — cannot analyze images`);
        errors.push(`${provider}: model '${model}' has no vision capability`);
        continue;
      }

      for (let i = 0; i < pool.keys.length; i++) {
        if (pool.rateLimited.has(i)) continue;

        console.log(`[Rotator] Trying ${provider} Key #${i + 1} with model: ${model}`);

        // Retry loop for transient errors (503, etc.)
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const result = await generatePromptWithProvider(
              provider as ProviderID,
              pool.keys[i],
              base64Image,
              mimeType,
              count,
              model,
            );

            console.log(`[Rotator] SUCCESS with ${provider} Key #${i + 1}`, result);

            onLog?.({
              timestamp: new Date().toLocaleTimeString(),
              filename: 'Prompt Generation',
              status: 'success',
              message: `Generated using ${provider} Key #${i + 1}`,
              apiKeyIndex: i,
              provider,
            });

            return result;
          } catch (error: any) {
            const errMsg = error?.message || 'Unknown error';
            console.error(`[Rotator] FAILED ${provider} Key #${i + 1} (attempt ${attempt + 1}): ${errMsg}`);

            // Retry on 503 / UNAVAILABLE (model overloaded)
            const isTransient = errMsg.includes('503') || errMsg.includes('UNAVAILABLE') || errMsg.includes('overloaded');
            if (isTransient && attempt === 0) {
              console.log(`[Rotator] Model temporarily unavailable, retrying in 3s...`);
              onLog?.({
                timestamp: new Date().toLocaleTimeString(),
                filename: 'Prompt Generation',
                status: 'retrying',
                message: `${provider} model busy, retrying in 3s...`,
                apiKeyIndex: i,
                provider,
              });
              await new Promise(r => setTimeout(r, 3000));
              continue; // retry same key
            }

            errors.push(`${provider}[${i}]: ${errMsg}`);

            const isRateLimit = errMsg.includes('429') || errMsg.toLowerCase().includes('quota') || errMsg.toLowerCase().includes('rate');
            if (isRateLimit) this.markRateLimited(provider, i);

            onLog?.({
              timestamp: new Date().toLocaleTimeString(),
              filename: 'Prompt Generation',
              status: 'error',
              message: `${provider} Key #${i + 1} failed: ${errMsg}`,
              apiKeyIndex: i,
              provider,
            });
            break; // move to next key
          }
        }
      }
    }

    throw new Error(`All AI providers failed. Details: ${errors.join(' | ')}`);
  }

  /**
   * Generate a SINGLE prompt variation with auto-rotate model within the same provider.
   * 
   * Process:
   * 1. Try the active model on the active provider.
   * 2. If it fails (rate limit, error), rotate to the next vision model within the same provider.
   * 3. If all models in the provider are exhausted, fall back to the next provider.
   * 4. Returns { id, data, usedProvider, usedModel } on success.
   */
  async generateSinglePromptWithModelRotation(
    base64Image: string,
    mimeType: string,
    index: number,
    providerOrder: ProviderID[],
    customStyle: string = '',
    zeroText: boolean = true,
    onLog?: (log: GenerationLog) => void,
  ): Promise<{ id: string; data: any; usedProvider: string; usedModel: string }> {
    const errors: string[] = [];

    for (const provider of providerOrder) {
      const pool = this.keyPool[provider];
      if (!pool || pool.keys.length === 0) {
        console.log(`[SingleRotator] Skipping ${provider}: no keys`);
        continue;
      }

      // Get all vision models for this provider
      const providerConfig = PROVIDER_CONFIGS.find(p => p.id === provider);
      if (!providerConfig) continue;

      const visionModels = providerConfig.models.filter(m => m.vision);
      if (visionModels.length === 0) {
        console.log(`[SingleRotator] Skipping ${provider}: no vision models`);
        continue;
      }

      // Put the currently selected model first, then the rest
      const activeModel = this.models[provider] || '';
      const orderedModels = [
        ...visionModels.filter(m => m.id === activeModel),
        ...visionModels.filter(m => m.id !== activeModel),
      ];

      for (const modelConfig of orderedModels) {
        for (let keyIdx = 0; keyIdx < pool.keys.length; keyIdx++) {
          if (pool.rateLimited.has(keyIdx)) continue;

          const key = pool.keys[keyIdx];
          const keyDisplay = `${provider} Key #${keyIdx + 1}`;

          onLog?.({
            timestamp: new Date().toLocaleTimeString(),
            filename: `Variation #${index + 1}`,
            status: 'retrying',
            message: `Trying ${modelConfig.name} via ${keyDisplay}...`,
            apiKeyIndex: keyIdx,
            provider,
          });

          // Retry loop for transient errors
          for (let attempt = 0; attempt < 2; attempt++) {
            try {
              const result = await generateSinglePromptWithProvider(
                provider as ProviderID,
                key,
                base64Image,
                mimeType,
                index,
                modelConfig.id,
                customStyle,
                zeroText,
              );

              onLog?.({
                timestamp: new Date().toLocaleTimeString(),
                filename: `Variation #${index + 1}`,
                status: 'success',
                message: `✓ Generated using ${modelConfig.name} via ${keyDisplay}`,
                apiKeyIndex: keyIdx,
                provider,
              });

              return {
                ...result,
                usedProvider: provider,
                usedModel: modelConfig.id,
              };
            } catch (error: any) {
              const errMsg = error?.message || 'Unknown error';
              console.error(`[SingleRotator] FAILED ${provider}/${modelConfig.id} Key #${keyIdx + 1} (attempt ${attempt + 1}): ${errMsg}`);

              // Retry on transient errors
              const isTransient = errMsg.includes('503') || errMsg.includes('UNAVAILABLE') || errMsg.includes('overloaded');
              if (isTransient && attempt === 0) {
                onLog?.({
                  timestamp: new Date().toLocaleTimeString(),
                  filename: `Variation #${index + 1}`,
                  status: 'retrying',
                  message: `${modelConfig.name} busy, retrying in 3s...`,
                  apiKeyIndex: keyIdx,
                  provider,
                });
                await new Promise(r => setTimeout(r, 3000));
                continue;
              }

              errors.push(`${provider}/${modelConfig.id}[key${keyIdx}]: ${errMsg}`);

              const isRateLimit = errMsg.includes('429') || errMsg.toLowerCase().includes('quota') || errMsg.toLowerCase().includes('rate');
              if (isRateLimit) {
                this.markRateLimited(provider, keyIdx);
              }

              onLog?.({
                timestamp: new Date().toLocaleTimeString(),
                filename: `Variation #${index + 1}`,
                status: 'error',
                message: `${modelConfig.name} failed: ${errMsg}`,
                apiKeyIndex: keyIdx,
                provider,
              });
              break; // move to next key
            }
          }
        }

        // All keys exhausted for this model, rotate to next model
        onLog?.({
          timestamp: new Date().toLocaleTimeString(),
          filename: `Variation #${index + 1}`,
          status: 'retrying',
          message: `Rotating model... ${modelConfig.name} exhausted, trying next model...`,
          provider,
        });
      }

      // All models in this provider exhausted
      onLog?.({
        timestamp: new Date().toLocaleTimeString(),
        filename: `Variation #${index + 1}`,
        status: 'retrying',
        message: `All ${provider} models exhausted, trying next provider...`,
        provider,
      });
    }

    throw new Error(`All AI providers/models failed for Variation #${index + 1}. Details: ${errors.join(' | ')}`);
  }
}

