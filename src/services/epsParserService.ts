import type {
  EpsFileInfo,
  BoundingBox,
  QcCheckResult,
  QcReport,
  PlatformId,
} from '@/types/epsQc';
import { PLATFORM_CONFIGS } from '@/types/epsQc';

// ===== CONSTANTS =====

const MAX_TEXT_READ_BYTES = 10 * 1024 * 1024; // Read up to 10MB of text for analysis

// Standard PostScript fonts — these appear in EVERY EPS file as part of the
// PostScript prolog/boilerplate. They do NOT indicate unoutlined user text.
const STANDARD_PS_FONTS = new Set([
  'Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique',
  'Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique',
  'Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic',
  'Symbol', 'ZapfDingbats',
  // AI internal fonts
  'AdobePiStd', 'AdobeSansMM', 'AdobeSerifMM',
  // Common system fonts in PS prolog
  'Dialog', 'DialogInput', 'Monospaced', 'Serif', 'SansSerif',
]);

// ===== CORE FILE READERS =====

function readFileAsText(file: Blob, maxBytes?: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const slice = maxBytes ? file.slice(0, maxBytes) : file;
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsText(slice);
  });
}

function readFileAsArrayBuffer(file: Blob, maxBytes?: number): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const slice = maxBytes ? file.slice(0, maxBytes) : file;
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsArrayBuffer(slice);
  });
}

function parseBoundingBox(line: string): BoundingBox | null {
  const match = line.match(/(-?\d+\.?\d*)\s+(-?\d+\.?\d*)\s+(-?\d+\.?\d*)\s+(-?\d+\.?\d*)/);
  if (!match) return null;
  return {
    llx: parseFloat(match[1]),
    lly: parseFloat(match[2]),
    urx: parseFloat(match[3]),
    ury: parseFloat(match[4]),
  };
}

// ===== DOS BINARY EPS HEADER PARSER =====
// DOS EPS files wrap the PostScript content in a binary envelope.
// The first 30 bytes are a header with offsets to the PS data and preview images.
// Magic: C5 D0 D3 C6
// Bytes 4-7:  PS offset (little-endian uint32)
// Bytes 8-11: PS length
// Bytes 12-15: WMF preview offset
// Bytes 16-19: WMF preview length
// Bytes 20-23: TIFF preview offset
// Bytes 24-27: TIFF preview length

interface DosEpsHeader {
  hasBinaryHeader: boolean;
  psOffset: number;
  psLength: number;
  hasWmfPreview: boolean;
  hasTiffPreview: boolean;
}

function parseDosEpsHeader(buffer: ArrayBuffer): DosEpsHeader {
  const view = new DataView(buffer);

  // Check magic bytes: C5 D0 D3 C6
  if (buffer.byteLength < 30) {
    return { hasBinaryHeader: false, psOffset: 0, psLength: 0, hasWmfPreview: false, hasTiffPreview: false };
  }

  const magic = view.getUint32(0, false); // big-endian for comparison
  if (magic !== 0xC5D0D3C6) {
    return { hasBinaryHeader: false, psOffset: 0, psLength: 0, hasWmfPreview: false, hasTiffPreview: false };
  }

  // Read offsets (little-endian)
  const psOffset = view.getUint32(4, true);
  const psLength = view.getUint32(8, true);
  const wmfOffset = view.getUint32(12, true);
  const wmfLength = view.getUint32(16, true);
  const tiffOffset = view.getUint32(20, true);
  const tiffLength = view.getUint32(24, true);

  return {
    hasBinaryHeader: true,
    psOffset,
    psLength,
    hasWmfPreview: wmfOffset > 0 && wmfLength > 0,
    hasTiffPreview: tiffOffset > 0 && tiffLength > 0,
  };
}

// ===== SECTION SPLITTER =====
// Split EPS content into logical sections for smarter analysis

interface EpsSections {
  header: string;      // Everything before %%BeginProlog
  prolog: string;      // %%BeginProlog to %%EndProlog — procedure DEFINITIONS (ignore these!)
  setup: string;       // %%BeginSetup to %%EndSetup — font/resource setup
  pageContent: string; // The actual artwork — ONLY scan this for real issues
  fullContent: string; // The complete content
}

function splitEpsSections(content: string): EpsSections {
  const prologStart = content.indexOf('%%BeginProlog');
  const prologEnd = content.indexOf('%%EndProlog');
  const setupStart = content.indexOf('%%BeginSetup');
  const setupEnd = content.indexOf('%%EndSetup');
  const pageStart = content.indexOf('%%Page:');
  const trailerStart = content.indexOf('%%Trailer');

  // Header = everything before prolog
  const headerEnd = prologStart > 0 ? prologStart : (setupStart > 0 ? setupStart : Math.min(content.length, 2000));
  const header = content.substring(0, headerEnd);

  // Prolog = procedure definitions — these contain image/font operators as DEFINITIONS, not actual usage
  const prolog = (prologStart >= 0 && prologEnd >= 0)
    ? content.substring(prologStart, prologEnd + '%%EndProlog'.length)
    : '';

  // Setup = resource setup
  const setup = (setupStart >= 0 && setupEnd >= 0)
    ? content.substring(setupStart, setupEnd + '%%EndSetup'.length)
    : '';

  // Page content = the actual artwork between %%Page: ... %%Trailer
  const contentStart = pageStart >= 0 ? pageStart : (setupEnd >= 0 ? setupEnd + '%%EndSetup'.length : headerEnd);
  const contentEnd = trailerStart >= 0 ? trailerStart : content.length;
  const pageContent = content.substring(contentStart, contentEnd);

  return { header, prolog, setup, pageContent, fullContent: content };
}

// ===== MAIN PARSE FUNCTION =====

export async function parseEpsFile(file: File): Promise<EpsFileInfo> {
  // Read binary header first to detect DOS EPS format
  const headerBuffer = await readFileAsArrayBuffer(file, 30);
  const dosHeader = parseDosEpsHeader(headerBuffer);

  // For DOS EPS, we need to read the PS content starting from the offset
  let content: string;
  if (dosHeader.hasBinaryHeader && dosHeader.psOffset > 0) {
    // Read the PostScript portion from the correct offset
    const maxRead = Math.min(dosHeader.psLength, MAX_TEXT_READ_BYTES);
    const psSlice = file.slice(dosHeader.psOffset, dosHeader.psOffset + maxRead);
    content = await readFileAsText(psSlice);
  } else {
    content = await readFileAsText(file, MAX_TEXT_READ_BYTES);
  }

  const lines = content.split('\n');

  let epsVersion: string | null = null;
  let psAdobeVersion: string | null = null;
  let boundingBox: BoundingBox | null = null;
  let hiResBoundingBox: BoundingBox | null = null;
  let creator: string | null = null;
  let title: string | null = null;
  let creationDate: string | null = null;
  let hasPreviewImage = dosHeader.hasWmfPreview || dosHeader.hasTiffPreview;
  let colorMode: 'RGB' | 'CMYK' | 'Unknown' = 'Unknown';
  let aiVersion: string | null = null;

  // Parse DSC comments (first ~500 lines usually contain all headers)
  const headerLines = lines.slice(0, Math.min(lines.length, 500));

  for (const line of headerLines) {
    // EPS/PS-Adobe Version — now works even in DOS EPS because we read from PS offset
    if (line.includes('%!PS-Adobe')) {
      const psMatch = line.match(/%!PS-Adobe-(\d+\.?\d*)\s+EPSF-(\d+\.?\d*)/);
      if (psMatch) {
        psAdobeVersion = psMatch[1];
        epsVersion = psMatch[2];
      }
    }

    // BoundingBox
    if (line.startsWith('%%BoundingBox:') && !line.includes('(atend)')) {
      boundingBox = parseBoundingBox(line.replace('%%BoundingBox:', ''));
    }

    // HiResBoundingBox
    if (line.startsWith('%%HiResBoundingBox:') && !line.includes('(atend)')) {
      hiResBoundingBox = parseBoundingBox(line.replace('%%HiResBoundingBox:', ''));
    }

    // Creator
    if (line.startsWith('%%Creator:')) {
      creator = line.replace('%%Creator:', '').trim();
      const aiMatch = creator.match(/Adobe Illustrator.*?(\d+\.?\d*)/i);
      if (aiMatch) aiVersion = aiMatch[1];
    }

    // Title
    if (line.startsWith('%%Title:')) {
      title = line.replace('%%Title:', '').trim().replace(/^\(|\)$/g, '');
    }

    // Creation Date
    if (line.startsWith('%%CreationDate:')) {
      creationDate = line.replace('%%CreationDate:', '').trim().replace(/^\(|\)$/g, '');
    }

    // Preview image in PS content
    if (line.startsWith('%%BeginPreview:')) {
      hasPreviewImage = true;
    }

    // Color mode from DSC
    if (line.startsWith('%%DocumentProcessColors:')) {
      const colorLine = line.toLowerCase();
      if (colorLine.includes('cyan') || colorLine.includes('magenta')) colorMode = 'CMYK';
      // Note: RGB docs typically don't list process colors
    }

    // Color mode from AI metadata
    if (line.includes('%AI5_ArtSize') || line.includes('%AI3_ColorUsage')) {
      if (line.includes('CMYK')) colorMode = 'CMYK';
      else if (line.includes('RGB')) colorMode = 'RGB';
    }

    // AI Document Color Model
    if (line.includes('%AI5_NumLayers') || line.includes('%AI_ColorModel')) {
      if (line.includes('2')) colorMode = 'CMYK'; // AI uses 2 for CMYK
      else if (line.includes('1')) colorMode = 'RGB'; // AI uses 1 for RGB
    }
  }

  // Extended color mode detection
  if (colorMode === 'Unknown') {
    // Check the header and setup areas (not the full content to avoid false matches)
    const scanArea = content.substring(0, Math.min(content.length, 100000));
    // Look for AI color model definition
    const cmMatch = scanArea.match(/%%CMYKProcessColor/i);
    const rgbMatch = scanArea.match(/%%RGBProcessColor/i);
    if (cmMatch) colorMode = 'CMYK';
    else if (rgbMatch) colorMode = 'RGB';

    if (colorMode === 'Unknown') {
      // Use color operators but be smarter — check in page content area
      const setupAndPage = scanArea.substring(scanArea.indexOf('%%EndProlog') || 0);
      if (setupAndPage.includes('setcmykcolor') || setupAndPage.includes('/DeviceCMYK')) colorMode = 'CMYK';
      else if (setupAndPage.includes('setrgbcolor') || setupAndPage.includes('/DeviceRGB')) colorMode = 'RGB';
    }
  }

  // AI version from comments
  if (!aiVersion) {
    const aiVerMatch = content.match(/%AI(\d+)_/);
    if (aiVerMatch) aiVersion = aiVerMatch[1];
  }

  // Calculate artboard dimensions
  const bb = hiResBoundingBox || boundingBox;
  const artboardWidth = bb ? Math.abs(bb.urx - bb.llx) : 0;
  const artboardHeight = bb ? Math.abs(bb.ury - bb.lly) : 0;
  const artboardMegapixels = (artboardWidth * artboardHeight) / 1_000_000;

  return {
    fileName: file.name,
    fileSize: file.size,
    epsVersion,
    psAdobeVersion,
    boundingBox,
    hiResBoundingBox,
    artboardWidth,
    artboardHeight,
    artboardMegapixels,
    creator,
    title,
    creationDate,
    hasBinaryHeader: dosHeader.hasBinaryHeader,
    hasPreviewImage,
    colorMode,
    aiVersion,
  };
}

// ===== SMART DETECTION FUNCTIONS =====
// These functions now analyze ONLY the page/artwork content, skipping the
// prolog (procedure definitions) where operators like "image" are defined
// but not actually used to embed raster data.

export function detectRasterElements(sections: EpsSections): {
  found: boolean;
  indicators: string[];
  count: number;
  hasLargeDataBlocks: boolean;
  confidence: 'high' | 'medium' | 'low';
} {
  const found: string[] = [];
  let count = 0;
  let confidence: 'high' | 'medium' | 'low' = 'low';

  // ---- HIGH CONFIDENCE indicators (in page content, NOT prolog) ----
  const pageContent = sections.pageContent;

  // AI-specific raster markers — these are definitive
  if (pageContent.includes('%AI5_BeginRaster') || pageContent.includes('AIRasterImage')) {
    found.push('AI Raster Image');
    count += (pageContent.match(/%AI5_BeginRaster/gi) || []).length;
    confidence = 'high';
  }

  // XI is Illustrator's placed image operator — only flag if in page content
  const xiInPage = (pageContent.match(/\bXI\b/g) || []).length;
  if (xiInPage > 0) {
    // Check if XI is actually an image call (usually preceded by dimensions)
    // In prolog, XI is DEFINED. In page content, XI is USED.
    const xiContextRegex = /\d+\s+\d+\s+\d+\s+\d+\s+\d+\s+\d+\s+\d+\s+\d+\s+XI\b/g;
    const xiRealCalls = (pageContent.match(xiContextRegex) || []).length;
    if (xiRealCalls > 0) {
      found.push('Placed Image (XI)');
      count += xiRealCalls;
      confidence = 'high';
    }
  }

  // Check for embedded bitmap data blocks in page content
  // Real embedded images have large hex data blocks OUTSIDE the prolog
  const pageHexBlocks = (pageContent.match(/[0-9A-Fa-f]{200,}/g) || []);
  const hasLargeDataBlocks = pageHexBlocks.length > 0;
  if (hasLargeDataBlocks) {
    found.push('Embedded bitmap data');
    count += pageHexBlocks.length;
    confidence = confidence === 'high' ? 'high' : 'medium';
  }

  // BeginBinary/BeginData in page area
  if (pageContent.includes('%%BeginBinary') || pageContent.includes('%%BeginData')) {
    found.push('Binary data stream');
    count++;
    confidence = confidence === 'high' ? 'high' : 'medium';
  }

  // ---- MEDIUM CONFIDENCE: Real image calls in page content ----
  // Only match "image" operator when it appears to be an actual invocation, not a definition
  // An image invocation looks like: <data> <width> <height> <bits> [matrix] image
  const imageCallRegex = /\]\s*(?:false|true)\s+\d+\s+(?:image|colorimage|imagemask)\b/gi;
  const imageInvocations = (pageContent.match(imageCallRegex) || []).length;
  if (imageInvocations > 0) {
    found.push('Image operator invocation');
    count += imageInvocations;
    confidence = confidence === 'high' ? 'high' : 'medium';
  }

  // ---- IGNORE: Prolog definitions ----
  // We explicitly do NOT scan the prolog for these operators because every
  // AI EPS file defines them as procedures even when no raster content exists.

  return {
    found: found.length > 0,
    indicators: found,
    count,
    hasLargeDataBlocks,
    confidence,
  };
}

export function detectFontUsage(sections: EpsSections): {
  found: boolean;
  indicators: string[];
  likelyOutlined: boolean;
  fontNames: string[];
  userFonts: string[];
  systemFonts: string[];
  hasTextFrames: boolean;
} {
  const systemFonts: string[] = [];
  const userFonts: string[] = [];
  const indicators: string[] = [];

  // ---- Check for AI text frames in page content ----
  // These are the REAL indicator that the file contains live text
  const pageContent = sections.pageContent;
  const fullContent = sections.fullContent;

  // AI text frame markers
  const hasBeginText = pageContent.includes('%AI5_BeginText') || pageContent.includes('/AI5_BeginText');
  const hasTextFrame = /\bTp\b|\bTo\b/.test(pageContent); // AI text path/text object operators
  const hasTfOperator = /\bTf\b/.test(pageContent); // PostScript text font operator (in artwork)
  const hasTextFrames = hasBeginText || hasTextFrame;

  if (hasTextFrames) {
    indicators.push('AI Text Frame');
  }

  // ---- Extract all font names from the full file ----
  const allFontNames = new Set<string>();

  // Pattern: /FontName findfont
  const findfontRegex = /\/([A-Za-z][\w-]*)\s+findfont/gi;
  let match;
  while ((match = findfontRegex.exec(fullContent)) !== null) {
    allFontNames.add(match[1]);
  }

  // Pattern: /FontName from AI font definitions
  const fontNameRegex = /\/FontName\s*\/(\S+)/gi;
  while ((match = fontNameRegex.exec(fullContent)) !== null) {
    allFontNames.add(match[1]);
  }

  // ---- Classify fonts as system vs user ----
  for (const fontName of allFontNames) {
    if (STANDARD_PS_FONTS.has(fontName)) {
      systemFonts.push(fontName);
    } else {
      userFonts.push(fontName);
    }
  }

  // ---- Determine if text is outlined ----
  // If there are user fonts but NO text frames, they're likely just font definitions
  // in the prolog (which define procedures but don't mean active text exists)
  let likelyOutlined = false;
  if (!hasTextFrames && !hasTfOperator) {
    likelyOutlined = true; // No live text detected
  }

  // Check for explicit outline indicators
  if (fullContent.includes('CreateOutlines') || fullContent.includes('/PathText')) {
    likelyOutlined = true;
  }

  // ---- Final determination ----
  // Only flag as a problem if we find:
  // 1. Actual text frames in the artwork (not just font defs in prolog)
  // 2. OR user fonts that aren't standard PS fonts WITH text frame evidence
  const hasRealFontIssue = hasTextFrames || (userFonts.length > 0 && hasTfOperator);

  if (hasRealFontIssue) {
    if (userFonts.length > 0) indicators.push(`User fonts: ${userFonts.join(', ')}`);
    if (hasTextFrame) indicators.push('Text objects in artwork');
  }

  return {
    found: hasRealFontIssue,
    indicators,
    likelyOutlined,
    fontNames: [...userFonts, ...systemFonts],
    userFonts,
    systemFonts,
    hasTextFrames,
  };
}

export function detectLockedLayers(content: string): {
  hasLockedLayers: boolean;
  hasHiddenLayers: boolean;
  layerCount: number;
  lockedLayerNames: string[];
  hiddenLayerNames: string[];
} {
  const lockedLayerNames: string[] = [];
  const hiddenLayerNames: string[] = [];
  let hasLockedLayers = false;
  let hasHiddenLayers = false;

  // AI layer block format:
  // %AI5_BeginLayer
  // 1 1 1 1 0 0 <number> <layer_id> Lb
  // (<LayerName>) Ln
  // OR
  // Lb
  // (<LayerName>) /
  // Parameters after Lb: visible locked preview print dimmed hasSlice ...

  const layerBlockRegex = /%AI5_BeginLayer[\s\S]*?%AI5_EndLayer/gi;
  const layerBlocks = content.match(layerBlockRegex);
  const layerCount = layerBlocks ? layerBlocks.length : 0;

  if (layerBlocks) {
    for (const block of layerBlocks) {
      // Try to extract layer name
      const nameMatch = block.match(/Ln\s*$\s*\(([^)]*)\)/m) || block.match(/\(([^)]+)\)\s*Ln/);
      const layerName = nameMatch ? nameMatch[1] : 'Unnamed';

      // Extract the Lb line which contains layer parameters
      // Format: visible locked preview print ... Lb
      const lbMatch = block.match(/(\d+)\s+(\d+)\s+(\d+)\s+(\d+)[\s\d]*Lb/);
      if (lbMatch) {
        const visible = parseInt(lbMatch[1]);
        const locked = parseInt(lbMatch[2]);

        if (locked === 1) {
          hasLockedLayers = true;
          lockedLayerNames.push(layerName);
        }
        if (visible === 0) {
          hasHiddenLayers = true;
          hiddenLayerNames.push(layerName);
        }
      }
    }
  }

  return { hasLockedLayers, hasHiddenLayers, layerCount, lockedLayerNames, hiddenLayerNames };
}

export function analyzeComplexity(sections: EpsSections): {
  estimatedPathOps: number;
  estimatedAnchorPoints: number;
  isLikelyAutotrace: boolean;
  complexityLevel: 'low' | 'medium' | 'high' | 'extreme';
} {
  // Analyze page content only (skip prolog definitions)
  const pageContent = sections.pageContent;

  // Count path-defining operators
  const movetoCount = (pageContent.match(/\bmoveto\b/gi) || []).length;
  const linetoCount = (pageContent.match(/\blineto\b/gi) || []).length;
  const curvetoCount = (pageContent.match(/\bcurveto\b/gi) || []).length;

  const estimatedPathOps = movetoCount + linetoCount + curvetoCount;
  const estimatedAnchorPoints = estimatedPathOps;

  // Autotrace heuristic: very high point count with low moveto ratio
  const isLikelyAutotrace = estimatedAnchorPoints > 50000 || (curvetoCount > 10000 && movetoCount < 50);

  let complexityLevel: 'low' | 'medium' | 'high' | 'extreme' = 'low';
  if (estimatedAnchorPoints > 100000) complexityLevel = 'extreme';
  else if (estimatedAnchorPoints > 50000) complexityLevel = 'high';
  else if (estimatedAnchorPoints > 10000) complexityLevel = 'medium';

  return { estimatedPathOps, estimatedAnchorPoints, isLikelyAutotrace, complexityLevel };
}

// ===== VALIDATION ENGINE =====

export async function validateEpsFile(file: File, platform: PlatformId): Promise<QcReport> {
  const config = PLATFORM_CONFIGS[platform];
  const info = await parseEpsFile(file);

  // Read the content from the correct offset (same logic as parseEpsFile)
  const headerBuffer = await readFileAsArrayBuffer(file, 30);
  const dosHeader = parseDosEpsHeader(headerBuffer);
  let content: string;
  if (dosHeader.hasBinaryHeader && dosHeader.psOffset > 0) {
    const maxRead = Math.min(dosHeader.psLength, MAX_TEXT_READ_BYTES);
    const psSlice = file.slice(dosHeader.psOffset, dosHeader.psOffset + maxRead);
    content = await readFileAsText(psSlice);
  } else {
    content = await readFileAsText(file, MAX_TEXT_READ_BYTES);
  }

  // Split into logical sections for smarter analysis
  const sections = splitEpsSections(content);

  const checks: QcCheckResult[] = [];

  // --- FORMAT CHECKS ---

  // 1. EPS Header
  const hasDosEps = dosHeader.hasBinaryHeader;
  checks.push({
    id: 'format_header',
    category: 'format',
    name: 'EPS Header',
    description: 'File must have valid %!PS-Adobe EPSF header',
    status: info.epsVersion ? 'pass' : (hasDosEps ? 'pass' : 'fail'),
    details: info.epsVersion
      ? `Valid EPS header: PS-Adobe ${info.psAdobeVersion}, EPSF ${info.epsVersion}${hasDosEps ? ' (DOS Binary EPS format)' : ''}`
      : hasDosEps
        ? `DOS Binary EPS format detected (valid). PS content at offset ${dosHeader.psOffset}.`
        : 'No valid EPS header found. File may not be a valid EPS.',
    suggestion: (!info.epsVersion && !hasDosEps) ? 'Ensure the file is saved as EPS from Adobe Illustrator.' : undefined,
  });

  // 2. File Size
  const fileSizeMB = info.fileSize / (1024 * 1024);
  const sizeOk = fileSizeMB <= config.maxFileSizeMB;
  const minSizeOk = platform === 'freepik' ? fileSizeMB >= 0.5 : true;
  checks.push({
    id: 'format_filesize',
    category: 'format',
    name: 'File Size',
    description: `File size must be ≤ ${config.maxFileSizeMB} MB${platform === 'freepik' ? ' and ≥ 0.5 MB' : ''}`,
    status: sizeOk && minSizeOk ? 'pass' : 'fail',
    details: `File size: ${fileSizeMB.toFixed(2)} MB (limit: ${config.maxFileSizeMB} MB)`,
    suggestion: !sizeOk ? 'Reduce complexity or simplify paths to decrease file size.' : (!minSizeOk ? 'File is too small. Ensure it contains actual artwork.' : undefined),
  });

  // 3. Creator / Software
  checks.push({
    id: 'format_creator',
    category: 'format',
    name: 'Creator Software',
    description: 'File should be created with compatible software',
    status: info.creator ? (info.creator.toLowerCase().includes('illustrator') ? 'pass' : 'warn') : 'info',
    details: info.creator
      ? `Created with: ${info.creator}${info.aiVersion ? ` (AI ${info.aiVersion})` : ''}`
      : 'Creator information not found.',
    suggestion: info.creator && !info.creator.toLowerCase().includes('illustrator')
      ? 'Adobe Illustrator is recommended for best compatibility.'
      : undefined,
  });

  // 4. EPS Version Compatibility
  if (info.aiVersion) {
    const aiNum = parseFloat(info.aiVersion);
    const versionOk = platform === 'vecteezy' ? aiNum <= 10 : platform === 'shutterstock' ? aiNum <= 10 : true;
    checks.push({
      id: 'format_version',
      category: 'format',
      name: 'AI Version Compatibility',
      description: `EPS should be compatible with ${config.recommendedEpsVersion}`,
      status: versionOk ? 'pass' : 'warn',
      details: `Detected AI version: ${info.aiVersion}. Recommended: ${config.recommendedEpsVersion}`,
      suggestion: !versionOk ? `Save the file as ${config.recommendedEpsVersion} compatible EPS for this platform.` : undefined,
    });
  }

  // --- ARTBOARD CHECKS ---

  // 5. BoundingBox Presence
  checks.push({
    id: 'artboard_bbox',
    category: 'artboard',
    name: 'BoundingBox',
    description: 'EPS must have a valid %%BoundingBox',
    status: info.boundingBox ? 'pass' : 'fail',
    details: info.boundingBox
      ? `BoundingBox: ${info.boundingBox.llx} ${info.boundingBox.lly} ${info.boundingBox.urx} ${info.boundingBox.ury}`
      : 'No BoundingBox found. This will cause rejection.',
    suggestion: info.boundingBox ? undefined : 'Ensure artboard is properly set in Illustrator before exporting.',
  });

  // 6. Artboard Dimensions (Megapixels)
  if (info.boundingBox) {
    const mpOk = info.artboardMegapixels >= config.minMegapixels && info.artboardMegapixels <= config.maxMegapixels;
    const mpWarn = mpOk && info.artboardMegapixels < config.minMegapixels * 1.1;
    checks.push({
      id: 'artboard_size',
      category: 'artboard',
      name: 'Artboard Size',
      description: `Artboard should be ${config.minMegapixels}–${config.maxMegapixels} MP`,
      status: mpOk ? (mpWarn ? 'warn' : 'pass') : 'fail',
      details: `Dimensions: ${Math.round(info.artboardWidth)} × ${Math.round(info.artboardHeight)} px = ${info.artboardMegapixels.toFixed(2)} MP`,
      suggestion: !mpOk
        ? info.artboardMegapixels < config.minMegapixels
          ? `Artboard too small. Increase to at least ${config.minMegapixels} MP.`
          : `Artboard too large. Maximum is ${config.maxMegapixels} MP.`
        : undefined,
    });

    // 7. Artboard Offset (Adobe Stock specific)
    if (platform === 'adobe_stock' && info.boundingBox) {
      const offsetOk = info.boundingBox.llx === 0 && info.boundingBox.lly === 0;
      checks.push({
        id: 'artboard_offset',
        category: 'artboard',
        name: 'Artboard Offset',
        description: 'Artboard origin should be at (0, 0)',
        status: offsetOk ? 'pass' : 'warn',
        details: `Origin: (${info.boundingBox.llx}, ${info.boundingBox.lly})`,
        suggestion: !offsetOk ? 'Adobe Stock prefers artboard offset at (0,0). Adjust artboard position.' : undefined,
      });
    }
  }

  // --- CONTENT CHECKS ---

  // 8. Raster/Bitmap Detection (SMART — only scans page content, not prolog)
  const raster = detectRasterElements(sections);
  checks.push({
    id: 'content_raster',
    category: 'content',
    name: 'Embedded Raster/Bitmap',
    description: 'Vector files should not contain raster/bitmap elements',
    status: raster.found ? (raster.confidence === 'high' ? 'fail' : 'warn') : 'pass',
    details: raster.found
      ? `[${raster.confidence.toUpperCase()} confidence] ${raster.indicators.join(', ')} (${raster.count} occurrences)`
      : 'No raster/bitmap elements detected in artwork. ✓ Pure vector.',
    suggestion: raster.found
      ? raster.confidence === 'high'
        ? 'This file contains embedded raster images. Remove them and recreate as pure vector.'
        : 'Possible raster content detected. Double-check in Illustrator: Window > Links to see if any images are embedded.'
      : undefined,
  });

  // 9. Font Detection (SMART — ignores standard PS fonts, checks for actual text frames)
  const fonts = detectFontUsage(sections);
  const fontStatus: 'pass' | 'warn' | 'fail' = fonts.found
    ? (fonts.hasTextFrames && !fonts.likelyOutlined ? 'fail' : 'warn')
    : 'pass';
  checks.push({
    id: 'content_fonts',
    category: 'content',
    name: 'Font Usage',
    description: 'All text should be converted to outlines (paths)',
    status: fontStatus,
    details: fonts.found
      ? fonts.hasTextFrames
        ? `Live text frames detected.${fonts.userFonts.length > 0 ? ` User fonts: ${fonts.userFonts.join(', ')}.` : ''}${fonts.likelyOutlined ? ' Text may be outlined.' : ''}`
        : `Font references found but no live text frames detected.${fonts.userFonts.length > 0 ? ` User fonts in definitions: ${fonts.userFonts.join(', ')}.` : ''} These may be safe (defined but unused).`
      : `No active font usage detected. Text appears to be outlined. ✓${fonts.systemFonts.length > 0 ? ` (${fonts.systemFonts.length} standard PS fonts in prolog — normal)` : ''}`,
    suggestion: fontStatus === 'fail'
      ? 'Select all text and use Type > Create Outlines in Illustrator.'
      : fontStatus === 'warn'
        ? 'Font references detected. Verify in Illustrator that all text is outlined: Type > Find Font to check.'
        : undefined,
  });

  // 10. Locked Layers
  const layers = detectLockedLayers(content);
  if (layers.layerCount > 0) {
    checks.push({
      id: 'content_locked',
      category: 'content',
      name: 'Locked Layers',
      description: 'All layers should be unlocked',
      status: layers.hasLockedLayers ? 'fail' : 'pass',
      details: layers.hasLockedLayers
        ? `Locked layers: ${layers.lockedLayerNames.join(', ')}. Total layers: ${layers.layerCount}`
        : `${layers.layerCount} layers found, all unlocked. ✓`,
      suggestion: layers.hasLockedLayers ? 'Unlock all layers before saving: Object > Unlock All.' : undefined,
    });

    // 11. Hidden Layers
    checks.push({
      id: 'content_hidden',
      category: 'content',
      name: 'Hidden Layers',
      description: 'Remove or make all hidden layers visible',
      status: layers.hasHiddenLayers ? 'warn' : 'pass',
      details: layers.hasHiddenLayers
        ? `Hidden layers: ${layers.hiddenLayerNames.join(', ')}. These may contain unwanted objects.`
        : 'No hidden layers detected. ✓',
      suggestion: layers.hasHiddenLayers ? 'Delete all hidden layers and objects before export.' : undefined,
    });
  }

  // --- CLEANUP CHECKS ---

  // 12. Complexity / Autotrace (analyzes page content only)
  const complexity = analyzeComplexity(sections);
  checks.push({
    id: 'cleanup_complexity',
    category: 'cleanup',
    name: 'Path Complexity',
    description: 'File complexity should be reasonable (avoid autotrace)',
    status: complexity.isLikelyAutotrace ? 'warn' : (complexity.complexityLevel === 'extreme' ? 'warn' : 'pass'),
    details: `Estimated anchor points (artwork): ~${complexity.estimatedAnchorPoints.toLocaleString()}. Complexity: ${complexity.complexityLevel.toUpperCase()}${complexity.isLikelyAutotrace ? ' ⚠️ Likely auto-traced' : ''}`,
    suggestion: complexity.isLikelyAutotrace
      ? 'Auto-traced vectors are often rejected. Simplify paths or recreate manually.'
      : (complexity.complexityLevel === 'extreme'
        ? 'Very high complexity. Consider simplifying paths for better usability.'
        : undefined),
  });

  // --- METADATA CHECKS ---

  // 13. Color Mode
  checks.push({
    id: 'metadata_colormode',
    category: 'metadata',
    name: 'Color Mode',
    description: `Color mode should be: ${config.requiredColorModes.join(' or ')}`,
    status: info.colorMode === 'Unknown'
      ? 'info'
      : config.requiredColorModes.includes(info.colorMode) ? 'pass' : 'warn',
    details: info.colorMode !== 'Unknown'
      ? `Detected color mode: ${info.colorMode}`
      : 'Could not determine color mode from file analysis. Verify in Illustrator: File > Document Color Mode.',
    suggestion: info.colorMode !== 'Unknown' && !config.requiredColorModes.includes(info.colorMode)
      ? `Convert to ${config.requiredColorModes[0]} color mode in Illustrator: File > Document Color Mode.`
      : undefined,
  });

  // 14. Preview Image
  checks.push({
    id: 'metadata_preview',
    category: 'metadata',
    name: 'Preview Image',
    description: 'EPS file should contain a preview image',
    status: info.hasPreviewImage ? 'pass' : 'info',
    details: info.hasPreviewImage
      ? `Preview image detected${dosHeader.hasTiffPreview ? ' (TIFF format)' : ''}${dosHeader.hasWmfPreview ? ' (WMF format)' : ''}.`
      : 'No embedded preview image. Most platforms generate their own preview from the uploaded JPEG.',
  });

  // 15. Title
  checks.push({
    id: 'metadata_title',
    category: 'metadata',
    name: 'Title Metadata',
    description: 'File should have a descriptive title',
    status: info.title ? 'pass' : 'info',
    details: info.title
      ? `Title: "${info.title}"`
      : 'No title metadata found. You can add this through the upload portal.',
  });

  // ===== Calculate Summary =====
  const passCount = checks.filter(c => c.status === 'pass').length;
  const warnCount = checks.filter(c => c.status === 'warn').length;
  const failCount = checks.filter(c => c.status === 'fail').length;
  const infoCount = checks.filter(c => c.status === 'info').length;

  const overallStatus: 'pass' | 'warn' | 'fail' =
    failCount > 0 ? 'fail' : warnCount > 0 ? 'warn' : 'pass';

  return {
    file: info,
    platform,
    checks,
    passCount,
    warnCount,
    failCount,
    infoCount,
    overallStatus,
    timestamp: new Date(),
  };
}

// ===== EXPORT REPORT =====

export function exportReportAsCSV(reports: QcReport[]): string {
  const headers = [
    'File Name',
    'Platform',
    'Overall Status',
    'File Size (MB)',
    'Artboard (MP)',
    'Dimensions',
    'EPS Version',
    'Color Mode',
    'Creator',
    'Pass',
    'Warn',
    'Fail',
    'Info',
    'Check Details',
  ];

  const rows = reports.map(r => {
    const detailStr = r.checks
      .filter(c => c.status !== 'pass')
      .map(c => `[${c.status.toUpperCase()}] ${c.name}: ${c.details}`)
      .join(' | ');

    return [
      r.file.fileName,
      PLATFORM_CONFIGS[r.platform].name,
      r.overallStatus.toUpperCase(),
      (r.file.fileSize / (1024 * 1024)).toFixed(2),
      r.file.artboardMegapixels.toFixed(2),
      `${Math.round(r.file.artboardWidth)}x${Math.round(r.file.artboardHeight)}`,
      r.file.epsVersion || 'N/A',
      r.file.colorMode,
      r.file.creator || 'N/A',
      r.passCount.toString(),
      r.warnCount.toString(),
      r.failCount.toString(),
      r.infoCount.toString(),
      detailStr || 'All checks passed',
    ];
  });

  const csvContent = [
    headers.join(','),
    ...rows.map(row => row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(',')),
  ].join('\n');

  return csvContent;
}

export function downloadCSV(csv: string, filename: string) {
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportReportAsJSON(reports: QcReport[]): string {
  return JSON.stringify(reports, null, 2);
}

export function downloadJSON(json: string, filename: string) {
  const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
