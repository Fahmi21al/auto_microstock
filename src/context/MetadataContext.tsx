import { createContext, useContext, useState, useCallback, useRef, type ReactNode } from 'react';
import type { Asset } from '@/types/metadata';
import type { GenerationLog } from '@/types/common';

interface MetadataContextType {
  assets: Asset[];
  setAssets: React.Dispatch<React.SetStateAction<Asset[]>>;
  logs: GenerationLog[];
  setLogs: React.Dispatch<React.SetStateAction<GenerationLog[]>>;
  addLog: (log: GenerationLog) => void;
  isProcessing: boolean;
  setIsProcessing: (v: boolean) => void;
  stopRef: React.MutableRefObject<boolean>;
  resetAll: () => void;
}

const MetadataContext = createContext<MetadataContextType | undefined>(undefined);

export function MetadataProvider({ children }: { children: ReactNode }) {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [logs, setLogs] = useState<GenerationLog[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const stopRef = useRef(false);

  const addLog = useCallback((log: GenerationLog) => {
    setLogs(prev => [...prev, log]);
  }, []);

  const resetAll = useCallback(() => {
    // Revoke all object URLs to prevent memory leaks
    assets.forEach(a => {
      if (a.previewUrl) {
        try { URL.revokeObjectURL(a.previewUrl); } catch {}
      }
    });
    setAssets([]);
    setLogs([]);
    setIsProcessing(false);
    stopRef.current = false;
  }, [assets]);

  return (
    <MetadataContext.Provider value={{
      assets, setAssets,
      logs, setLogs, addLog,
      isProcessing, setIsProcessing,
      stopRef,
      resetAll,
    }}>
      {children}
    </MetadataContext.Provider>
  );
}

export function useMetadata() {
  const ctx = useContext(MetadataContext);
  if (!ctx) throw new Error('useMetadata must be used within MetadataProvider');
  return ctx;
}
