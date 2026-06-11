import { useState, useCallback, useRef, type ChangeEvent } from 'react';
import {
  Upload, Download, Trash2, CheckCircle2, AlertCircle, Loader2,
  Edit3, X, FileCode, Image as ImageIcon, FileSpreadsheet,
  ArrowRight, Package, Link2, Unlink2, Plus, Sparkles, Info
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import type { FreepikAsset, FilePreviewPair } from '@/types/freepik';
import { useMetadata } from '@/context/MetadataContext';
import {
  autoMatchFiles,
  validateFreepikAsset,
  downloadFreepikCsv,
  downloadRenamedZip,
} from '@/services/freepikService';
import { extractEpsPreview } from '@/lib/eps-preview';

type ActiveTab = 'csv' | 'renamer';

export default function FreepikTools() {
  const { assets: metadataAssets } = useMetadata();

  // ─── CSV Generator State ─────────────
  const [csvAssets, setCsvAssets] = useState<FreepikAsset[]>([]);
  const [editingAsset, setEditingAsset] = useState<FreepikAsset | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('csv');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });
  const [keywordInput, setKeywordInput] = useState('');

  // ─── JPG Renamer State ───────────────
  const [epsFiles, setEpsFiles] = useState<File[]>([]);
  const [jpgFiles, setJpgFiles] = useState<File[]>([]);
  const [pairs, setPairs] = useState<FilePreviewPair[]>([]);
  const [isGeneratingZip, setIsGeneratingZip] = useState(false);

  // ─── CSV Tab: File Upload ─────────────
  const onCsvFileChange = useCallback(async (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const newFiles = Array.from(e.target.files);
      setIsUploading(true);
      setUploadProgress({ current: 0, total: newFiles.length });
      const processed: FreepikAsset[] = [];

      for (let i = 0; i < newFiles.length; i++) {
        const file = newFiles[i];
        setUploadProgress(prev => ({ ...prev, current: i + 1 }));
        const id = Math.random().toString(36).substring(7);
        const ext = file.name.split('.').pop()?.toLowerCase();
        const isImage = ['jpg', 'jpeg', 'png', 'webp'].includes(ext || '');
        const isSvg = ext === 'svg';
        const isEps = ext === 'eps' || ext === 'ai';
        let previewUrl = (isImage || isSvg) ? URL.createObjectURL(file) : '';
        if (isEps) {
          try {
            const extracted = await extractEpsPreview(file);
            if (extracted) previewUrl = extracted;
          } catch {}
        }

        processed.push({
          id,
          file,
          previewUrl,
          fileName: file.name,
          title: '',
          keywords: [],
          prompt: '',
          model: '',
          isAiGenerated: false,
          validationErrors: [],
        });
      }

      setCsvAssets(prev => [...prev, ...processed]);
      setIsUploading(false);
      setUploadProgress({ current: 0, total: 0 });
    }
  }, []);

  // ─── Import from Metadata Session ─────
  const importFromMetadata = () => {
    const doneAssets = metadataAssets.filter(a => a.status === 'done' && a.metadata);
    if (doneAssets.length === 0) return;

    const imported: FreepikAsset[] = doneAssets.map(a => ({
      id: Math.random().toString(36).substring(7),
      file: a.file,
      previewUrl: a.previewUrl,
      fileName: a.file.name,
      title: a.metadata!.title,
      keywords: [...a.metadata!.keywords],
      prompt: '',
      model: '',
      isAiGenerated: false,
      validationErrors: [],
    }));

    // Validate each asset
    imported.forEach(asset => {
      asset.validationErrors = validateFreepikAsset(asset);
    });

    setCsvAssets(prev => [...prev, ...imported]);
  };

  // ─── CSV Validation & Export ───────────
  const validateAllAssets = () => {
    setCsvAssets(prev => prev.map(asset => ({
      ...asset,
      validationErrors: validateFreepikAsset(asset),
    })));
  };

  const handleCsvExport = () => {
    validateAllAssets();
    const valid = csvAssets.filter(a => validateFreepikAsset(a).length === 0);
    if (valid.length === 0) return;
    downloadFreepikCsv(valid);
    confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 } });
  };

  const removeCsvAsset = (id: string) => {
    setCsvAssets(prev => {
      const a = prev.find(x => x.id === id);
      if (a?.previewUrl) {
        try { URL.revokeObjectURL(a.previewUrl); } catch {}
      }
      return prev.filter(x => x.id !== id);
    });
  };

  // ─── JPG Renamer: Upload & Match ──────
  const onEpsUpload = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files).filter(f => {
        const ext = f.name.split('.').pop()?.toLowerCase();
        return ext === 'eps' || ext === 'ai';
      });
      setEpsFiles(prev => [...prev, ...files]);
    }
  };

  const onJpgUpload = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files).filter(f => {
        const ext = f.name.split('.').pop()?.toLowerCase();
        return ext === 'jpg' || ext === 'jpeg';
      });
      setJpgFiles(prev => [...prev, ...files]);
    }
  };

  const runAutoMatch = () => {
    const result = autoMatchFiles(epsFiles, jpgFiles);
    setPairs(result);
  };

  const handleDownloadZip = async () => {
    const matched = pairs.filter(p => p.status === 'matched');
    if (matched.length === 0) return;
    setIsGeneratingZip(true);
    try {
      await downloadRenamedZip(matched);
      confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 } });
    } finally {
      setIsGeneratingZip(false);
    }
  };

  // ─── Save Editing ─────────────────────
  const saveEditingAsset = () => {
    if (!editingAsset) return;
    const updated = { ...editingAsset, validationErrors: validateFreepikAsset(editingAsset) };
    setCsvAssets(prev => prev.map(a => a.id === updated.id ? updated : a));
    setEditingAsset(null);
  };

  const addKeyword = () => {
    if (!editingAsset || !keywordInput.trim()) return;
    const newKeywords = keywordInput.split(',').map(k => k.trim()).filter(Boolean);
    setEditingAsset({
      ...editingAsset,
      keywords: [...editingAsset.keywords, ...newKeywords],
    });
    setKeywordInput('');
  };

  const validCount = csvAssets.filter(a => validateFreepikAsset(a).length === 0).length;
  const matchedCount = pairs.filter(p => p.status === 'matched').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '1400px', margin: '0 auto' }}>
      {/* Page Header */}
      <div className="card" style={{ padding: '24px', background: 'linear-gradient(135deg, var(--color-bg-secondary), var(--color-bg-tertiary))', borderLeft: '4px solid #00B4D8' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{
            width: '48px', height: '48px', borderRadius: '14px',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'linear-gradient(135deg, #00B4D8, #0077B6)',
          }}>
            <FileSpreadsheet style={{ width: '24px', height: '24px', color: '#FFFFFF' }} />
          </div>
          <div>
            <h2 style={{ fontSize: '22px', fontWeight: 700, color: 'var(--color-text-primary)', margin: 0 }}>Freepik Tools</h2>
            <p style={{ fontSize: '13px', color: 'var(--color-text-secondary)', margin: '2px 0 0 0' }}>Generate CSV metadata & rename JPG previews for Freepik uploads</p>
          </div>
        </div>
      </div>

      {/* Tab Switcher */}
      <div style={{ display: 'flex', gap: '4px', padding: '4px', borderRadius: '12px', backgroundColor: 'var(--color-bg-tertiary)' }}>
        {([
          { id: 'csv' as ActiveTab, label: 'CSV Generator', icon: FileSpreadsheet },
          { id: 'renamer' as ActiveTab, label: 'JPG Preview Renamer', icon: Package },
        ]).map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
              padding: '12px 20px', borderRadius: '10px', fontSize: '13px', fontWeight: 600,
              border: 'none', cursor: 'pointer', transition: 'all 0.2s',
              backgroundColor: activeTab === tab.id ? 'var(--color-bg-secondary)' : 'transparent',
              color: activeTab === tab.id ? 'var(--color-accent)' : 'var(--color-text-muted)',
              boxShadow: activeTab === tab.id ? '0 2px 8px rgba(0,0,0,0.15)' : 'none',
            }}
          >
            <tab.icon style={{ width: '16px', height: '16px' }} />
            {tab.label}
          </button>
        ))}
      </div>

      {/* ═══════════════════════════════════ CSV GENERATOR TAB ═══════════════════════════════════ */}
      {activeTab === 'csv' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Info Banner */}
          <div className="card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'flex-start', gap: '12px', borderLeft: '3px solid #00B4D8' }}>
            <Info style={{ width: '18px', height: '18px', color: '#00B4D8', flexShrink: 0, marginTop: '1px' }} />
            <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
              <strong style={{ color: 'var(--color-text-primary)' }}>Freepik CSV Format:</strong> Delimiter = semicolon (;) · Encoding = UTF-8 · Min. 5 keywords · For vectors, the filename uses .jpg extension.
              {metadataAssets.some(a => a.status === 'done') && (
                <span style={{ marginLeft: '8px', color: '#10B981', fontWeight: 600 }}>
                  ✓ {metadataAssets.filter(a => a.status === 'done').length} assets tersedia dari Metadata Session
                </span>
              )}
            </div>
          </div>

          {/* Upload + Import Row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '12px' }}>
            {/* Upload Area */}
            <div className="card" style={{ padding: '32px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative', border: '2px dashed var(--color-border)', minHeight: '120px' }}>
              {isUploading ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                  <Loader2 style={{ width: '32px', height: '32px', color: 'var(--color-accent)', animation: 'spin-slow 1s linear infinite' }} />
                  <p style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text-primary)' }}>Processing {uploadProgress.current} of {uploadProgress.total}...</p>
                  <div style={{ width: '180px', height: '5px', borderRadius: '3px', backgroundColor: 'var(--color-border)', overflow: 'hidden' }}>
                    <motion.div style={{ height: '100%', borderRadius: '3px', backgroundColor: 'var(--color-accent)' }} animate={{ width: `${(uploadProgress.current / uploadProgress.total) * 100}%` }} />
                  </div>
                </div>
              ) : (
                <>
                  <input type="file" multiple accept=".jpg,.jpeg,.png,.svg,.eps" onChange={onCsvFileChange} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} />
                  <Upload style={{ width: '32px', height: '32px', marginBottom: '8px', color: 'var(--color-text-muted)' }} />
                  <p style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text-primary)', margin: 0 }}>Drop files or click to browse</p>
                  <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '4px' }}>JPG, PNG, SVG, EPS</p>
                </>
              )}
            </div>

            {/* Import Button */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button
                onClick={importFromMetadata}
                disabled={!metadataAssets.some(a => a.status === 'done')}
                style={{
                  flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px',
                  padding: '20px 24px', borderRadius: '12px', fontSize: '12px', fontWeight: 600,
                  border: '2px dashed var(--color-accent)', cursor: 'pointer',
                  backgroundColor: 'var(--color-accent-light)', color: 'var(--color-accent)',
                  opacity: metadataAssets.some(a => a.status === 'done') ? 1 : 0.3,
                  transition: 'all 0.2s',
                }}
              >
                <Sparkles style={{ width: '24px', height: '24px' }} />
                <span>Import from<br />Metadata Session</span>
              </button>
            </div>
          </div>

          {/* CSV Asset Table */}
          {csvAssets.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0px' }}>
              {/* Controls */}
              <div className="card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottomLeftRadius: 0, borderBottomRightRadius: 0, borderBottom: 'none' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-text-muted)' }}>
                  {csvAssets.length} files · {validCount} valid
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button onClick={() => setCsvAssets([])}
                    style={{ padding: '6px', borderRadius: '6px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center' }}>
                    <Trash2 style={{ width: '16px', height: '16px' }} />
                  </button>
                  <button onClick={handleCsvExport} disabled={validCount === 0}
                    style={{
                      padding: '8px 20px', borderRadius: '8px', fontSize: '12px', fontWeight: 700,
                      color: '#FFF', backgroundColor: '#00B4D8', border: 'none', cursor: 'pointer',
                      display: 'flex', alignItems: 'center', gap: '6px',
                      opacity: validCount === 0 ? 0.3 : 1, transition: 'all 0.2s',
                    }}>
                    <Download style={{ width: '14px', height: '14px' }} /> Export CSV
                  </button>
                </div>
              </div>

              {/* Table */}
              <div className="card" style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0, overflow: 'hidden' }}>
                {/* Header Row */}
                <div style={{ display: 'grid', gridTemplateColumns: '40px 1.5fr 2fr 2fr 80px 100px', padding: '10px 16px', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.1em', backgroundColor: 'var(--color-bg-tertiary)', color: 'var(--color-text-muted)', borderBottom: '1px solid var(--color-border)' }}>
                  <span>#</span><span>File name</span><span>Title</span><span>Keywords</span><span>Status</span><span style={{ textAlign: 'right' }}>Actions</span>
                </div>
                {/* Rows */}
                <div style={{ maxHeight: '450px', overflowY: 'auto' }}>
                  {csvAssets.map((asset, i) => {
                    const errors = validateFreepikAsset(asset);
                    const isValid = errors.length === 0;
                    return (
                      <div key={asset.id} style={{ display: 'grid', gridTemplateColumns: '40px 1.5fr 2fr 2fr 80px 100px', padding: '10px 16px', alignItems: 'center', borderBottom: '1px solid var(--color-border)' }}>
                        <span style={{ fontSize: '10px', fontFamily: 'monospace', color: 'var(--color-text-muted)' }}>{i + 1}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                          {asset.previewUrl ? (
                            <img src={asset.previewUrl} style={{ width: '28px', height: '28px', borderRadius: '4px', objectFit: 'cover', border: '1px solid var(--color-border)', flexShrink: 0 }} alt="" />
                          ) : (
                            <div style={{ width: '28px', height: '28px', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--color-bg-input)', flexShrink: 0 }}>
                              <FileCode style={{ width: '12px', height: '12px', color: 'var(--color-text-muted)' }} />
                            </div>
                          )}
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '11px', fontWeight: 500, color: 'var(--color-text-primary)' }}>{asset.fileName}</span>
                        </div>
                        <span style={{ fontSize: '11px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: asset.title ? 'var(--color-text-secondary)' : 'var(--color-error)', fontStyle: asset.title ? 'normal' : 'italic' }}>
                          {asset.title || 'No title'}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', overflow: 'hidden' }}>
                          <span style={{ fontSize: '10px', fontFamily: 'monospace', color: asset.keywords.length >= 5 ? 'var(--color-text-muted)' : 'var(--color-warning)' }}>
                            {asset.keywords.length} keywords
                          </span>
                          {asset.isAiGenerated && (
                            <span style={{ fontSize: '9px', padding: '1px 5px', borderRadius: '4px', backgroundColor: 'var(--color-accent-light)', color: 'var(--color-accent)', fontWeight: 700 }}>AI</span>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {isValid ? (
                            <><CheckCircle2 style={{ width: '12px', height: '12px', color: 'var(--color-success)' }} /><span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--color-success)' }}>OK</span></>
                          ) : (
                            <><AlertCircle style={{ width: '12px', height: '12px', color: 'var(--color-error)' }} /><span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--color-error)' }}>{errors.length}</span></>
                          )}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '4px' }}>
                          <button onClick={() => { setEditingAsset(asset); setKeywordInput(''); }}
                            style={{ padding: '5px', borderRadius: '4px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)' }}>
                            <Edit3 style={{ width: '14px', height: '14px' }} />
                          </button>
                          <button onClick={() => removeCsvAsset(asset.id)}
                            style={{ padding: '5px', borderRadius: '4px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)' }}>
                            <Trash2 style={{ width: '14px', height: '14px' }} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════ JPG RENAMER TAB ═══════════════════════════════════ */}
      {activeTab === 'renamer' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Info Banner */}
          <div className="card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'flex-start', gap: '12px', borderLeft: '3px solid #F59E0B' }}>
            <Info style={{ width: '18px', height: '18px', color: '#F59E0B', flexShrink: 0, marginTop: '1px' }} />
            <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
              <strong style={{ color: 'var(--color-text-primary)' }}>Freepik Vector Upload:</strong> Setiap file EPS harus memiliki file preview JPG dengan <strong>nama yang sama persis</strong>. Upload file EPS dan JPG, lalu tool ini akan otomatis mencocokkan dan me-rename JPG sesuai nama EPS.
            </div>
          </div>

          {/* Upload Areas */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 60px 1fr', gap: '0', alignItems: 'center' }}>
            {/* EPS Drop Zone */}
            <div className="card" style={{ padding: '28px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative', border: '2px dashed var(--color-border)', minHeight: '160px' }}>
              <input type="file" multiple accept=".eps,.ai" onChange={onEpsUpload} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} />
              <div style={{ width: '44px', height: '44px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#10B98115', marginBottom: '10px' }}>
                <FileCode style={{ width: '22px', height: '22px', color: '#10B981' }} />
              </div>
              <p style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text-primary)', margin: 0 }}>EPS Files</p>
              <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '4px' }}>{epsFiles.length} files loaded</p>
            </div>

            {/* Arrow */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--color-bg-tertiary)' }}>
                <Link2 style={{ width: '18px', height: '18px', color: 'var(--color-text-muted)' }} />
              </div>
            </div>

            {/* JPG Drop Zone */}
            <div className="card" style={{ padding: '28px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative', border: '2px dashed var(--color-border)', minHeight: '160px' }}>
              <input type="file" multiple accept=".jpg,.jpeg" onChange={onJpgUpload} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} />
              <div style={{ width: '44px', height: '44px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#3C50E015', marginBottom: '10px' }}>
                <ImageIcon style={{ width: '22px', height: '22px', color: '#3C50E0' }} />
              </div>
              <p style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text-primary)', margin: 0 }}>JPG Previews</p>
              <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '4px' }}>{jpgFiles.length} files loaded</p>
            </div>
          </div>

          {/* Match Controls */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
            <button onClick={runAutoMatch} disabled={epsFiles.length === 0 || jpgFiles.length === 0}
              style={{
                padding: '10px 24px', borderRadius: '10px', fontSize: '13px', fontWeight: 700,
                border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px',
                backgroundColor: 'var(--color-accent)', color: '#FFF',
                opacity: (epsFiles.length === 0 || jpgFiles.length === 0) ? 0.3 : 1,
                transition: 'all 0.2s',
              }}>
              <Link2 style={{ width: '16px', height: '16px' }} /> Auto Match Files
            </button>
            {pairs.length > 0 && (
              <button onClick={() => { setEpsFiles([]); setJpgFiles([]); setPairs([]); }}
                style={{ padding: '10px 16px', borderRadius: '10px', fontSize: '13px', fontWeight: 600, border: '1px solid var(--color-border)', cursor: 'pointer', backgroundColor: 'transparent', color: 'var(--color-text-muted)' }}>
                Reset
              </button>
            )}
          </div>

          {/* Pairing Results */}
          {pairs.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0px' }}>
              {/* Controls */}
              <div className="card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottomLeftRadius: 0, borderBottomRightRadius: 0, borderBottom: 'none' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-text-muted)' }}>
                  {pairs.length} pairs · <span style={{ color: '#10B981' }}>{matchedCount} matched</span> · <span style={{ color: 'var(--color-error)' }}>{pairs.length - matchedCount} unmatched</span>
                </span>
                <button onClick={handleDownloadZip} disabled={matchedCount === 0 || isGeneratingZip}
                  style={{
                    padding: '8px 20px', borderRadius: '8px', fontSize: '12px', fontWeight: 700,
                    color: '#FFF', backgroundColor: '#10B981', border: 'none', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: '6px',
                    opacity: (matchedCount === 0 || isGeneratingZip) ? 0.3 : 1,
                  }}>
                  {isGeneratingZip ? (
                    <><Loader2 style={{ width: '14px', height: '14px', animation: 'spin-slow 1s linear infinite' }} /> Generating...</>
                  ) : (
                    <><Download style={{ width: '14px', height: '14px' }} /> Download ZIP</>
                  )}
                </button>
              </div>

              {/* Pairs Table */}
              <div className="card" style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0, overflow: 'hidden' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '40px 2fr 60px 2fr 2fr 80px', padding: '10px 16px', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.1em', backgroundColor: 'var(--color-bg-tertiary)', color: 'var(--color-text-muted)', borderBottom: '1px solid var(--color-border)' }}>
                  <span>#</span><span>EPS File</span><span></span><span>JPG File</span><span>Output Name</span><span>Status</span>
                </div>
                <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
                  {pairs.map((pair, i) => (
                    <div key={pair.id} style={{ display: 'grid', gridTemplateColumns: '40px 2fr 60px 2fr 2fr 80px', padding: '10px 16px', alignItems: 'center', borderBottom: '1px solid var(--color-border)' }}>
                      <span style={{ fontSize: '10px', fontFamily: 'monospace', color: 'var(--color-text-muted)' }}>{i + 1}</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                        <FileCode style={{ width: '14px', height: '14px', color: '#10B981', flexShrink: 0 }} />
                        <span style={{ fontSize: '11px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--color-text-primary)' }}>{pair.epsFile.name}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'center' }}>
                        <ArrowRight style={{ width: '14px', height: '14px', color: pair.status === 'matched' ? '#10B981' : 'var(--color-text-muted)' }} />
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                        {pair.jpgFile ? (
                          <>
                            <ImageIcon style={{ width: '14px', height: '14px', color: '#3C50E0', flexShrink: 0 }} />
                            <span style={{ fontSize: '11px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--color-text-primary)' }}>{pair.jpgFile.name}</span>
                          </>
                        ) : (
                          <span style={{ fontSize: '11px', fontStyle: 'italic', color: 'var(--color-error)' }}>No match found</span>
                        )}
                      </div>
                      <span style={{ fontSize: '11px', fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: pair.status === 'matched' ? '#10B981' : 'var(--color-text-muted)' }}>
                        {pair.status === 'matched' ? `${pair.matchedName}.jpg` : '-'}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        {pair.status === 'matched' ? (
                          <><CheckCircle2 style={{ width: '12px', height: '12px', color: '#10B981' }} /><span style={{ fontSize: '10px', fontWeight: 700, color: '#10B981' }}>Matched</span></>
                        ) : (
                          <><Unlink2 style={{ width: '12px', height: '12px', color: 'var(--color-error)' }} /><span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--color-error)' }}>Missing</span></>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════ EDIT MODAL ═══════════════════════════════════ */}
      <AnimatePresence>
        {editingAsset && (
          <div style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', backgroundColor: 'var(--color-backdrop)' }}>
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              className="card" style={{ width: '100%', maxWidth: '640px', maxHeight: '90vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              {/* Modal Header */}
              <div style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-border)' }}>
                <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--color-text-primary)', margin: 0 }}>Edit Freepik Metadata</h3>
                <button onClick={() => setEditingAsset(null)} style={{ padding: '6px', borderRadius: '8px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)' }}><X style={{ width: '20px', height: '20px' }} /></button>
              </div>

              {/* Modal Body */}
              <div style={{ padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {/* File Info */}
                <div style={{ display: 'flex', gap: '16px' }}>
                  {editingAsset.previewUrl ? (
                    <img src={editingAsset.previewUrl} style={{ width: '80px', height: '80px', borderRadius: '8px', objectFit: 'cover', border: '1px solid var(--color-border)', flexShrink: 0 }} alt="" />
                  ) : (
                    <div style={{ width: '80px', height: '80px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--color-bg-input)', flexShrink: 0 }}>
                      <FileCode style={{ width: '28px', height: '28px', color: 'var(--color-text-muted)' }} />
                    </div>
                  )}
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--color-text-muted)', marginBottom: '4px' }}>File name</label>
                      <span style={{ fontSize: '13px', fontFamily: 'monospace', color: 'var(--color-text-primary)' }}>{editingAsset.fileName}</span>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Title *</label>
                      <input type="text" value={editingAsset.title} onChange={e => setEditingAsset({ ...editingAsset, title: e.target.value })}
                        placeholder="Descriptive title for the asset"
                        style={{ width: '100%', borderRadius: '8px', padding: '8px 12px', fontSize: '13px', border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-input)', color: 'var(--color-text-primary)', outline: 'none', boxSizing: 'border-box' }} />
                    </div>
                  </div>
                </div>

                {/* Keywords */}
                <div>
                  <label style={{ display: 'block', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--color-text-muted)', marginBottom: '8px' }}>
                    Keywords * ({editingAsset.keywords.length}) — min. 5, recommended 20+
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginBottom: '10px' }}>
                    {editingAsset.keywords.map((kw, i) => (
                      <span key={i} style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '10px', fontFamily: 'monospace', display: 'flex', alignItems: 'center', gap: '4px', backgroundColor: 'var(--color-accent-light)', color: 'var(--color-accent)' }}>
                        {kw}
                        <button onClick={() => setEditingAsset({ ...editingAsset, keywords: editingAsset.keywords.filter((_, idx) => idx !== i) })}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'inherit' }}><X style={{ width: '10px', height: '10px' }} /></button>
                      </span>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input type="text" value={keywordInput} onChange={e => setKeywordInput(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addKeyword(); } }}
                      placeholder="Add keywords, separated by comma"
                      style={{ flex: 1, borderRadius: '8px', padding: '8px 12px', fontSize: '13px', border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-input)', color: 'var(--color-text-primary)', outline: 'none' }} />
                    <button onClick={addKeyword}
                      style={{ padding: '8px 14px', borderRadius: '8px', border: 'none', backgroundColor: 'var(--color-accent)', color: '#FFF', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Plus style={{ width: '14px', height: '14px' }} /> Add
                    </button>
                  </div>
                </div>

                {/* AI Generated Toggle */}
                <div style={{ padding: '16px', borderRadius: '10px', backgroundColor: 'var(--color-bg-tertiary)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
                    <input type="checkbox" checked={editingAsset.isAiGenerated}
                      onChange={e => setEditingAsset({ ...editingAsset, isAiGenerated: e.target.checked })}
                      style={{ accentColor: 'var(--color-accent)', width: '16px', height: '16px' }} />
                    <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text-primary)' }}>AI-Generated Content</span>
                    <span style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '4px', backgroundColor: 'var(--color-accent-light)', color: 'var(--color-accent)', fontWeight: 700 }}>Required by Freepik</span>
                  </label>

                  {editingAsset.isAiGenerated && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '4px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Prompt *</label>
                        <textarea value={editingAsset.prompt} onChange={e => setEditingAsset({ ...editingAsset, prompt: e.target.value })}
                          placeholder="The prompt used to generate this content"
                          style={{ width: '100%', borderRadius: '8px', padding: '8px 12px', fontSize: '13px', border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-input)', color: 'var(--color-text-primary)', outline: 'none', resize: 'none', height: '80px', boxSizing: 'border-box' }} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--color-text-muted)', marginBottom: '4px' }}>Model *</label>
                        <input type="text" value={editingAsset.model} onChange={e => setEditingAsset({ ...editingAsset, model: e.target.value })}
                          placeholder="e.g. DALL-E 3, Midjourney v6, Stable Diffusion XL"
                          style={{ width: '100%', borderRadius: '8px', padding: '8px 12px', fontSize: '13px', border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-input)', color: 'var(--color-text-primary)', outline: 'none', boxSizing: 'border-box' }} />
                      </div>
                    </div>
                  )}
                </div>

                {/* Validation Errors */}
                {editingAsset.validationErrors.length > 0 && (
                  <div style={{ padding: '12px 14px', borderRadius: '8px', backgroundColor: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
                    {editingAsset.validationErrors.map((err, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#EF4444', padding: '2px 0' }}>
                        <AlertCircle style={{ width: '12px', height: '12px', flexShrink: 0 }} /> {err}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div style={{ padding: '20px', display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid var(--color-border)' }}>
                <button onClick={() => setEditingAsset(null)}
                  style={{ padding: '10px 20px', borderRadius: '8px', fontSize: '13px', fontWeight: 600, color: 'var(--color-text-muted)', backgroundColor: 'transparent', border: '1px solid var(--color-border)', cursor: 'pointer' }}>
                  Cancel
                </button>
                <button onClick={saveEditingAsset}
                  style={{ padding: '10px 24px', borderRadius: '8px', fontSize: '13px', fontWeight: 700, color: '#FFFFFF', backgroundColor: '#00B4D8', border: 'none', cursor: 'pointer' }}>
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
