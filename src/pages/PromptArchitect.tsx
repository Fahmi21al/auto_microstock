import { useState, useRef, useEffect } from 'react';
import { Upload, Sparkles, Copy, Check, RefreshCw, X, FileJson, Zap, Save, Bookmark, Terminal, Layers } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { PromptOutput, PromptTemplate } from '@/types/prompt';
import type { GenerationLog } from '@/types/common';
import { useApiKeys } from '@/context/ApiKeyContext';
import { ApiKeyRotator } from '@/services/apiKeyManager';
import { addRecentActivity } from '@/services/sessionService';
import { generateId } from '@/lib/utils';
import { PROVIDER_CONFIGS } from '@/types/provider';

const STYLE_PRESETS = [
  'Flat Design',
  '3D Render',
  'Cyberpunk',
  'Minimalist',
  'Oil Painting',
  'Pencil Sketch',
  'Isometric',
  'Vaporwave',
];

export default function PromptArchitect() {
  const { keys, models, activeProvider, cooldown, fallbackOrder } = useApiKeys();

  const [image, setImage] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState('');
  const [variationCount, setVariationCount] = useState(3);
  const [selectedStyle, setSelectedStyle] = useState('');
  const [zeroText, setZeroText] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [result, setResult] = useState<PromptOutput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [logs, setLogs] = useState<GenerationLog[]>([]);
  const [currentModelUsed, setCurrentModelUsed] = useState('');
  const [templates, setTemplates] = useState<PromptTemplate[]>(() => {
    try { const saved = localStorage.getItem('ms_prompt_templates'); return saved ? JSON.parse(saved) : []; } catch { return []; }
  });
  const [showTemplates, setShowTemplates] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const logsEndRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef(false);

  const saveTemplates = (t: PromptTemplate[]) => { setTemplates(t); localStorage.setItem('ms_prompt_templates', JSON.stringify(t)); };

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const addLog = (log: GenerationLog) => {
    setLogs(prev => [...prev, log]);
  };

  const processFile = (file: File) => {
    if (!file.type.startsWith('image/')) { setError('Please upload an image file.'); return; }
    setError(null);
    addLog({
      timestamp: new Date().toLocaleTimeString(),
      filename: file.name,
      status: 'success',
      message: `Reading file: ${file.name} (${Math.round(file.size / 1024)}KB)`,
    });

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX = 1024;
        let w = img.width, h = img.height;
        if (w > h) { if (w > MAX) { h = Math.round(h * (MAX / w)); w = MAX; } }
        else { if (h > MAX) { w = Math.round(w * (MAX / h)); h = MAX; } }
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          setMimeType('image/jpeg');
          setImage(canvas.toDataURL('image/jpeg', 0.85));
          addLog({
            timestamp: new Date().toLocaleTimeString(),
            filename: file.name,
            status: 'success',
            message: `Image compressed to ${w}x${h} (JPEG)`,
          });
        } else {
          setMimeType(file.type);
          setImage(e.target?.result as string);
        }
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleGenerate = async () => {
    if (!image) return;
    setIsGenerating(true);
    setProgress(0);
    setError(null);
    setResult({});
    setLogs([]);
    abortRef.current = false;

    addLog({
      timestamp: new Date().toLocaleTimeString(),
      filename: 'System',
      status: 'success',
      message: '--- New Sequential Generation Started ---',
    });
    addLog({
      timestamp: new Date().toLocaleTimeString(),
      filename: 'System',
      status: 'retrying',
      message: `Target: ${variationCount} variations | Style: ${selectedStyle || 'None'} | Zero Text: ${zeroText}`,
    });

    const rotator = new ApiKeyRotator({ ...keys } as Record<string, string[]>, { ...models } as Record<string, string>);
    const providerOrder = [activeProvider, ...fallbackOrder.filter(p => p !== activeProvider)];

    let successCount = 0;

    try {
      for (let i = 0; i < variationCount; i++) {
        if (abortRef.current) {
          addLog({
            timestamp: new Date().toLocaleTimeString(),
            filename: 'System',
            status: 'error',
            message: 'Generation aborted by user.',
          });
          break;
        }

        // Cooldown between variations (same pattern as MetadataGenerator)
        if (i > 0 && cooldown > 0) {
          addLog({
            timestamp: new Date().toLocaleTimeString(),
            filename: 'System',
            status: 'retrying',
            message: `Cooldown: ${cooldown}s before variation #${i + 1}...`,
          });
          setStatusMessage(`Cooldown ${cooldown}s before Variation ${i + 1}...`);
          for (let c = cooldown; c > 0; c--) {
            if (abortRef.current) break;
            setCooldownRemaining(c);
            // Wait in 100ms chunks for responsive abort
            for (let tick = 0; tick < 10; tick++) {
              if (abortRef.current) break;
              await new Promise(r => setTimeout(r, 100));
            }
          }
          setCooldownRemaining(0);
          if (abortRef.current) break;
        }

        setStatusMessage(`Architecting Variation ${i + 1} of ${variationCount}...`);
        setProgress(Math.round((i / variationCount) * 100));

        try {
          const { id, data, usedModel } = await rotator.generateSinglePromptWithModelRotation(
            image,
            mimeType,
            i,
            providerOrder,
            selectedStyle,
            zeroText,
            addLog,
          );

          setResult(prev => ({
            ...(prev || {}),
            [id]: data,
          }));

          setCurrentModelUsed(usedModel);
          successCount++;
          setProgress(Math.round(((i + 1) / variationCount) * 100));
        } catch (err: any) {
          addLog({
            timestamp: new Date().toLocaleTimeString(),
            filename: `Variation #${i + 1}`,
            status: 'error',
            message: `FAILED: ${err?.message || 'Unknown error'}`,
          });
          // Continue to next variation instead of stopping entirely
        }
      }

      if (successCount === 0) {
        throw new Error('All variations failed. Check your API keys and try again.');
      }

      setProgress(100);
      setStatusMessage('Architecture Complete ✓');
      addLog({
        timestamp: new Date().toLocaleTimeString(),
        filename: 'System',
        status: 'success',
        message: `Batch complete: ${successCount}/${variationCount} successful`,
      });
      addRecentActivity(`Generated ${successCount} prompt variations`);
      setTimeout(() => setIsGenerating(false), 500);
    } catch (err: any) {
      console.error('[PromptArchitect] ERROR:', err);
      setError(err?.message || 'Failed to generate prompts.');
      setIsGenerating(false);
    }
  };

  const handleStop = () => {
    abortRef.current = true;
    setIsGenerating(false);
    setCooldownRemaining(0);
    setStatusMessage('Stopped');
  };

  const handleCopyAll = () => { if (result) { navigator.clipboard.writeText(JSON.stringify(result, null, 2)); setCopiedAll(true); setTimeout(() => setCopiedAll(false), 2000); } };
  const handleCopySingle = (id: string, data: any) => { navigator.clipboard.writeText(JSON.stringify({ [id]: data }, null, 2)); setCopiedId(id); setTimeout(() => setCopiedId(null), 2000); };
  const handleSaveTemplate = () => { if (!result) return; const name = prompt('Template name:'); if (!name) return; saveTemplates([...templates, { id: generateId(), name, description: `${Object.keys(result).length} variations`, output: result, createdAt: Date.now() }]); };
  const reset = () => { setImage(null); setResult(null); setError(null); setLogs([]); };

  const providerConfig = PROVIDER_CONFIGS.find(p => p.id === activeProvider);
  const visionModels = providerConfig?.models.filter(m => m.vision) || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '1200px', margin: '0 auto' }}>
      {/* Provider Info */}
      <div className="card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '32px', height: '32px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: providerConfig?.color, color: '#FFFFFF', fontWeight: 700, fontSize: '14px' }}>
            {providerConfig?.name?.charAt(0)}
          </div>
          <div>
            <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--color-text-primary)' }}>Using {providerConfig?.name}</span>
            <span style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginLeft: '8px' }}>({models[activeProvider]})</span>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button onClick={() => setShowTemplates(!showTemplates)} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 500, border: '1px solid var(--color-border)', color: 'var(--color-text-secondary)', backgroundColor: 'transparent', cursor: 'pointer' }}>
            <Bookmark style={{ width: '14px', height: '14px' }} /> Templates ({templates.length})
          </button>
          {result && Object.keys(result).length > 0 && (
            <button onClick={handleSaveTemplate} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 500, color: '#FFFFFF', backgroundColor: 'var(--color-accent)', border: 'none', cursor: 'pointer' }}>
              <Save style={{ width: '14px', height: '14px' }} /> Save Template
            </button>
          )}
        </div>
      </div>

      {/* Templates Panel */}
      <AnimatePresence>
        {showTemplates && templates.length > 0 && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
            <div className="card" style={{ padding: '16px 20px' }}>
              <h4 style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-muted)', marginBottom: '12px' }}>Saved Templates</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                {templates.map(t => (
                  <div key={t.id} onClick={() => { setResult(t.output); setShowTemplates(false); }}
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px', borderRadius: '8px', border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-input)', cursor: 'pointer' }}>
                    <div>
                      <p style={{ fontSize: '13px', fontWeight: 500, color: 'var(--color-text-primary)', margin: 0 }}>{t.name}</p>
                      <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', margin: 0 }}>{t.description}</p>
                    </div>
                    <button onClick={(e) => { e.stopPropagation(); saveTemplates(templates.filter(x => x.id !== t.id)); }}
                      style={{ padding: '4px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-error)' }}>
                      <X style={{ width: '14px', height: '14px' }} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Grid: Input | Output */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
        {/* Left: Input */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Image Upload */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <h3 style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-muted)', margin: 0 }}>01. Source Image</h3>
              {image && <button onClick={reset} style={{ fontSize: '12px', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--color-text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}><X style={{ width: '12px', height: '12px' }} /> Clear</button>}
            </div>
            {!image ? (
              <div onClick={() => fileInputRef.current?.click()} onDragOver={e => e.preventDefault()}
                onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) processFile(f); }}
                className="card" style={{ aspectRatio: '1', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px', cursor: 'pointer', border: '2px dashed var(--color-border)' }}>
                <div style={{ width: '56px', height: '56px', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--color-bg-input)' }}>
                  <Upload style={{ width: '24px', height: '24px', color: 'var(--color-text-muted)' }} />
                </div>
                <p style={{ fontSize: '14px', fontWeight: 500, color: 'var(--color-text-primary)', margin: 0 }}>Drop image or click to browse</p>
                <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', margin: 0 }}>PNG, JPG, WEBP</p>
                <input type="file" ref={fileInputRef} onChange={e => { const f = e.target.files?.[0]; if (f) processFile(f); }} style={{ display: 'none' }} accept="image/*" />
              </div>
            ) : (
              <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="card" style={{ aspectRatio: '1', overflow: 'hidden' }}>
                <img src={image} alt="Source" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
              </motion.div>
            )}
          </div>

          {/* Configuration */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <h3 style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-muted)', margin: 0 }}>02. Configuration</h3>
              <span style={{ fontSize: '12px', fontWeight: 700, padding: '4px 10px', borderRadius: '6px', backgroundColor: 'var(--color-accent-light)', color: 'var(--color-accent)' }}>{variationCount} Variations</span>
            </div>
            <div className="card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {/* Variation Count */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 500, color: 'var(--color-text-muted)', marginBottom: '8px' }}>
                  <span>1</span><span>25</span>
                </div>
                <input type="range" min="1" max="25" value={variationCount} onChange={e => setVariationCount(parseInt(e.target.value))} style={{ width: '100%' }} />
                <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '8px', margin: '8px 0 0 0' }}>
                  Each variation is processed sequentially — one API call per variation.
                </p>
              </div>

              {/* Visual Style */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <h4 style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-primary)', margin: 0 }}>
                    <Sparkles style={{ width: '12px', height: '12px', display: 'inline', verticalAlign: '-2px', marginRight: '6px' }} />
                    Visual Style
                  </h4>
                  {selectedStyle && (
                    <button onClick={() => setSelectedStyle('')} style={{ fontSize: '10px', color: 'var(--color-text-muted)', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>Reset</button>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '6px', marginBottom: '10px' }}>
                  {STYLE_PRESETS.map(style => (
                    <button
                      key={style}
                      onClick={() => setSelectedStyle(style)}
                      style={{
                        padding: '8px 12px',
                        borderRadius: '8px',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                        border: `1px solid ${selectedStyle === style ? 'var(--color-accent)' : 'var(--color-border)'}`,
                        backgroundColor: selectedStyle === style ? 'var(--color-accent)' : 'var(--color-bg-input)',
                        color: selectedStyle === style ? '#FFFFFF' : 'var(--color-text-secondary)',
                      }}
                    >
                      {style}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  placeholder="Or type custom style (e.g. Anime, Bauhaus, Watercolor...)"
                  value={selectedStyle}
                  onChange={e => setSelectedStyle(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    fontSize: '12px',
                    border: '1px solid var(--color-border)',
                    backgroundColor: 'var(--color-bg-input)',
                    color: 'var(--color-text-primary)',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* Zero Text Mode */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderRadius: '10px', border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-input)' }}>
                <div>
                  <h4 style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-primary)', margin: 0 }}>Zero Text Mode</h4>
                  <p style={{ fontSize: '10px', color: 'var(--color-text-muted)', margin: '4px 0 0 0' }}>
                    Exclude all text, letters, and characters from prompts.
                  </p>
                </div>
                <button
                  onClick={() => setZeroText(!zeroText)}
                  style={{
                    width: '44px', height: '24px', borderRadius: '12px',
                    position: 'relative', cursor: 'pointer', border: 'none',
                    backgroundColor: zeroText ? 'var(--color-accent)' : 'var(--color-border)',
                    transition: 'background-color 0.2s',
                    flexShrink: 0,
                  }}
                >
                  <div style={{
                    width: '18px', height: '18px', borderRadius: '9px', backgroundColor: '#FFFFFF',
                    position: 'absolute', top: '3px', transition: 'left 0.2s',
                    left: zeroText ? '22px' : '4px',
                  }} />
                </button>
              </div>

              {/* Model Rotation Pool */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                  <Layers style={{ width: '12px', height: '12px', color: 'var(--color-text-muted)' }} />
                  <h4 style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-primary)', margin: 0 }}>Auto-Rotate Model Pool</h4>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {visionModels.map(m => (
                    <span
                      key={m.id}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontSize: '10px',
                        fontFamily: 'monospace',
                        fontWeight: 600,
                        border: `1px solid ${currentModelUsed === m.id || models[activeProvider] === m.id ? (providerConfig?.color || 'var(--color-accent)') : 'var(--color-border)'}`,
                        backgroundColor: currentModelUsed === m.id ? (providerConfig?.color || 'var(--color-accent)') : 'var(--color-bg-input)',
                        color: currentModelUsed === m.id ? '#FFFFFF' : 'var(--color-text-muted)',
                        transition: 'all 0.2s',
                      }}
                    >
                      <span style={{
                        display: 'inline-block', width: '6px', height: '6px', borderRadius: '3px',
                        backgroundColor: providerConfig?.color || '#888', marginRight: '6px', verticalAlign: '0px',
                      }} />
                      {m.name}
                    </span>
                  ))}
                </div>
                <p style={{ fontSize: '10px', color: 'var(--color-text-muted)', margin: '6px 0 0 0' }}>
                  If a model fails, it auto-rotates to the next one within the same provider.
                </p>
              </div>
            </div>
          </div>

          {/* Generate / Stop Button */}
          {isGenerating ? (
            <button onClick={handleStop}
              style={{
                width: '100%', height: '48px', borderRadius: '12px', fontWeight: 700,
                textTransform: 'uppercase', letterSpacing: '0.08em', fontSize: '14px',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px',
                border: 'none', cursor: 'pointer',
                backgroundColor: '#EF4444', color: '#FFFFFF', transition: 'all 0.2s',
              }}>
              <X style={{ width: '16px', height: '16px' }} /> Stop Generation
            </button>
          ) : (
            <button disabled={!image} onClick={handleGenerate}
              style={{
                width: '100%', height: '48px', borderRadius: '12px', fontWeight: 700,
                textTransform: 'uppercase', letterSpacing: '0.08em', fontSize: '14px',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px',
                border: 'none', cursor: !image ? 'not-allowed' : 'pointer',
                backgroundColor: image ? 'var(--color-accent)' : 'var(--color-border)',
                color: image ? '#FFFFFF' : 'var(--color-text-muted)',
                transition: 'all 0.2s',
              }}>
              <Zap style={{ width: '16px', height: '16px' }} /> Architect Sequential
            </button>
          )}
          {error && <p style={{ fontSize: '13px', fontWeight: 500, textAlign: 'center', color: 'var(--color-error)' }}>{error}</p>}

          {/* Process Logs */}
          <div style={{ backgroundColor: 'var(--color-bg-card)', borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--color-border)' }}>
            <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: 'var(--color-bg-input)' }}>
              <Terminal style={{ width: '14px', height: '14px', color: 'var(--color-text-muted)' }} />
              <h4 style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-muted)', margin: 0 }}>Process Logs</h4>
            </div>
            <div style={{ padding: '12px 16px', height: '200px', overflowY: 'auto', fontFamily: 'monospace', fontSize: '10px', lineHeight: 1.8 }}>
              {logs.length === 0 ? (
                <span style={{ color: 'var(--color-text-muted)', fontStyle: 'italic' }}>Waiting for operations...</span>
              ) : (
                logs.map((log, i) => (
                  <div key={i} style={{ display: 'flex', gap: '8px' }}>
                    <span style={{ color: 'var(--color-text-muted)', flexShrink: 0 }}>[{log.timestamp}]</span>
                    <span style={{
                      wordBreak: 'break-all',
                      color: log.status === 'error' ? '#EF4444' :
                             log.status === 'success' ? '#22C55E' :
                             'var(--color-text-secondary)',
                    }}>
                      {log.message}
                    </span>
                  </div>
                ))
              )}
              <div ref={logsEndRef} />
            </div>
          </div>
        </div>

        {/* Right: Output */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
            <h3 style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-muted)', margin: 0 }}>03. Architecture Output</h3>
            {result && Object.keys(result).length > 0 && (
              <button onClick={handleCopyAll} style={{ fontSize: '12px', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--color-text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}>
                {copiedAll ? <><Check style={{ width: '14px', height: '14px', color: 'var(--color-success)' }} /> Copied</> : <><Copy style={{ width: '14px', height: '14px' }} /> Copy All</>}
              </button>
            )}
          </div>

          <div className="card" style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column', minHeight: '480px', maxHeight: '600px' }}>
            {/* Progress Bar */}
            <AnimatePresence>
              {isGenerating && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ borderBottom: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-input)' }}>
                  <div style={{ padding: '16px 20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <span style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: cooldownRemaining > 0 ? '#F59E0B' : 'var(--color-text-muted)' }}>
                        <RefreshCw style={{ width: '10px', height: '10px', display: 'inline', verticalAlign: '-1px', marginRight: '6px', animation: cooldownRemaining > 0 ? 'none' : 'spin-slow 1s linear infinite' }} />
                        {statusMessage}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        {cooldownRemaining > 0 && (
                          <span style={{ fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '4px', backgroundColor: 'rgba(245, 158, 11, 0.15)', color: '#F59E0B', fontFamily: 'monospace' }}>
                            ⏳ {cooldownRemaining}s
                          </span>
                        )}
                        <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-text-primary)' }}>{progress}%</span>
                      </div>
                    </div>
                    <div style={{ height: '4px', width: '100%', borderRadius: '2px', backgroundColor: 'var(--color-border)', overflow: 'hidden' }}>
                      <motion.div style={{ height: '100%', borderRadius: '2px', backgroundColor: cooldownRemaining > 0 ? '#F59E0B' : 'var(--color-accent)' }} animate={{ width: `${progress}%` }} transition={{ duration: 0.5 }} />
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {!isGenerating && (!result || Object.keys(result).length === 0) ? (
              <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '40px' }}>
                <div style={{ width: '56px', height: '56px', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--color-bg-input)', marginBottom: '12px' }}>
                  <FileJson style={{ width: '28px', height: '28px', color: 'var(--color-text-muted)' }} />
                </div>
                <h4 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--color-text-primary)', margin: '0 0 6px 0' }}>No architecture yet</h4>
                <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', maxWidth: '240px', margin: 0 }}>Upload an image and click "Architect Sequential" to generate.</p>
              </motion.div>
            ) : (
              <div style={{ flex: 1, overflowY: 'auto' }}>
                {/* Completed results */}
                {result && Object.entries(result).map(([id, data], i) => (
                  <motion.div
                    key={id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                    style={{ padding: '20px', borderBottom: i < Object.keys(result).length - 1 ? '1px solid var(--color-border)' : 'none' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <span style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', padding: '2px 8px', borderRadius: '4px', backgroundColor: 'var(--color-accent-light)', color: 'var(--color-accent)' }}>{id}</span>
                      <button onClick={() => handleCopySingle(id, data)} style={{ fontSize: '11px', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--color-text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}>
                        {copiedId === id ? <><Check style={{ width: '14px', height: '14px', color: 'var(--color-success)' }} /> Copied</> : <><Copy style={{ width: '14px', height: '14px' }} /> Copy</>}
                      </button>
                    </div>
                    <div style={{ fontFamily: 'monospace', fontSize: '11px', lineHeight: 1.6, wordBreak: 'break-all', color: 'var(--color-text-secondary)' }}>
                      {JSON.stringify({ [id]: data })}
                    </div>
                  </motion.div>
                ))}

                {/* Skeleton loaders for remaining */}
                {isGenerating && result && [...Array(Math.max(0, variationCount - Object.keys(result).length))].map((_, i) => (
                  <div key={`skeleton-${i}`} style={{ padding: '20px', borderBottom: '1px solid var(--color-border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                      <div style={{ height: '16px', width: '120px', borderRadius: '4px', backgroundColor: 'var(--color-bg-input)', animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite' }} />
                      <div style={{ height: '16px', width: '60px', borderRadius: '4px', backgroundColor: 'var(--color-bg-input)', animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite' }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{ height: '12px', width: '100%', borderRadius: '4px', backgroundColor: 'var(--color-bg-input)', animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite' }} />
                      <div style={{ height: '12px', width: '90%', borderRadius: '4px', backgroundColor: 'var(--color-bg-input)', animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite' }} />
                      <div style={{ height: '12px', width: '75%', borderRadius: '4px', backgroundColor: 'var(--color-bg-input)', animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite' }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
