import UTIF from 'utif';

/**
 * Robust EPS Preview Extractor
 * Handles:
 * 1. DOS EPS Binary Header (TIFF/WMF)
 * 2. Aggressive signature search for TIFF/JPEG
 * 3. Hex-encoded %%BeginPreview (PostScript)
 * 4. XMP embedded JPEG thumbnail (xmpGImg — highest quality)
 * 5. Adobe Illustrator %AI7_Thumbnail (256-color indexed + RLE)
 */
export async function extractEpsPreview(file: File): Promise<string | null> {
  try {
    const buffer = await file.arrayBuffer();
    const uint8 = new Uint8Array(buffer);
    const view = new DataView(buffer);

    // 1. DOS EPS Binary Header (0xC5D0D3C6)
    if (uint8.length > 30 && uint8[0] === 0xC5 && uint8[1] === 0xD0 && uint8[2] === 0xD3 && uint8[3] === 0xC6) {
      const tiffOffset = view.getUint32(20, true);
      const tiffLength = view.getUint32(24, true);

      if (tiffOffset > 0 && tiffLength > 0 && tiffOffset + tiffLength <= buffer.byteLength) {
        const tiffData = buffer.slice(tiffOffset, tiffOffset + tiffLength);
        const result = decodeTiff(tiffData);
        if (result) return result;
      }

      const wmfOffset = view.getUint32(12, true);
      const wmfLength = view.getUint32(16, true);
      if (wmfOffset > 0 && wmfLength > 0 && wmfOffset + wmfLength <= buffer.byteLength) {
        const wmfData = buffer.slice(wmfOffset, wmfOffset + wmfLength);
        const result = decodeTiff(wmfData);
        if (result) return result;
      }
    }

    // 2. Aggressive Signature Search (First 256KB)
    const searchLimit = Math.min(uint8.length, 256 * 1024);
    for (let i = 0; i < searchLimit - 4; i++) {
      if ((uint8[i] === 0x49 && uint8[i+1] === 0x49 && uint8[i+2] === 0x2A && uint8[i+3] === 0x00) ||
          (uint8[i] === 0x4D && uint8[i+1] === 0x4D && uint8[i+2] === 0x00 && uint8[i+3] === 0x2A)) {
        const tiffData = buffer.slice(i, i + 1024 * 1024);
        const result = decodeTiff(tiffData);
        if (result) return result;
      }
      
      if (uint8[i] === 0xFF && uint8[i+1] === 0xD8 && uint8[i+2] === 0xFF) {
        for (let j = i + 2; j < Math.min(uint8.length - 1, i + 1024 * 1024); j++) {
          if (uint8[j] === 0xFF && uint8[j+1] === 0xD9) {
            const jpegBuffer = buffer.slice(i, j + 2);
            return URL.createObjectURL(new Blob([jpegBuffer], { type: 'image/jpeg' }));
          }
        }
      }
    }

    // 3. Hex Preview (%%BeginPreview)
    const textSample = new TextDecoder().decode(uint8.slice(0, 128 * 1024));
    const previewMatch = textSample.match(/%%BeginPreview:\s+(\d+)\s+(\d+)\s+(\d+)/);
    if (previewMatch) {
      const width = parseInt(previewMatch[1]);
      const height = parseInt(previewMatch[2]);
      const depth = parseInt(previewMatch[3]);
      const startIdx = textSample.indexOf('%%BeginPreview');
      const endIdx = textSample.indexOf('%%EndPreview');
      
      if (startIdx !== -1 && endIdx !== -1) {
        const hex = textSample.substring(startIdx, endIdx)
          .split('\n')
          .filter(line => line.startsWith('%') && !line.includes(':'))
          .map(line => line.substring(1).replace(/[^0-9a-fA-F]/g, ''))
          .join('');
        if (hex) return renderHexPreview(hex, width, height, depth);
      }
    }

    // 4. XMP embedded JPEG thumbnail (highest quality — true-color JPEG)
    // XMP data is often located beyond 128KB, scan up to 512KB
    const xmpScanLimit = Math.min(uint8.length, 512 * 1024);
    const xmpText = new TextDecoder('ascii', { fatal: false }).decode(uint8.slice(0, xmpScanLimit));
    const xmpResult = await extractXmpThumbnail(xmpText);
    if (xmpResult) return xmpResult;

    // 5. Adobe Illustrator %AI7_Thumbnail (256-color indexed + RLE)
    const ai7Result = decodeAI7Thumbnail(textSample);
    if (ai7Result) return ai7Result;
  } catch (error) {
    console.error('EPS extraction error:', error);
  }

  return null;
}

function decodeTiff(buffer: ArrayBuffer): string | null {
  try {
    const ifds = UTIF.decode(buffer);
    if (ifds && ifds.length > 0) {
      const ifd = ifds[0];
      UTIF.decodeImage(buffer, ifd);
      const rgba = UTIF.toRGBA8(ifd);
      
      const canvas = document.createElement('canvas');
      canvas.width = ifd.width;
      canvas.height = ifd.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const imgData = ctx.createImageData(canvas.width, canvas.height);
        imgData.data.set(rgba);
        ctx.putImageData(imgData, 0, 0);
        return canvas.toDataURL('image/jpeg', 0.9);
      }
    }
  } catch (e) {
    // Silent fail
  }
  return null;
}

function renderHexPreview(hex: string, width: number, height: number, depth: number): string | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const imageData = ctx.createImageData(width, height);
    const hexMatches = hex.match(/.{1,2}/g);
    if (!hexMatches) return null;
    
    const bytes = new Uint8Array(hexMatches.map(byte => parseInt(byte, 16)));
    
    let byteIdx = 0;
    let bitIdx = 7;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        let val = 255;

        if (depth === 1) {
          const bit = (bytes[byteIdx] >> bitIdx) & 1;
          val = bit ? 0 : 255;
          imageData.data[idx] = val;
          imageData.data[idx + 1] = val;
          imageData.data[idx + 2] = val;
          bitIdx--;
          if (bitIdx < 0) { bitIdx = 7; byteIdx++; }
        } else if (depth === 8) {
          val = bytes[byteIdx++];
          imageData.data[idx] = val;
          imageData.data[idx + 1] = val;
          imageData.data[idx + 2] = val;
        } else if (depth === 24) {
          imageData.data[idx] = bytes[byteIdx++];
          imageData.data[idx + 1] = bytes[byteIdx++];
          imageData.data[idx + 2] = bytes[byteIdx++];
        }

        imageData.data[idx + 3] = 255;
      }
      if (depth === 1 && bitIdx !== 7) { bitIdx = 7; byteIdx++; }
    }

    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL();
  } catch (e) {
    return null;
  }
}

/**
 * Extract EPS preview from raw ArrayBuffer (for Web Worker usage)
 */
export function extractEpsPreviewFromBuffer(buffer: ArrayBuffer): string | null {
  try {
    const uint8 = new Uint8Array(buffer);
    const view = new DataView(buffer);

    if (uint8.length > 30 && uint8[0] === 0xC5 && uint8[1] === 0xD0 && uint8[2] === 0xD3 && uint8[3] === 0xC6) {
      const tiffOffset = view.getUint32(20, true);
      const tiffLength = view.getUint32(24, true);
      if (tiffOffset > 0 && tiffLength > 0 && tiffOffset + tiffLength <= buffer.byteLength) {
        const tiffData = buffer.slice(tiffOffset, tiffOffset + tiffLength);
        const result = decodeTiff(tiffData);
        if (result) return result;
      }
    }

    const searchLimit = Math.min(uint8.length, 256 * 1024);
    for (let i = 0; i < searchLimit - 4; i++) {
      if ((uint8[i] === 0x49 && uint8[i+1] === 0x49 && uint8[i+2] === 0x2A && uint8[i+3] === 0x00) ||
          (uint8[i] === 0x4D && uint8[i+1] === 0x4D && uint8[i+2] === 0x00 && uint8[i+3] === 0x2A)) {
        const tiffData = buffer.slice(i, i + 1024 * 1024);
        const result = decodeTiff(tiffData);
        if (result) return result;
      }
    }

    const textSample = new TextDecoder().decode(uint8.slice(0, 128 * 1024));
    const previewMatch = textSample.match(/%%BeginPreview:\s+(\d+)\s+(\d+)\s+(\d+)/);
    if (previewMatch) {
      const width = parseInt(previewMatch[1]);
      const height = parseInt(previewMatch[2]);
      const depth = parseInt(previewMatch[3]);
      const startIdx = textSample.indexOf('%%BeginPreview');
      const endIdx = textSample.indexOf('%%EndPreview');
      if (startIdx !== -1 && endIdx !== -1) {
        const hex = textSample.substring(startIdx, endIdx)
          .split('\n')
          .filter(line => line.startsWith('%') && !line.includes(':'))
          .map(line => line.substring(1).replace(/[^0-9a-fA-F]/g, ''))
          .join('');
        if (hex) return renderHexPreview(hex, width, height, depth);
      }
    }

    // 4. XMP embedded JPEG thumbnail (highest quality)
    const xmpScanLimit2 = Math.min(uint8.length, 512 * 1024);
    const xmpText2 = xmpScanLimit2 > textSample.length
      ? new TextDecoder().decode(uint8.slice(0, xmpScanLimit2))
      : textSample;
    const xmpResult2 = extractXmpThumbnailSync(xmpText2);
    if (xmpResult2) return xmpResult2;

    // 5. Adobe Illustrator %AI7_Thumbnail (256-color indexed + RLE)
    const ai7Result = decodeAI7Thumbnail(textSample);
    if (ai7Result) return ai7Result;
  } catch (e) {
    console.error('EPS buffer extraction error:', e);
  }
  return null;
}

/**
 * Decode Adobe Illustrator %AI7_Thumbnail.
 *
 * Format:
 *   %AI7_Thumbnail: <width> <height> <depth>
 *   %%BeginData: <length> Hex Bytes
 *   %<hexline>
 *   ...
 *   %%EndData
 *
 * The hex data contains:
 *   - 256-entry RGB palette (768 bytes = 1536 hex chars)
 *   - Optional "RLE" header (3 bytes: 0x52 0x4C 0x45)
 *   - RLE-compressed indexed pixel data (0xFD = run-length tag)
 */
function decodeAI7Thumbnail(text: string): string | null {
  try {
    // Match the AI7_Thumbnail header: width, height, depth
    const thumbMatch = text.match(/%AI7_Thumbnail:\s+(\d+)\s+(\d+)\s+(\d+)/);
    if (!thumbMatch) return null;

    const width = parseInt(thumbMatch[1]);
    const height = parseInt(thumbMatch[2]);
    // depth is always 8 (8-bit indexed color) for AI7_Thumbnail
    if (width <= 0 || height <= 0) return null;

    // Find data boundaries (%%BeginData after the thumbnail header)
    const thumbIdx = text.indexOf('%AI7_Thumbnail');
    const beginDataIdx = text.indexOf('%%BeginData:', thumbIdx);
    const endDataIdx = text.indexOf('%%EndData', beginDataIdx);
    if (beginDataIdx === -1 || endDataIdx === -1) return null;

    // Extract hex lines (lines starting with % but not %%)
    const dataSection = text.substring(beginDataIdx, endDataIdx);
    const hexLines = dataSection
      .split(/[\r\n]+/)
      .filter(line => line.startsWith('%') && !line.startsWith('%%'));
    const hex = hexLines.map(line => line.substring(1)).join('');
    if (hex.length < 1536) return null; // At minimum we need the palette

    // Parse 256-entry RGB palette (256 colors × 3 bytes = 768 bytes = 1536 hex chars)
    const PALETTE_HEX_LEN = 256 * 3 * 2; // 1536
    const palette: [number, number, number][] = [];
    for (let i = 0; i < PALETTE_HEX_LEN; i += 6) {
      palette.push([
        parseInt(hex.substr(i, 2), 16),
        parseInt(hex.substr(i + 2, 2), 16),
        parseInt(hex.substr(i + 4, 2), 16),
      ]);
    }

    // Parse pixel data bytes (after the palette)
    const pixelHex = hex.substring(PALETTE_HEX_LEN);
    const pixelBytes: number[] = [];
    for (let i = 0; i < pixelHex.length; i += 2) {
      pixelBytes.push(parseInt(pixelHex.substr(i, 2), 16));
    }
    if (pixelBytes.length === 0) return null;

    // Check for "RLE" header (0x52=R, 0x4C=L, 0x45=E)
    let startIdx = 0;
    if (
      pixelBytes.length >= 3 &&
      pixelBytes[0] === 0x52 &&
      pixelBytes[1] === 0x4C &&
      pixelBytes[2] === 0x45
    ) {
      startIdx = 3;
    }

    // RLE decode: 0xFD = run-length tag, followed by count, then value
    const totalPixels = width * height;
    const indices: number[] = [];
    let pi = startIdx;
    while (pi < pixelBytes.length && indices.length < totalPixels) {
      if (pixelBytes[pi] === 0xFD) {
        if (pi + 2 >= pixelBytes.length) break;
        const count = pixelBytes[pi + 1];
        const val = pixelBytes[pi + 2];
        for (let j = 0; j < count && indices.length < totalPixels; j++) {
          indices.push(val);
        }
        pi += 3;
      } else {
        indices.push(pixelBytes[pi]);
        pi++;
      }
    }

    if (indices.length < totalPixels) {
      console.warn(`AI7_Thumbnail: decoded ${indices.length} pixels, expected ${totalPixels}`);
      // Pad with white (palette index 255) if slightly short
      while (indices.length < totalPixels) indices.push(255);
    }

    // Render pixel data at native resolution first
    const nativeCanvas = document.createElement('canvas');
    nativeCanvas.width = width;
    nativeCanvas.height = height;
    const nativeCtx = nativeCanvas.getContext('2d');
    if (!nativeCtx) return null;

    const imageData = nativeCtx.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const pixelIdx = y * width + x;
        const colorIdx = indices[pixelIdx] ?? 255;
        const color = palette[colorIdx] ?? [255, 255, 255];
        const dataIdx = pixelIdx * 4;
        imageData.data[dataIdx] = color[0];
        imageData.data[dataIdx + 1] = color[1];
        imageData.data[dataIdx + 2] = color[2];
        imageData.data[dataIdx + 3] = 255;
      }
    }
    nativeCtx.putImageData(imageData, 0, 0);

    // Upscale to 512x512 for better AI vision model recognition
    // (native 128x128 is too small for accurate object identification)
    const UPSCALE = 512;
    const outW = Math.max(width, UPSCALE);
    const outH = Math.max(height, UPSCALE);
    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return nativeCanvas.toDataURL('image/jpeg', 0.9);

    // Use smooth (bilinear) interpolation for better upscaling
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.fillStyle = 'white';
    outCtx.fillRect(0, 0, outW, outH);
    outCtx.drawImage(nativeCanvas, 0, 0, outW, outH);
    return outCanvas.toDataURL('image/jpeg', 0.95);
  } catch (e) {
    console.error('AI7_Thumbnail decode error:', e);
    return null;
  }
}

/**
 * Extract JPEG thumbnail from XMP metadata (async version with upscaling).
 *
 * Adobe Illustrator embeds a true-color JPEG thumbnail in XMP metadata
 * under the xmpGImg namespace. This is typically 256x256 and much
 * higher quality than the AI7_Thumbnail (128x128, 256-color indexed).
 *
 * Format inside XMP:
 *   <xmpGImg:format>JPEG</xmpGImg:format>
 *   <xmpGImg:width>256</xmpGImg:width>
 *   <xmpGImg:height>256</xmpGImg:height>
 *   <xmpGImg:image>...base64 JPEG data (may contain &#xA; line breaks)...</xmpGImg:image>
 */
async function extractXmpThumbnail(text: string): Promise<string | null> {
  try {
    const imgMatch = text.match(/xmpGImg:image>([^<]+)/);
    if (!imgMatch) return null;

    // Clean the base64 data (remove XML entity line breaks and whitespace)
    const rawB64 = imgMatch[1]
      .replace(/&#xA;/g, '')
      .replace(/\s+/g, '');
    if (rawB64.length < 100) return null;

    // Determine format (default to JPEG)
    const formatMatch = text.match(/xmpGImg:format>([^<]+)/);
    const format = formatMatch?.[1]?.toLowerCase() || 'jpeg';
    const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';

    // Build data URL from the base64 content
    const dataUrl = `data:${mimeType};base64,${rawB64}`;

    // Upscale to 512x512 for better AI analysis
    return new Promise<string | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const TARGET = 512;
        let w = img.width, h = img.height;
        if (w < TARGET && h < TARGET) {
          const scale = TARGET / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(dataUrl); return; }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        // JPEG 0.95 — much smaller payload than PNG, fast API upload
        resolve(canvas.toDataURL('image/jpeg', 0.95));
      };
      img.onerror = () => resolve(dataUrl); // Fallback: use raw data URL
      img.src = dataUrl;
    });
  } catch (e) {
    console.error('XMP thumbnail extraction error:', e);
    return null;
  }
}

/**
 * Extract JPEG thumbnail from XMP metadata (sync version for buffer usage).
 * Returns the raw data URL without upscaling.
 */
function extractXmpThumbnailSync(text: string): string | null {
  try {
    const imgMatch = text.match(/xmpGImg:image>([^<]+)/);
    if (!imgMatch) return null;

    const rawB64 = imgMatch[1]
      .replace(/&#xA;/g, '')
      .replace(/\s+/g, '');
    if (rawB64.length < 100) return null;

    const formatMatch = text.match(/xmpGImg:format>([^<]+)/);
    const format = formatMatch?.[1]?.toLowerCase() || 'jpeg';
    const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';

    return `data:${mimeType};base64,${rawB64}`;
  } catch (e) {
    console.error('XMP thumbnail sync extraction error:', e);
    return null;
  }
}
