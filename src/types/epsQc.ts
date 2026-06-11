// ===== Platform Configuration =====

export type PlatformId = 'vecteezy' | 'freepik' | 'adobe_stock' | 'shutterstock' | 'istock' | 'generic';

export interface PlatformConfig {
  id: PlatformId;
  name: string;
  color: string;
  maxFileSizeMB: number;
  minMegapixels: number;
  maxMegapixels: number;
  requiredColorModes: string[];
  recommendedEpsVersion: string;
  notes: string[];
}

export const PLATFORM_CONFIGS: Record<PlatformId, PlatformConfig> = {
  vecteezy: {
    id: 'vecteezy',
    name: 'Vecteezy',
    color: '#00C4B4',
    maxFileSizeMB: 50,
    minMegapixels: 4,
    maxMegapixels: 25,
    requiredColorModes: ['RGB', 'CMYK'],
    recommendedEpsVersion: 'AI10',
    notes: [
      'EPS compatible with Adobe Illustrator 10',
      'All objects must be expanded',
      'Fonts must be outlined/expanded',
      'No Live Trace (unless high-quality scanned watercolor/ink)',
      'No linked images or placeholder photos',
      'Only one artboard per file',
      'All layers must be unlocked',
      'Layer names in English',
    ],
  },
  freepik: {
    id: 'freepik',
    name: 'Freepik',
    color: '#0B7DFF',
    maxFileSizeMB: 80,
    minMegapixels: 4,
    maxMegapixels: 25,
    requiredColorModes: ['RGB'],
    recommendedEpsVersion: 'CS6+',
    notes: [
      'EPS compatible with Adobe Illustrator CS6 or CC2017+',
      'File size between 0.5 MB and 80 MB',
      'RGB color mode required',
      'JPG preview required with exact same filename',
      'Layers organized, named in English, unlocked',
      'Fonts must be free for commercial use',
      'Live Trace allowed if thoroughly cleaned up',
      'Metadata (title, keywords) embedded in file',
    ],
  },
  adobe_stock: {
    id: 'adobe_stock',
    name: 'Adobe Stock',
    color: '#FF0000',
    maxFileSizeMB: 45,
    minMegapixels: 15,
    maxMegapixels: 65,
    requiredColorModes: ['RGB'],
    recommendedEpsVersion: 'AI10+',
    notes: [
      'Accepts AI, EPS, or SVG formats',
      'Recommended minimum 15 MP artboard',
      'Maximum 65 MP',
      'Artboard cropped to fit artwork',
      'Artboard offset at (0,0) upper-left corner',
      'Transparent background preferred',
      'RGB color mode',
    ],
  },
  shutterstock: {
    id: 'shutterstock',
    name: 'Shutterstock',
    color: '#EE2B24',
    maxFileSizeMB: 100,
    minMegapixels: 4,
    maxMegapixels: 25,
    requiredColorModes: ['RGB'],
    recommendedEpsVersion: 'AI8/AI10',
    notes: [
      'EPS compatible with Adobe Illustrator 8 or 10',
      'Bounding box between 4 and 25 MP',
      'Maximum file size 100 MB',
      'No raster images embedded',
      'All text converted to outlines',
      'No locked or hidden layers',
      'All paths must be closed',
      'All strokes/brushes expanded',
    ],
  },
  istock: {
    id: 'istock',
    name: 'iStock',
    color: '#000000',
    maxFileSizeMB: 50,
    minMegapixels: 4,
    maxMegapixels: 25,
    requiredColorModes: ['RGB'],
    recommendedEpsVersion: 'AI10',
    notes: [
      'EPS format',
      'Maximum 50 MB file size',
      'Strict quality control',
      'All artwork must be original',
      'Model/property releases for identifiable content',
    ],
  },
  generic: {
    id: 'generic',
    name: 'Generic',
    color: '#8B5CF6',
    maxFileSizeMB: 100,
    minMegapixels: 4,
    maxMegapixels: 25,
    requiredColorModes: ['RGB', 'CMYK'],
    recommendedEpsVersion: 'AI10',
    notes: [
      'General microstock standards',
      'EPS AI8/AI10 compatible',
      'No embedded raster images',
      'All fonts outlined',
      'All objects expanded',
      'Layers unlocked',
    ],
  },
};

// ===== EPS File Information =====

export interface BoundingBox {
  llx: number;
  lly: number;
  urx: number;
  ury: number;
}

export interface EpsFileInfo {
  fileName: string;
  fileSize: number;
  epsVersion: string | null;
  psAdobeVersion: string | null;
  boundingBox: BoundingBox | null;
  hiResBoundingBox: BoundingBox | null;
  artboardWidth: number;
  artboardHeight: number;
  artboardMegapixels: number;
  creator: string | null;
  title: string | null;
  creationDate: string | null;
  hasBinaryHeader: boolean;
  hasPreviewImage: boolean;
  colorMode: 'RGB' | 'CMYK' | 'Unknown';
  aiVersion: string | null;
}

// ===== QC Check Results =====

export type QcCheckCategory = 'format' | 'artboard' | 'content' | 'cleanup' | 'metadata';
export type QcCheckStatus = 'pass' | 'warn' | 'fail' | 'info';

export interface QcCheckResult {
  id: string;
  category: QcCheckCategory;
  name: string;
  description: string;
  status: QcCheckStatus;
  details: string;
  suggestion?: string;
}

export interface QcReport {
  file: EpsFileInfo;
  platform: PlatformId;
  checks: QcCheckResult[];
  passCount: number;
  warnCount: number;
  failCount: number;
  infoCount: number;
  overallStatus: 'pass' | 'warn' | 'fail';
  timestamp: Date;
}

// ===== Batch Processing =====

export type FileQcStatus = 'pending' | 'processing' | 'done' | 'error';

export interface BatchFileItem {
  id: string;
  file: File;
  status: FileQcStatus;
  report: QcReport | null;
  error: string | null;
}
