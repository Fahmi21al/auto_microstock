import { useState, useCallback, useRef, useEffect } from 'react';
import {
  ShieldCheck, Upload, FileText, CheckCircle2, AlertTriangle, XCircle, Info,
  ChevronDown, ChevronRight, Download, Trash2, RotateCcw, Loader2, Zap,
  Layers, Ruler, ImageOff, Type, Lock, Sparkles, FileSearch, Eye,
  Play, Pause, SkipForward, X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type {
  PlatformId, BatchFileItem, QcReport, QcCheckResult, QcCheckCategory, QcCheckStatus,
} from '@/types/epsQc';
import { PLATFORM_CONFIGS } from '@/types/epsQc';
import {
  validateEpsFile, exportReportAsCSV, downloadCSV, exportReportAsJSON, downloadJSON,
} from '@/services/epsParserService';

// ===== Helpers =====

const STATUS_ICONS: Record<QcCheckStatus, typeof CheckCircle2> = {
  pass: CheckCircle2,
  warn: AlertTriangle,
  fail: XCircle,
  info: Info,
};

const STATUS_COLORS: Record<QcCheckStatus, string> = {
  pass: 'var(--color-success)',
  warn: 'var(--color-warning)',
  fail: 'var(--color-error)',
  info: 'var(--color-info)',
};

const STATUS_BG: Record<QcCheckStatus, string> = {
  pass: 'var(--color-success-light)',
  warn: 'var(--color-warning-light)',
  fail: 'var(--color-error-light)',
  info: 'var(--color-info-light)',
};

const CATEGORY_ICONS: Record<QcCheckCategory, typeof Layers> = {
  format: FileSearch,
  artboard: Ruler,
  content: ImageOff,
  cleanup: Sparkles,
  metadata: FileText,
};

const CATEGORY_LABELS: Record<QcCheckCategory, string> = {
  format: 'Format & Compatibility',
  artboard: 'Artboard & Dimensions',
  content: 'Content Analysis',
  cleanup: 'Cleanup & Optimization',
  metadata: 'Metadata & Info',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

function generateId(): string {
  return Math.random().toString(36).substring(2, 10);
}

// ===== PLATFORM SELECTOR =====

function PlatformSelector({
  selected,
  onSelect,
}: {
  selected: PlatformId;
  onSelect: (p: PlatformId) => void;
}) {
  const platforms: PlatformId[] = ['vecteezy', 'freepik', 'adobe_stock', 'shutterstock', 'istock', 'generic'];
  return (
    <div className="qc-platform-bar">
      {platforms.map(pid => {
        const cfg = PLATFORM_CONFIGS[pid];
        const isActive = selected === pid;
        return (
          <button
            key={pid}
            className={`qc-platform-chip ${isActive ? 'qc-platform-chip-active' : ''}`}
            style={{
              '--chip-color': cfg.color,
              borderColor: isActive ? cfg.color : undefined,
              background: isActive ? `${cfg.color}18` : undefined,
              color: isActive ? cfg.color : undefined,
            } as React.CSSProperties}
            onClick={() => onSelect(pid)}
          >
            {cfg.name}
          </button>
        );
      })}
    </div>
  );
}

// ===== DROPZONE =====

function DropZone({
  onFiles,
  disabled,
  fileCount,
}: {
  onFiles: (files: File[]) => void;
  disabled: boolean;
  fileCount: number;
}) {
  const [isDragOver, setIsDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (disabled) return;
    const files = Array.from(e.dataTransfer.files).filter(f =>
      f.name.toLowerCase().endsWith('.eps')
    );
    if (files.length > 0) onFiles(files);
  }, [disabled, onFiles]);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files).filter(f =>
        f.name.toLowerCase().endsWith('.eps')
      );
      if (files.length > 0) onFiles(files);
    }
    // Reset input
    if (inputRef.current) inputRef.current.value = '';
  }, [onFiles]);

  return (
    <div
      className={`qc-dropzone ${isDragOver ? 'qc-dropzone-active' : ''} ${disabled ? 'qc-dropzone-disabled' : ''}`}
      onDragOver={e => { e.preventDefault(); setIsDragOver(true); }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      onClick={() => !disabled && inputRef.current?.click()}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".eps"
        multiple
        onChange={handleChange}
        style={{ display: 'none' }}
      />
      <div className="qc-dropzone-icon">
        <Upload style={{ width: 28, height: 28 }} />
      </div>
      <p className="qc-dropzone-title">
        {isDragOver ? 'Drop EPS files here' : 'Drag & drop EPS files or click to browse'}
      </p>
      <p className="qc-dropzone-subtitle">
        Supports batch upload up to 100 files • .eps format only
      </p>
      {fileCount > 0 && (
        <p className="qc-dropzone-count">{fileCount}/100 files loaded</p>
      )}
    </div>
  );
}

// ===== CHECK ITEM =====

function CheckItem({ check }: { check: QcCheckResult }) {
  const [expanded, setExpanded] = useState(false);
  const Icon = STATUS_ICONS[check.status];

  return (
    <div className="qc-check-item" onClick={() => setExpanded(!expanded)}>
      <div className="qc-check-item-header">
        <div
          className="qc-check-status-dot"
          style={{ background: STATUS_COLORS[check.status] }}
        >
          <Icon style={{ width: 12, height: 12, color: '#fff' }} />
        </div>
        <div className="qc-check-item-info">
          <span className="qc-check-item-name">{check.name}</span>
          <span className={`qc-status-badge qc-status-${check.status}`}>
            {check.status.toUpperCase()}
          </span>
        </div>
        {(check.details || check.suggestion) && (
          expanded
            ? <ChevronDown style={{ width: 14, height: 14, color: 'var(--color-text-muted)', flexShrink: 0 }} />
            : <ChevronRight style={{ width: 14, height: 14, color: 'var(--color-text-muted)', flexShrink: 0 }} />
        )}
      </div>
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={{ overflow: 'hidden' }}
          >
            <div className="qc-check-item-details">
              <p className="qc-check-detail-text">{check.details}</p>
              {check.suggestion && (
                <p className="qc-check-suggestion">
                  💡 {check.suggestion}
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ===== FILE REPORT CARD =====

function FileReportCard({
  item,
  onRemove,
}: {
  item: BatchFileItem;
  onRemove: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  if (item.status === 'pending') {
    return (
      <div className="qc-file-card qc-file-pending">
        <div className="qc-file-card-header">
          <FileText style={{ width: 16, height: 16, color: 'var(--color-text-muted)', flexShrink: 0 }} />
          <span className="qc-file-name">{item.file.name}</span>
          <span className="qc-file-size">{formatBytes(item.file.size)}</span>
          <button className="qc-file-remove" onClick={onRemove}>
            <X style={{ width: 14, height: 14 }} />
          </button>
        </div>
        <div className="qc-file-status-bar">
          <span className="qc-status-badge qc-status-pending">PENDING</span>
        </div>
      </div>
    );
  }

  if (item.status === 'processing') {
    return (
      <div className="qc-file-card qc-file-processing">
        <div className="qc-file-card-header">
          <Loader2 style={{ width: 16, height: 16, color: 'var(--color-accent)', flexShrink: 0 }} className="animate-spin-slow" />
          <span className="qc-file-name">{item.file.name}</span>
          <span className="qc-file-size">{formatBytes(item.file.size)}</span>
        </div>
        <div className="qc-file-progress-bar">
          <div className="qc-file-progress-fill" />
        </div>
      </div>
    );
  }

  if (item.status === 'error') {
    return (
      <div className="qc-file-card qc-file-error">
        <div className="qc-file-card-header">
          <XCircle style={{ width: 16, height: 16, color: 'var(--color-error)', flexShrink: 0 }} />
          <span className="qc-file-name">{item.file.name}</span>
          <button className="qc-file-remove" onClick={onRemove}>
            <X style={{ width: 14, height: 14 }} />
          </button>
        </div>
        <p className="qc-file-error-text">{item.error}</p>
      </div>
    );
  }

  // Done
  const report = item.report!;
  const statusColor = STATUS_COLORS[report.overallStatus];
  const StatusIcon = STATUS_ICONS[report.overallStatus];

  // Group checks by category
  const grouped = report.checks.reduce((acc, check) => {
    if (!acc[check.category]) acc[check.category] = [];
    acc[check.category].push(check);
    return acc;
  }, {} as Record<QcCheckCategory, QcCheckResult[]>);

  const categories: QcCheckCategory[] = ['format', 'artboard', 'content', 'cleanup', 'metadata'];

  return (
    <motion.div
      className="qc-file-card qc-file-done"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div
        className="qc-file-card-header qc-file-card-header-clickable"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="qc-file-overall-badge" style={{ background: statusColor }}>
          <StatusIcon style={{ width: 14, height: 14, color: '#fff' }} />
        </div>
        <div className="qc-file-header-info">
          <span className="qc-file-name">{item.file.name}</span>
          <div className="qc-file-meta-row">
            <span className="qc-file-size">{formatBytes(item.file.size)}</span>
            {report.file.artboardMegapixels > 0 && (
              <span className="qc-file-size">{report.file.artboardMegapixels.toFixed(1)} MP</span>
            )}
            {report.file.colorMode !== 'Unknown' && (
              <span className="qc-file-size">{report.file.colorMode}</span>
            )}
          </div>
        </div>
        <div className="qc-file-score-pills">
          {report.passCount > 0 && <span className="qc-pill qc-pill-pass">{report.passCount} ✓</span>}
          {report.warnCount > 0 && <span className="qc-pill qc-pill-warn">{report.warnCount} ⚠</span>}
          {report.failCount > 0 && <span className="qc-pill qc-pill-fail">{report.failCount} ✕</span>}
          {report.infoCount > 0 && <span className="qc-pill qc-pill-info">{report.infoCount} ℹ</span>}
        </div>
        {expanded
          ? <ChevronDown style={{ width: 16, height: 16, color: 'var(--color-text-muted)', flexShrink: 0 }} />
          : <ChevronRight style={{ width: 16, height: 16, color: 'var(--color-text-muted)', flexShrink: 0 }} />
        }
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            style={{ overflow: 'hidden' }}
          >
            <div className="qc-file-details">
              {/* File Info Summary */}
              <div className="qc-info-grid">
                <div className="qc-info-cell">
                  <span className="qc-info-label">Creator</span>
                  <span className="qc-info-value">{report.file.creator || 'N/A'}</span>
                </div>
                <div className="qc-info-cell">
                  <span className="qc-info-label">EPS Version</span>
                  <span className="qc-info-value">{report.file.epsVersion || 'N/A'}</span>
                </div>
                <div className="qc-info-cell">
                  <span className="qc-info-label">Dimensions</span>
                  <span className="qc-info-value">{Math.round(report.file.artboardWidth)} × {Math.round(report.file.artboardHeight)} px</span>
                </div>
                <div className="qc-info-cell">
                  <span className="qc-info-label">Color Mode</span>
                  <span className="qc-info-value">{report.file.colorMode}</span>
                </div>
              </div>

              {/* Check Categories */}
              {categories.map(cat => {
                const checks = grouped[cat];
                if (!checks || checks.length === 0) return null;
                const CatIcon = CATEGORY_ICONS[cat];
                return (
                  <div key={cat} className="qc-category-section">
                    <div className="qc-category-header">
                      <CatIcon style={{ width: 14, height: 14, color: 'var(--color-text-muted)' }} />
                      <span>{CATEGORY_LABELS[cat]}</span>
                    </div>
                    <div className="qc-checks-list">
                      {checks.map(check => (
                        <CheckItem key={check.id} check={check} />
                      ))}
                    </div>
                  </div>
                );
              })}

              {/* Remove button */}
              <button className="qc-remove-report-btn" onClick={onRemove}>
                <Trash2 style={{ width: 13, height: 13 }} />
                Remove
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ===== PLATFORM GUIDELINES PANEL =====

function GuidelinesPanel({ platform }: { platform: PlatformId }) {
  const cfg = PLATFORM_CONFIGS[platform];
  return (
    <div className="qc-guidelines card">
      <div className="qc-guidelines-header">
        <Eye style={{ width: 14, height: 14, color: cfg.color }} />
        <span>{cfg.name} Guidelines</span>
      </div>
      <div className="qc-guidelines-specs">
        <div className="qc-spec-row">
          <span className="qc-spec-label">Max File Size</span>
          <span className="qc-spec-value">{cfg.maxFileSizeMB} MB</span>
        </div>
        <div className="qc-spec-row">
          <span className="qc-spec-label">Artboard</span>
          <span className="qc-spec-value">{cfg.minMegapixels}—{cfg.maxMegapixels} MP</span>
        </div>
        <div className="qc-spec-row">
          <span className="qc-spec-label">Color Mode</span>
          <span className="qc-spec-value">{cfg.requiredColorModes.join(', ')}</span>
        </div>
        <div className="qc-spec-row">
          <span className="qc-spec-label">EPS Version</span>
          <span className="qc-spec-value">{cfg.recommendedEpsVersion}</span>
        </div>
      </div>
      <ul className="qc-guidelines-list">
        {cfg.notes.map((note, i) => (
          <li key={i} className="qc-guideline-item">{note}</li>
        ))}
      </ul>
    </div>
  );
}

// ===== BATCH SUMMARY BAR =====

function BatchSummary({
  items,
  isRunning,
  onStart,
  onPause,
  onClear,
  onExportCSV,
  onExportJSON,
}: {
  items: BatchFileItem[];
  isRunning: boolean;
  onStart: () => void;
  onPause: () => void;
  onClear: () => void;
  onExportCSV: () => void;
  onExportJSON: () => void;
}) {
  const totalFiles = items.length;
  const doneFiles = items.filter(i => i.status === 'done').length;
  const errorFiles = items.filter(i => i.status === 'error').length;
  const pendingFiles = items.filter(i => i.status === 'pending').length;
  const processingFiles = items.filter(i => i.status === 'processing').length;

  const passFiles = items.filter(i => i.report?.overallStatus === 'pass').length;
  const warnFiles = items.filter(i => i.report?.overallStatus === 'warn').length;
  const failFiles = items.filter(i => i.report?.overallStatus === 'fail').length;

  const progress = totalFiles > 0 ? ((doneFiles + errorFiles) / totalFiles) * 100 : 0;

  return (
    <div className="qc-batch-bar card">
      <div className="qc-batch-bar-top">
        <div className="qc-batch-stats">
          <div className="qc-batch-stat">
            <span className="qc-batch-stat-num">{totalFiles}</span>
            <span className="qc-batch-stat-label">Total</span>
          </div>
          <div className="qc-batch-stat">
            <span className="qc-batch-stat-num" style={{ color: 'var(--color-success)' }}>{passFiles}</span>
            <span className="qc-batch-stat-label">Pass</span>
          </div>
          <div className="qc-batch-stat">
            <span className="qc-batch-stat-num" style={{ color: 'var(--color-warning)' }}>{warnFiles}</span>
            <span className="qc-batch-stat-label">Warn</span>
          </div>
          <div className="qc-batch-stat">
            <span className="qc-batch-stat-num" style={{ color: 'var(--color-error)' }}>{failFiles}</span>
            <span className="qc-batch-stat-label">Fail</span>
          </div>
          {processingFiles > 0 && (
            <div className="qc-batch-stat">
              <span className="qc-batch-stat-num" style={{ color: 'var(--color-accent)' }}>{processingFiles}</span>
              <span className="qc-batch-stat-label">Running</span>
            </div>
          )}
        </div>
        <div className="qc-batch-actions">
          {pendingFiles > 0 && (
            <button
              className="qc-btn qc-btn-primary"
              onClick={isRunning ? onPause : onStart}
            >
              {isRunning ? (
                <><Pause style={{ width: 14, height: 14 }} /> Pause</>
              ) : (
                <><Play style={{ width: 14, height: 14 }} /> {doneFiles > 0 ? 'Resume' : 'Start QC'}</>
              )}
            </button>
          )}
          {doneFiles > 0 && (
            <>
              <button className="qc-btn qc-btn-secondary" onClick={onExportCSV}>
                <Download style={{ width: 13, height: 13 }} /> CSV
              </button>
              <button className="qc-btn qc-btn-secondary" onClick={onExportJSON}>
                <Download style={{ width: 13, height: 13 }} /> JSON
              </button>
            </>
          )}
          <button className="qc-btn qc-btn-ghost" onClick={onClear}>
            <Trash2 style={{ width: 13, height: 13 }} /> Clear
          </button>
        </div>
      </div>
      {totalFiles > 0 && (
        <div className="qc-batch-progress-track">
          <div
            className="qc-batch-progress-fill"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </div>
  );
}

// ===== MAIN PAGE =====

export default function EpsQualityControl() {
  const [platform, setPlatform] = useState<PlatformId>('vecteezy');
  const [files, setFiles] = useState<BatchFileItem[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const pauseRef = useRef(false);
  const runningRef = useRef(false);

  // Add files
  const handleAddFiles = useCallback((newFiles: File[]) => {
    setFiles(prev => {
      const remaining = 100 - prev.length;
      const toAdd = newFiles.slice(0, remaining);
      const newItems: BatchFileItem[] = toAdd.map(f => ({
        id: generateId(),
        file: f,
        status: 'pending',
        report: null,
        error: null,
      }));
      return [...prev, ...newItems];
    });
  }, []);

  // Remove a file
  const handleRemoveFile = useCallback((id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
  }, []);

  // Clear all
  const handleClear = useCallback(() => {
    pauseRef.current = true;
    setIsRunning(false);
    setFiles([]);
  }, []);

  // Process queue
  const processQueue = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    pauseRef.current = false;
    setIsRunning(true);

    while (true) {
      if (pauseRef.current) break;

      // Find next pending file
      let nextItem: BatchFileItem | undefined;
      setFiles(prev => {
        const idx = prev.findIndex(f => f.status === 'pending');
        if (idx >= 0) {
          nextItem = prev[idx];
          const updated = [...prev];
          updated[idx] = { ...updated[idx], status: 'processing' };
          return updated;
        }
        return prev;
      });

      // Wait a tick for state to settle
      await new Promise(r => setTimeout(r, 50));

      if (!nextItem) break;

      const itemId = nextItem.id;
      const file = nextItem.file;

      try {
        const report = await validateEpsFile(file, platform);
        setFiles(prev =>
          prev.map(f => f.id === itemId ? { ...f, status: 'done', report } : f)
        );
      } catch (err: any) {
        setFiles(prev =>
          prev.map(f => f.id === itemId ? { ...f, status: 'error', error: err?.message || 'Unknown error' } : f)
        );
      }

      // Small delay between files
      await new Promise(r => setTimeout(r, 100));
    }

    runningRef.current = false;
    setIsRunning(false);
  }, [platform]);

  // Pause
  const handlePause = useCallback(() => {
    pauseRef.current = true;
    setIsRunning(false);
  }, []);

  // Export handlers
  const handleExportCSV = useCallback(() => {
    const reports = files.filter(f => f.report).map(f => f.report!);
    if (reports.length === 0) return;
    const csv = exportReportAsCSV(reports);
    downloadCSV(csv, `eps-qc-report-${Date.now()}.csv`);
  }, [files]);

  const handleExportJSON = useCallback(() => {
    const reports = files.filter(f => f.report).map(f => f.report!);
    if (reports.length === 0) return;
    const json = exportReportAsJSON(reports);
    downloadJSON(json, `eps-qc-report-${Date.now()}.json`);
  }, [files]);

  return (
    <div className="qc-root">
      {/* Header */}
      <div className="qc-page-header">
        <div className="qc-page-title-row">
          <div className="qc-page-icon">
            <ShieldCheck style={{ width: 22, height: 22, color: '#fff' }} />
          </div>
          <div>
            <h1 className="qc-page-title">EPS Quality Control</h1>
            <p className="qc-page-subtitle">
              Validate .eps files against microstock platform requirements before uploading
            </p>
          </div>
        </div>
      </div>

      {/* Platform Selector */}
      <PlatformSelector selected={platform} onSelect={setPlatform} />

      {/* Main Content Area */}
      <div className="qc-main-layout">
        <div className="qc-main-content">
          {/* Drop Zone */}
          <DropZone
            onFiles={handleAddFiles}
            disabled={files.length >= 100}
            fileCount={files.length}
          />

          {/* Batch Summary */}
          {files.length > 0 && (
            <BatchSummary
              items={files}
              isRunning={isRunning}
              onStart={processQueue}
              onPause={handlePause}
              onClear={handleClear}
              onExportCSV={handleExportCSV}
              onExportJSON={handleExportJSON}
            />
          )}

          {/* File Reports */}
          {files.length > 0 && (
            <div className="qc-file-list">
              {files.map(item => (
                <FileReportCard
                  key={item.id}
                  item={item}
                  onRemove={() => handleRemoveFile(item.id)}
                />
              ))}
            </div>
          )}

          {/* Empty State */}
          {files.length === 0 && (
            <div className="qc-empty-state card">
              <ShieldCheck style={{ width: 40, height: 40, color: 'var(--color-text-muted)', opacity: 0.4 }} />
              <h3 className="qc-empty-title">No files to check</h3>
              <p className="qc-empty-text">
                Add EPS files above to start quality control validation. Up to 100 files can be processed in batch.
              </p>
            </div>
          )}
        </div>

        {/* Guidelines Sidebar */}
        <div className="qc-sidebar">
          <GuidelinesPanel platform={platform} />
        </div>
      </div>
    </div>
  );
}
