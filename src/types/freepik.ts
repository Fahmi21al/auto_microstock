export interface FreepikCsvRow {
  'File name': string;
  Title: string;
  Keywords: string;
  Prompt?: string;
  Model?: string;
}

export interface FilePreviewPair {
  id: string;
  epsFile: File;
  jpgFile: File | null;
  matchedName: string;
  status: 'matched' | 'unmatched';
}

export interface FreepikAsset {
  id: string;
  file: File;
  previewUrl: string;
  fileName: string;
  title: string;
  keywords: string[];
  prompt: string;
  model: string;
  isAiGenerated: boolean;
  validationErrors: string[];
}
