import { useState, useCallback, useRef, type ChangeEvent, useEffect } from 'react';
import {
  Upload, Download, Trash2, CheckCircle2, AlertCircle, Loader2,
  Edit3, X, FileCode, Image as ImageIcon, Terminal, Copy, RefreshCw, FilePlus2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import { type Asset, type Platform, ADOBE_CATEGORIES, SHUTTERSTOCK_CATEGORIES } from '@/types/metadata';
import { useApiKeys } from '@/context/ApiKeyContext';
import { useMetadata } from '@/context/MetadataContext';
import { ApiKeyRotator } from '@/services/apiKeyManager';
import { exportToCSV } from '@/services/exportService';
import { extractEpsPreview } from '@/lib/eps-preview';
import { incrementProcessed, addRecentActivity, saveSession } from '@/services/sessionService';

export default function MetadataGenerator() {
  const { keys, models, activeProvider, cooldown, autoCategory, fallbackOrder } = useApiKeys();
  const { assets, setAssets, logs, setLogs, addLog, isProcessing, setIsProcessing, stopRef, resetAll } = useMetadata();

  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [showLogs, setShowLogs] = useState(true);
  const logEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => { logEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [logs]);
  useEffect(() => {
    const doneAssets = assets.filter(a => a.status === 'done');
    if (doneAssets.length > 0) {
      saveSession({ timestamp: Date.now(), page: 'metadata', assets: doneAssets.map(a => ({ id: a.id, fileName: a.file.name, fileSize: a.file.size, status: a.status as 'done', metadata: a.metadata })) });
    }
  }, [assets]);

  const onFileChange = useCallback(async (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const newFiles = Array.from(e.target.files).slice(0, 100 - assets.length);
      setIsUploading(true);
      setUploadProgress({ current: 0, total: newFiles.length });
      const processed: Asset[] = [];
      for (let i = 0; i < newFiles.length; i++) {
        const file = newFiles[i];
        setUploadProgress(prev => ({ ...prev, current: i + 1 }));
        const id = Math.random().toString(36).substring(7);
        const ext = file.name.split('.').pop()?.toLowerCase();
        const isImage = ['jpg', 'jpeg', 'png', 'webp'].includes(ext || '');
        const isSvg = ext === 'svg';
        const isEps = ext === 'eps' || ext === 'ai';
        let previewUrl = (isImage || isSvg) ? URL.createObjectURL(file) : '';
        if (isEps) { try { const extracted = await extractEpsPreview(file); if (extracted) previewUrl = extracted; } catch {} }
        processed.push({ id, file, previewUrl, status: 'pending' });
      }
      setAssets(prev => [...prev, ...processed]);
      setIsUploading(false);
      setUploadProgress({ current: 0, total: 0 });
      addRecentActivity(`Uploaded ${newFiles.length} files for metadata generation`);
    }
  }, [assets.length, setAssets]);

  const removeAsset = (id: string) => { setAssets(prev => { const a = prev.find(x => x.id === id); if (a?.previewUrl) URL.revokeObjectURL(a.previewUrl); return prev.filter(x => x.id !== id); }); };

  const resizeImage = (src: string): Promise<string> => new Promise((resolve, reject) => {
    const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); const M = 1024; let w = img.width, h = img.height; if (w > h) { if (w > M) { h *= M / w; w = M; } } else { if (h > M) { w *= M / h; h = M; } } c.width = w; c.height = h; const ctx = c.getContext('2d'); if (ctx) { ctx.fillStyle = 'white'; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h); resolve(c.toDataURL('image/jpeg', 0.8)); } else reject(new Error('No ctx')); }; img.onerror = () => reject(new Error('Load fail')); img.src = src;
  });

  const processAssets = async () => {
    const allKeys = { ...keys };
    if (!Object.values(allKeys).some(k => k.length > 0)) { addLog({ timestamp: new Date().toLocaleTimeString(), filename: 'System', status: 'error', message: 'No API keys. Go to Settings.' }); return; }
    stopRef.current = false; setIsProcessing(true);
    const rotator = new ApiKeyRotator({ ...allKeys } as Record<string, string[]>, { ...models } as Record<string, string>);
    const pending = assets.filter(a => a.status === 'pending' || a.status === 'error');
    const existingTitles = assets.filter(a => a.status === 'done').map(a => a.metadata?.title || '');
    const providerOrder = [activeProvider, ...fallbackOrder.filter(p => p !== activeProvider)];
    for (let idx = 0; idx < pending.length; idx++) {
      if (stopRef.current) { addLog({ timestamp: new Date().toLocaleTimeString(), filename: 'System', status: 'error', message: 'Stopped by user.' }); break; }
      const asset = pending[idx];
      if (idx > 0 && cooldown > 0) { addLog({ timestamp: new Date().toLocaleTimeString(), filename: 'System', status: 'retrying', message: `Cooldown: ${cooldown}s...` }); for (let i = 0; i < cooldown * 10; i++) { if (stopRef.current) break; await new Promise(r => setTimeout(r, 100)); } if (stopRef.current) break; }
      setAssets(prev => prev.map(a => a.id === asset.id ? { ...a, status: 'processing', error: undefined } : a));
      try {
        const ext = asset.file.name.split('.').pop()?.toLowerCase(); const isImage = ['jpg', 'jpeg', 'png', 'webp'].includes(ext || ''); const isSvg = ext === 'svg'; const isEps = ext === 'eps' || ext === 'ai';
        let base64Data: string | undefined;
        if (isImage) { const reader = new FileReader(); const rawBase64 = await new Promise<string>((resolve) => { reader.onload = () => resolve(reader.result as string); reader.readAsDataURL(asset.file); }); base64Data = await resizeImage(rawBase64); }
        else if (isEps && asset.previewUrl) { base64Data = asset.previewUrl; }
        else if (isSvg && asset.previewUrl) { try { base64Data = await resizeImage(asset.previewUrl); } catch { base64Data = ''; } }
        const metadata = await rotator.generateMetadataWithRotation(asset.file, base64Data, autoCategory, existingTitles, providerOrder, addLog, idx);
        if (metadata.title) existingTitles.push(metadata.title);
        setAssets(prev => prev.map(a => a.id === asset.id ? { ...a, status: 'done', metadata: { ...metadata, category: metadata.adobeCategoryId, isEditorial: false, isMature: false } } : a));
        incrementProcessed(1);
      } catch (error: any) { setAssets(prev => prev.map(a => a.id === asset.id ? { ...a, status: 'error', error: error?.message || 'Failed' } : a)); }
    }
    setIsProcessing(false);
    if (assets.some(a => a.status === 'done')) { confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } }); addRecentActivity(`Completed metadata generation for ${assets.filter(a => a.status === 'done').length} files`); }
  };

  const handleExport = (platform: Platform) => { const done = assets.filter(a => a.status === 'done'); if (done.length === 0) return; exportToCSV(done, platform); addRecentActivity(`Exported ${done.length} files to ${platform}`); };

  const doneCount = assets.filter(a => a.status === 'done').length;
  const pendingCount = assets.filter(a => a.status === 'pending' || a.status === 'error').length;

  const PLATFORMS: Platform[] = ['Adobe Stock', 'Shutterstock', '123RF', 'Vecteezy', 'Depositphotos', 'Miri Canvas', 'Freepik'];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '1400px', margin: '0 auto' }}>
      {/* Upload Area */}
      <div className="card" style={{ padding: '40px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative', border: '2px dashed var(--color-border)' }}>
        {isUploading ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
            <Loader2 style={{ width: '40px', height: '40px', color: 'var(--color-accent)', animation: 'spin-slow 1s linear infinite' }} />
            <p style={{ fontSize: '14px', fontWeight: 600, color: 'var(--color-text-primary)' }}>Processing {uploadProgress.current} of {uploadProgress.total}...</p>
            <div style={{ width: '200px', height: '6px', borderRadius: '3px', backgroundColor: 'var(--color-border)', overflow: 'hidden' }}>
              <motion.div style={{ height: '100%', borderRadius: '3px', backgroundColor: 'var(--color-accent)' }} animate={{ width: `${(uploadProgress.current / uploadProgress.total) * 100}%` }} />
            </div>
          </div>
        ) : (
          <>
            <input type="file" multiple accept=".jpg,.jpeg,.png,.svg,.eps" onChange={onFileChange} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} />
            <Upload style={{ width: '40px', height: '40px', marginBottom: '12px', color: 'var(--color-text-muted)' }} />
            <p style={{ fontSize: '14px', fontWeight: 600, color: 'var(--color-text-primary)', margin: 0 }}>Drop your assets here or click to browse</p>
            <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginTop: '4px' }}>JPG, PNG, SVG, EPS (Max 100 files)</p>
          </>
        )}
      </div>

      {/* Main Content Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: showLogs ? '1fr 340px' : '1fr', gap: '20px' }}>
        {/* Asset Table Section */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0px' }}>
          {/* Table Controls */}
          <div className="card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottomLeftRadius: 0, borderBottomRightRadius: 0, borderBottom: 'none' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-text-muted)' }}>
              {assets.length} assets ({doneCount} done)
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {/* New Session Button */}
              <button onClick={resetAll} disabled={assets.length === 0 || isProcessing}
                title="New Session — clear all files and start fresh"
                style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 600, color: 'var(--color-accent)', background: 'none', border: '1px solid var(--color-accent)', cursor: 'pointer', opacity: (assets.length === 0 || isProcessing) ? 0.3 : 1 }}>
                <FilePlus2 style={{ width: '12px', height: '12px' }} /> New
              </button>
              {assets.some(a => a.status === 'error') && (
                <button onClick={() => setAssets(prev => prev.map(a => a.status === 'error' ? { ...a, status: 'pending', error: undefined } : a))}
                  style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 600, color: 'var(--color-warning)', background: 'none', border: 'none', cursor: 'pointer' }}>
                  <RefreshCw style={{ width: '12px', height: '12px' }} /> Retry
                </button>
              )}
              <button onClick={() => setShowLogs(!showLogs)} style={{ padding: '6px', borderRadius: '6px', background: showLogs ? 'var(--color-accent-light)' : 'none', border: 'none', cursor: 'pointer', color: showLogs ? 'var(--color-accent)' : 'var(--color-text-muted)', display: 'flex', alignItems: 'center' }}>
                <Terminal style={{ width: '16px', height: '16px' }} />
              </button>
              <button onClick={() => setAssets([])} disabled={assets.length === 0 || isProcessing} style={{ padding: '6px', borderRadius: '6px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)', opacity: (assets.length === 0 || isProcessing) ? 0.3 : 1, display: 'flex', alignItems: 'center' }}>
                <Trash2 style={{ width: '16px', height: '16px' }} />
              </button>
              {isProcessing ? (
                <button onClick={() => { stopRef.current = true; }} style={{ padding: '6px 16px', borderRadius: '8px', fontSize: '12px', fontWeight: 700, color: '#FFFFFF', backgroundColor: 'var(--color-error)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <X style={{ width: '14px', height: '14px' }} /> Stop
                </button>
              ) : (
                <button onClick={processAssets} disabled={pendingCount === 0} style={{ padding: '6px 16px', borderRadius: '8px', fontSize: '12px', fontWeight: 700, color: '#FFFFFF', backgroundColor: 'var(--color-accent)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', opacity: pendingCount === 0 ? 0.3 : 1 }}>
                  <Upload style={{ width: '14px', height: '14px' }} /> Generate All
                </button>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="card" style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0, overflow: 'hidden' }}>
            {/* Header Row */}
            <div style={{ display: 'grid', gridTemplateColumns: '40px 2fr 100px 1fr 120px', padding: '10px 16px', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.1em', backgroundColor: 'var(--color-bg-tertiary)', color: 'var(--color-text-muted)', borderBottom: '1px solid var(--color-border)' }}>
              <span>#</span><span>File</span><span>Status</span><span>Category</span><span style={{ textAlign: 'right' }}>Actions</span>
            </div>
            {/* Rows */}
            <div style={{ maxHeight: '450px', overflowY: 'auto' }}>
              {assets.length === 0 && (
                <div style={{ padding: '40px', textAlign: 'center', fontSize: '13px', fontStyle: 'italic', color: 'var(--color-text-muted)' }}>No assets uploaded yet.</div>
              )}
              {assets.map((asset, i) => (
                <div key={asset.id} style={{ display: 'grid', gridTemplateColumns: '40px 2fr 100px 1fr 120px', padding: '10px 16px', alignItems: 'center', borderBottom: '1px solid var(--color-border)' }}>
                  <span style={{ fontSize: '10px', fontFamily: 'monospace', color: 'var(--color-text-muted)' }}>{i + 1}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', overflow: 'hidden' }}>
                    {asset.previewUrl ? (
                      <img src={asset.previewUrl} style={{ width: '32px', height: '32px', borderRadius: '4px', objectFit: 'cover', border: '1px solid var(--color-border)', flexShrink: 0 }} alt="" />
                    ) : (
                      <div style={{ width: '32px', height: '32px', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--color-bg-input)', flexShrink: 0 }}>
                        {['eps', 'ai', 'svg'].includes(asset.file.name.split('.').pop()?.toLowerCase() || '') ? <FileCode style={{ width: '14px', height: '14px', color: 'var(--color-text-muted)' }} /> : <ImageIcon style={{ width: '14px', height: '14px', color: 'var(--color-text-muted)' }} />}
                      </div>
                    )}
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '12px', fontWeight: 500, color: 'var(--color-text-primary)' }}>{asset.file.name}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase' }}>
                    {asset.status === 'pending' && <><div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--color-text-muted)' }} /><span style={{ color: 'var(--color-text-muted)' }}>Pending</span></>}
                    {asset.status === 'processing' && <><Loader2 style={{ width: '12px', height: '12px', color: 'var(--color-accent)', animation: 'spin-slow 1s linear infinite' }} /><span style={{ color: 'var(--color-accent)' }}>Working</span></>}
                    {asset.status === 'done' && <><CheckCircle2 style={{ width: '12px', height: '12px', color: 'var(--color-success)' }} /><span style={{ color: 'var(--color-success)' }}>Done</span></>}
                    {asset.status === 'error' && <><AlertCircle style={{ width: '12px', height: '12px', color: 'var(--color-error)' }} /><span style={{ color: 'var(--color-error)' }}>Error</span></>}
                  </div>
                  <span style={{ fontSize: '10px', fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--color-text-secondary)' }}>
                    {asset.metadata?.category ? ADOBE_CATEGORIES.find(c => c.id === asset.metadata?.category)?.name : '-'}
                  </span>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '4px' }}>
                    <button onClick={() => { if (!asset.metadata) return; navigator.clipboard.writeText(`Title: ${asset.metadata.title}\nKeywords: ${asset.metadata.keywords.join(', ')}`); }} disabled={asset.status !== 'done'} style={{ padding: '6px', borderRadius: '4px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)', opacity: asset.status !== 'done' ? 0 : 1 }}><Copy style={{ width: '14px', height: '14px' }} /></button>
                    <button onClick={() => setEditingAsset(asset)} disabled={asset.status !== 'done'} style={{ padding: '6px', borderRadius: '4px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)', opacity: asset.status !== 'done' ? 0 : 1 }}><Edit3 style={{ width: '14px', height: '14px' }} /></button>
                    <button onClick={() => removeAsset(asset.id)} style={{ padding: '6px', borderRadius: '4px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)' }}><Trash2 style={{ width: '14px', height: '14px' }} /></button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Export Panel */}
          {doneCount > 0 && (
            <div className="card" style={{ padding: '16px', marginTop: '16px' }}>
              <h4 style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-muted)', marginBottom: '12px' }}>Export CSV</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '8px' }}>
                {PLATFORMS.map(p => (
                  <button key={p} onClick={() => handleExport(p)} style={{ padding: '10px 8px', borderRadius: '8px', fontSize: '11px', fontWeight: 600, border: '1px solid var(--color-border)', color: 'var(--color-text-secondary)', backgroundColor: 'var(--color-bg-input)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                    <Download style={{ width: '12px', height: '12px' }} /> {p}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Logs Panel */}
        {showLogs && (
          <div className="card" style={{ backgroundColor: 'var(--color-bg-sidebar)', overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: '700px' }}>
            <div style={{ padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
              <h4 style={{ fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.1em', color: 'rgba(255,255,255,0.5)', display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
                <Terminal style={{ width: '12px', height: '12px' }} /> Logs
              </h4>
              <button onClick={() => setLogs([])} style={{ fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, color: 'rgba(255,255,255,0.25)', background: 'none', border: 'none', cursor: 'pointer' }}>Clear</button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px', fontFamily: 'monospace', fontSize: '10px' }}>
              {logs.length === 0 && <div style={{ color: 'rgba(255,255,255,0.2)', fontStyle: 'italic' }}>Waiting for generation...</div>}
              {logs.map((log, i) => (
                <div key={i} style={{ borderLeft: `2px solid ${log.status === 'success' ? '#10B981' : log.status === 'error' ? '#EF4444' : '#F59E0B'}`, paddingLeft: '8px', paddingTop: '4px', paddingBottom: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'rgba(255,255,255,0.3)', marginBottom: '2px' }}>
                    <span>{log.timestamp}</span>
                    {log.provider && <span style={{ textTransform: 'uppercase' }}>{log.provider}</span>}
                  </div>
                  <div style={{ color: 'rgba(255,255,255,0.8)', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{log.filename}</div>
                  <div style={{ color: 'rgba(255,255,255,0.5)', wordBreak: 'break-word' }}>{log.message}</div>
                </div>
              ))}
              <div ref={logEndRef} />
            </div>
          </div>
        )}
      </div>

      {/* Edit Modal */}
      <AnimatePresence>
        {editingAsset && (
          <div style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', backgroundColor: 'var(--color-backdrop)' }}>
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              className="card" style={{ width: '100%', maxWidth: '640px', maxHeight: '90vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <div style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-border)' }}>
                <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--color-text-primary)', margin: 0 }}>Edit Metadata</h3>
                <button onClick={() => setEditingAsset(null)} style={{ padding: '6px', borderRadius: '8px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)' }}><X style={{ width: '20px', height: '20px' }} /></button>
              </div>
              <div style={{ padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div style={{ display: 'flex', gap: '20px' }}>
                  {editingAsset.previewUrl ? (
                    <img src={editingAsset.previewUrl} style={{ width: '100px', height: '100px', borderRadius: '8px', objectFit: 'cover', border: '1px solid var(--color-border)', flexShrink: 0 }} alt="" />
                  ) : (
                    <div style={{ width: '100px', height: '100px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--color-bg-input)', flexShrink: 0 }}>
                      <FileCode style={{ width: '32px', height: '32px', color: 'var(--color-text-muted)' }} />
                    </div>
                  )}
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Title</label>
                      <input type="text" value={editingAsset.metadata?.title || ''} onChange={e => setEditingAsset(prev => prev ? ({ ...prev, metadata: { ...prev.metadata!, title: e.target.value } }) : null)}
                        style={{ width: '100%', borderRadius: '8px', padding: '8px 12px', fontSize: '13px', border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-input)', color: 'var(--color-text-primary)', outline: 'none', boxSizing: 'border-box' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Description</label>
                      <textarea value={editingAsset.metadata?.description || ''} onChange={e => setEditingAsset(prev => prev ? ({ ...prev, metadata: { ...prev.metadata!, description: e.target.value } }) : null)}
                        style={{ width: '100%', borderRadius: '8px', padding: '8px 12px', fontSize: '13px', border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-input)', color: 'var(--color-text-primary)', outline: 'none', resize: 'none', height: '64px', boxSizing: 'border-box' }} />
                    </div>
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--color-text-muted)', marginBottom: '8px' }}>Keywords ({editingAsset.metadata?.keywords?.length || 0})</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {editingAsset.metadata?.keywords?.map((kw, i) => (
                      <span key={i} style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '10px', fontFamily: 'monospace', display: 'flex', alignItems: 'center', gap: '4px', backgroundColor: 'var(--color-accent-light)', color: 'var(--color-accent)' }}>
                        {kw}
                        <button onClick={() => { const kws = editingAsset.metadata!.keywords.filter((_, idx) => idx !== i); setEditingAsset({ ...editingAsset, metadata: { ...editingAsset.metadata!, keywords: kws } }); }} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'inherit' }}><X style={{ width: '10px', height: '10px' }} /></button>
                      </span>
                    ))}
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Adobe Category</label>
                    <select value={editingAsset.metadata?.category || ''} onChange={e => setEditingAsset(prev => prev ? ({ ...prev, metadata: { ...prev.metadata!, category: e.target.value } }) : null)}
                      style={{ width: '100%', borderRadius: '8px', padding: '8px 12px', fontSize: '13px', border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-input)', color: 'var(--color-text-primary)', outline: 'none' }}>
                      {ADOBE_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Shutterstock Category</label>
                    <select value={editingAsset.metadata?.shutterstockCategory1 || ''} onChange={e => setEditingAsset(prev => prev ? ({ ...prev, metadata: { ...prev.metadata!, shutterstockCategory1: e.target.value } }) : null)}
                      style={{ width: '100%', borderRadius: '8px', padding: '8px 12px', fontSize: '13px', border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-input)', color: 'var(--color-text-primary)', outline: 'none' }}>
                      {SHUTTERSTOCK_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '20px' }}>
                  {(['isIllustration', 'isEditorial', 'isMature'] as const).map(flag => (
                    <label key={flag} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                      <input type="checkbox" checked={editingAsset.metadata?.[flag] || false} onChange={e => setEditingAsset(prev => prev ? ({ ...prev, metadata: { ...prev.metadata!, [flag]: e.target.checked } }) : null)}
                        style={{ accentColor: 'var(--color-accent)', width: '16px', height: '16px' }} />
                      <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--color-text-primary)' }}>{flag.replace('is', '')}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div style={{ padding: '20px', display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid var(--color-border)' }}>
                <button onClick={() => { setAssets(prev => prev.map(a => a.id === editingAsset.id ? editingAsset : a)); setEditingAsset(null); }}
                  style={{ padding: '10px 24px', borderRadius: '8px', fontSize: '14px', fontWeight: 700, color: '#FFFFFF', backgroundColor: 'var(--color-accent)', border: 'none', cursor: 'pointer' }}>
                  Save Changes
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
