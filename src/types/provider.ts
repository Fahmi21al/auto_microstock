export type ProviderID = 'gemini' | 'groq' | 'mistral' | 'openrouter';

export interface ModelOption {
  id: string;
  name: string;
  vision: boolean;
}

export interface ProviderConfig {
  id: ProviderID;
  name: string;
  color: string;
  models: ModelOption[];
  apiKeyPrefix?: string;
}

export const PROVIDER_CONFIGS: ProviderConfig[] = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    color: '#4285F4',
    models: [
      { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash (Stable)', vision: true },
      { id: 'gemini-3-flash-preview', name: 'Gemini 3 Flash (Preview)', vision: true },
      { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro', vision: true },
    ],
    apiKeyPrefix: 'AIza',
  },
  {
    id: 'groq',
    name: 'Groq',
    color: '#F55036',
    models: [
      { id: 'llama-3.2-90b-vision-preview', name: 'Llama 3.2 90B Vision', vision: true },
      { id: 'llama-3.2-11b-vision-preview', name: 'Llama 3.2 11B Vision', vision: true },
      { id: 'llama-3.3-70b-versatile', name: 'Llama 3.3 70B Versatile', vision: false },
    ],
    apiKeyPrefix: 'gsk_',
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    color: '#FF7000',
    models: [
      { id: 'pixtral-12b-2409', name: 'Pixtral 12B (Vision)', vision: true },
      { id: 'pixtral-large-latest', name: 'Pixtral Large (Vision)', vision: true },
      { id: 'mistral-small-latest', name: 'Mistral Small 3.2 (Vision)', vision: true },
      { id: 'mistral-medium-latest', name: 'Mistral Medium 3.1 (Vision)', vision: true },
      { id: 'mistral-large-latest', name: 'Mistral Large 3 (Vision)', vision: true },
    ],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    color: '#6366F1',
    models: [
      { id: 'google/gemini-2.0-flash-exp:free', name: 'Gemini 2.0 Flash (Free)', vision: true },
      { id: 'meta-llama/llama-4-scout:free', name: 'Llama 4 Scout (Free)', vision: true },
      { id: 'meta-llama/llama-4-maverick:free', name: 'Llama 4 Maverick (Free)', vision: true },
      { id: 'qwen/qwen2.5-vl-72b-instruct:free', name: 'Qwen 2.5 VL 72B (Free)', vision: true },
      { id: 'deepseek/deepseek-chat-v3-0324:free', name: 'DeepSeek V3 (Free)', vision: false },
      { id: 'google/gemini-2.5-pro-exp-03-25:free', name: 'Gemini 2.5 Pro (Free)', vision: true },
    ],
  },
];

export function getProviderConfig(id: ProviderID): ProviderConfig {
  return PROVIDER_CONFIGS.find(p => p.id === id)!;
}
