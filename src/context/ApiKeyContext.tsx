import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { PROVIDER_CONFIGS, type ProviderID } from '@/types/provider';

interface ApiKeyState {
  gemini: string[];
  groq: string[];
  mistral: string[];
  openrouter: string[];
}

interface ModelState {
  gemini: string;
  groq: string;
  mistral: string;
  openrouter: string;
}

interface ApiKeyContextType {
  keys: ApiKeyState;
  models: ModelState;
  activeProvider: ProviderID;
  cooldown: number;
  autoCategory: boolean;
  fallbackOrder: ProviderID[];
  addKey: (provider: ProviderID, key: string) => void;
  removeKey: (provider: ProviderID, index: number) => void;
  importKeys: (provider: ProviderID, keys: string[]) => void;
  setActiveProvider: (provider: ProviderID) => void;
  setModel: (provider: ProviderID, model: string) => void;
  setCooldown: (value: number) => void;
  setAutoCategory: (value: boolean) => void;
  setFallbackOrder: (order: ProviderID[]) => void;
  getActiveKeys: () => string[];
}

const ApiKeyContext = createContext<ApiKeyContextType | undefined>(undefined);

const DEFAULT_MODELS: ModelState = {
  gemini: 'gemini-2.5-flash',
  groq: 'llama-3.2-90b-vision-preview',
  mistral: 'mistral-small-latest',
  openrouter: 'google/gemini-2.5-pro-exp-03-25:free',
};

const DEFAULT_FALLBACK: ProviderID[] = ['gemini', 'groq', 'mistral', 'openrouter'];

export function ApiKeyProvider({ children }: { children: ReactNode }) {
  const [keys, setKeys] = useState<ApiKeyState>(() => {
    try {
      const saved = localStorage.getItem('ms_api_keys');
      if (saved) return JSON.parse(saved);
    } catch {}
    return { gemini: [], groq: [], mistral: [], openrouter: [] };
  });

  // Deprecated/unstable models that should be auto-migrated
  const DEPRECATED_MODELS: Record<string, string> = {
    'gemini-2.0-flash': 'gemini-2.5-flash',
    'gemini-2.0-flash-lite': 'gemini-2.5-flash',
    'gemini-1.5-flash': 'gemini-2.5-flash',
    'gemini-3-flash-preview': 'gemini-2.5-flash',
    'llama-3.3-70b-versatile': 'llama-3.2-90b-vision-preview',
    'llama-3.1-8b-instant': 'llama-3.2-90b-vision-preview',
    'google/gemini-2.0-flash-exp:free': 'google/gemini-2.5-pro-exp-03-25:free',
  };

  const [models, setModels] = useState<ModelState>(() => {
    try {
      const saved = localStorage.getItem('ms_models');
      if (saved) {
        const parsed = JSON.parse(saved);
        let migrated = false;

        for (const [provider, model] of Object.entries(parsed)) {
          const modelStr = model as string;
          
          // Step 1: Check deprecated map
          if (DEPRECATED_MODELS[modelStr]) {
            (parsed as any)[provider] = DEPRECATED_MODELS[modelStr];
            migrated = true;
            console.log(`[Migration] ${provider}: ${modelStr} → ${DEPRECATED_MODELS[modelStr]}`);
            continue;
          }

          // Step 2: Validate model exists in PROVIDER_CONFIGS
          const providerConfig = PROVIDER_CONFIGS.find(p => p.id === provider);
          if (providerConfig) {
            const modelExists = providerConfig.models.some(m => m.id === modelStr);
            if (!modelExists) {
              // Model not found — force to first available model for this provider
              const fallbackModel = providerConfig.models[0]?.id || DEFAULT_MODELS[provider as keyof ModelState];
              (parsed as any)[provider] = fallbackModel;
              migrated = true;
              console.log(`[Migration] ${provider}: unknown model "${modelStr}" → ${fallbackModel}`);
            }
          }
        }

        if (migrated) {
          localStorage.setItem('ms_models', JSON.stringify(parsed));
        }
        return parsed;
      }
    } catch {}
    return DEFAULT_MODELS;
  });

  const [activeProvider, setActiveProviderState] = useState<ProviderID>(() => {
    return (localStorage.getItem('ms_active_provider') as ProviderID) || 'gemini';
  });

  const [cooldown, setCooldownState] = useState<number>(() => {
    const saved = localStorage.getItem('ms_cooldown');
    return saved ? parseInt(saved) : 8;
  });

  const [autoCategory, setAutoCategoryState] = useState<boolean>(() => {
    const saved = localStorage.getItem('ms_auto_category');
    return saved !== null ? saved === 'true' : true;
  });

  const [fallbackOrder, setFallbackOrderState] = useState<ProviderID[]>(() => {
    try {
      const saved = localStorage.getItem('ms_fallback_order');
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_FALLBACK;
  });

  // Persist all settings
  useEffect(() => {
    localStorage.setItem('ms_api_keys', JSON.stringify(keys));
  }, [keys]);

  useEffect(() => {
    localStorage.setItem('ms_models', JSON.stringify(models));
  }, [models]);

  useEffect(() => {
    localStorage.setItem('ms_active_provider', activeProvider);
  }, [activeProvider]);

  useEffect(() => {
    localStorage.setItem('ms_cooldown', cooldown.toString());
  }, [cooldown]);

  useEffect(() => {
    localStorage.setItem('ms_auto_category', autoCategory.toString());
  }, [autoCategory]);

  useEffect(() => {
    localStorage.setItem('ms_fallback_order', JSON.stringify(fallbackOrder));
  }, [fallbackOrder]);

  const addKey = useCallback((provider: ProviderID, key: string) => {
    setKeys(prev => ({
      ...prev,
      [provider]: [...new Set([...prev[provider], key.trim()])],
    }));
  }, []);

  const removeKey = useCallback((provider: ProviderID, index: number) => {
    setKeys(prev => ({
      ...prev,
      [provider]: prev[provider].filter((_, i) => i !== index),
    }));
  }, []);

  const importKeys = useCallback((provider: ProviderID, newKeys: string[]) => {
    setKeys(prev => ({
      ...prev,
      [provider]: [...new Set([...prev[provider], ...newKeys])],
    }));
  }, []);

  const setActiveProvider = useCallback((provider: ProviderID) => {
    setActiveProviderState(provider);
  }, []);

  const setModel = useCallback((provider: ProviderID, model: string) => {
    setModels(prev => ({ ...prev, [provider]: model }));
  }, []);

  const setCooldown = useCallback((value: number) => {
    setCooldownState(value);
  }, []);

  const setAutoCategory = useCallback((value: boolean) => {
    setAutoCategoryState(value);
  }, []);

  const setFallbackOrder = useCallback((order: ProviderID[]) => {
    setFallbackOrderState(order);
  }, []);

  const getActiveKeys = useCallback(() => {
    return keys[activeProvider];
  }, [keys, activeProvider]);

  return (
    <ApiKeyContext.Provider value={{
      keys, models, activeProvider, cooldown, autoCategory, fallbackOrder,
      addKey, removeKey, importKeys, setActiveProvider, setModel,
      setCooldown, setAutoCategory, setFallbackOrder, getActiveKeys,
    }}>
      {children}
    </ApiKeyContext.Provider>
  );
}

export function useApiKeys() {
  const ctx = useContext(ApiKeyContext);
  if (!ctx) throw new Error('useApiKeys must be used within ApiKeyProvider');
  return ctx;
}
