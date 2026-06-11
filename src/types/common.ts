export type Theme = 'dark' | 'light';

export interface GenerationLog {
  timestamp: string;
  filename: string;
  status: 'success' | 'error' | 'retrying';
  message: string;
  apiKeyIndex?: number;
  provider?: string;
}

export interface BatchQueueItem {
  id: string;
  filename: string;
  status: 'waiting' | 'processing' | 'done' | 'error';
  progress?: number;
}

export interface PersistedSession {
  timestamp: number;
  page: string;
  assets: Array<{
    id: string;
    fileName: string;
    fileSize: number;
    status: 'done' | 'error';
    metadata?: any;
    error?: string;
  }>;
}

export interface DashboardStats {
  totalProcessed: number;
  totalExported: number;
  successRate: number;
  lastActivity: string;
}
