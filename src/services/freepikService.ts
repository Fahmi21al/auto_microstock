import JSZip from 'jszip';
import Papa from 'papaparse';
import type { FreepikCsvRow, FilePreviewPair, FreepikAsset } from '@/types/freepik';

/**
 * Auto-match EPS files with JPG files based on similar filenames.
 * Matches by comparing basenames (without extension).
 */
export function autoMatchFiles(epsFiles: File[], jpgFiles: File[]): FilePreviewPair[] {
  const pairs: FilePreviewPair[] = [];
  const usedJpgs = new Set<number>();

  for (const epsFile of epsFiles) {
    const epsBasename = getBasename(epsFile.name).toLowerCase();
    let bestMatch: File | null = null;
    let bestScore = 0;
    let bestIdx = -1;

    jpgFiles.forEach((jpgFile, idx) => {
      if (usedJpgs.has(idx)) return;
      const jpgBasename = getBasename(jpgFile.name).toLowerCase();

      // Exact match
      if (jpgBasename === epsBasename) {
        bestMatch = jpgFile;
        bestScore = 1;
        bestIdx = idx;
        return;
      }

      // Fuzzy match — check if one contains the other
      const similarity = calculateSimilarity(epsBasename, jpgBasename);
      if (similarity > bestScore && similarity >= 0.6) {
        bestMatch = jpgFile;
        bestScore = similarity;
        bestIdx = idx;
      }
    });

    if (bestMatch && bestIdx >= 0) {
      usedJpgs.add(bestIdx);
    }

    const matchedName = getBasename(epsFile.name);
    pairs.push({
      id: Math.random().toString(36).substring(7),
      epsFile,
      jpgFile: bestMatch,
      matchedName,
      status: bestMatch ? 'matched' : 'unmatched',
    });
  }

  return pairs;
}

/**
 * Generate a ZIP file containing JPG files renamed to match their EPS counterparts.
 */
export async function generateRenamedPreviewsZip(pairs: FilePreviewPair[]): Promise<Blob> {
  const zip = new JSZip();
  const matchedPairs = pairs.filter(p => p.status === 'matched' && p.jpgFile);

  for (const pair of matchedPairs) {
    if (!pair.jpgFile) continue;
    const newName = `${pair.matchedName}.jpg`;
    const arrayBuffer = await pair.jpgFile.arrayBuffer();
    zip.file(newName, arrayBuffer);
  }

  return zip.generateAsync({ type: 'blob' });
}

/**
 * Validate Freepik CSV data and return errors.
 */
export function validateFreepikAsset(asset: FreepikAsset): string[] {
  const errors: string[] = [];

  if (!asset.title.trim()) {
    errors.push('Title is required');
  }

  if (asset.keywords.length < 5) {
    errors.push(`Minimum 5 keywords required (currently ${asset.keywords.length})`);
  }

  if (asset.isAiGenerated && !asset.prompt.trim()) {
    errors.push('Prompt is required for AI-generated content');
  }

  if (asset.isAiGenerated && !asset.model.trim()) {
    errors.push('Model is required for AI-generated content');
  }

  return errors;
}

/**
 * Generate Freepik CSV content with semicolon delimiter.
 */
export function generateFreepikCsv(assets: FreepikAsset[]): string {
  const hasAiContent = assets.some(a => a.isAiGenerated);

  const data: FreepikCsvRow[] = assets.map(asset => {
    const ext = asset.file.name.split('.').pop()?.toLowerCase() || '';
    const isVector = ['eps', 'ai'].includes(ext);
    // For vectors, use .jpg extension in filename column
    const filename = isVector
      ? `${getBasename(asset.file.name)}.jpg`
      : asset.file.name;

    const row: FreepikCsvRow = {
      'File name': filename,
      Title: asset.title,
      Keywords: asset.keywords.join(','),
    };

    if (hasAiContent) {
      row.Prompt = asset.isAiGenerated ? asset.prompt : '';
      row.Model = asset.isAiGenerated ? asset.model : '';
    }

    return row;
  });

  // Use semicolon delimiter as required by Freepik
  return Papa.unparse(data, {
    delimiter: ';',
    header: true,
  });
}

/**
 * Download the CSV file.
 */
export function downloadFreepikCsv(assets: FreepikAsset[]) {
  const csv = generateFreepikCsv(assets);
  // Add BOM for UTF-8 to ensure Excel reads it correctly
  const bom = '\uFEFF';
  const blob = new Blob([bom + csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', 'freepik_export.csv');
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Download ZIP of renamed JPG files.
 */
export async function downloadRenamedZip(pairs: FilePreviewPair[]) {
  const blob = await generateRenamedPreviewsZip(pairs);
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', 'freepik_previews.zip');
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ─── Utility Functions ────────────────────────────────────────

function getBasename(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  return lastDot > 0 ? filename.substring(0, lastDot) : filename;
}

function calculateSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  const longer = a.length > b.length ? a : b;
  const shorter = a.length > b.length ? b : a;
  if (longer.length === 0) return 1;

  // Simple Levenshtein-based similarity
  const matrix: number[][] = [];
  for (let i = 0; i <= shorter.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= longer.length; j++) {
    matrix[0][j] = j;
  }
  for (let i = 1; i <= shorter.length; i++) {
    for (let j = 1; j <= longer.length; j++) {
      if (shorter[i - 1] === longer[j - 1]) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }

  return 1 - matrix[shorter.length][longer.length] / longer.length;
}
