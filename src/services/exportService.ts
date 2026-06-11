import Papa from 'papaparse';
import type { Asset, Platform } from '@/types/metadata';

export function sanitizeKeywords(keywords: string[], platform: Platform): string {
  let processed = [...keywords];
  if (platform === 'Vecteezy') {
    const forbidden = ['vector', 'seamless', 'illustration'];
    processed = processed.filter(k => !forbidden.includes(k.toLowerCase()));
  }
  return processed.join(', ');
}

export function sanitizeTitle(title: string, platform: Platform): string {
  let processed = title.trim();
  if (platform === 'Adobe Stock') {
    if (!processed.endsWith('.')) processed += '.';
  }
  if (platform === 'Vecteezy') {
    processed = processed.replace(/:/g, '-');
  }
  return processed;
}

export function exportToCSV(assets: Asset[], platform: Platform) {
  const data: any[] = [];

  assets.forEach(asset => {
    if (!asset.metadata) return;
    const { metadata } = asset;
    const filename = asset.file.name;
    const title = sanitizeTitle(metadata.title, platform);
    const keywords = sanitizeKeywords(metadata.keywords, platform);

    switch (platform) {
      case 'Adobe Stock':
        data.push({ Filename: filename, Title: title, Keywords: keywords, Category: metadata.category || metadata.adobeCategoryId, Releases: '' });
        break;
      case 'Shutterstock':
        data.push({
          Filename: filename, Description: metadata.description, Keywords: keywords,
          Categories: [metadata.shutterstockCategory1, metadata.shutterstockCategory2].filter(Boolean).join(','),
          Editorial: metadata.isEditorial ? 'yes' : 'no',
          'Mature content': metadata.isMature ? 'yes' : 'no',
          Illustration: (metadata.isIllustration || ['eps', 'svg', 'ai'].includes(filename.split('.').pop()?.toLowerCase() || '')) ? 'yes' : 'no',
        });
        break;
      case '123RF':
        data.push({ oldfilename: filename, '123rf_filename': '', description: metadata.description, keywords: keywords, country: 'ID' });
        break;
      case 'Vecteezy':
        data.push({ Filename: filename, Title: title, Description: metadata.description, Keywords: keywords, License: 'pro', Id: '' });
        break;
      case 'Depositphotos':
        data.push({ Filename: filename, Title: title, Description: metadata.description, Keywords: keywords, Category: metadata.shutterstockCategory1, Nudity: 'no', Editorial: 'no' });
        break;
      case 'Miri Canvas':
        data.push({ fileName: filename, uniqueId: '', elementName: title, keywords: keywords, tier: 'Premium', contentType: metadata.isIllustration ? 'Illustration' : 'Photo' });
        break;
      case 'Freepik': {
        const ext = filename.split('.').pop()?.toLowerCase() || '';
        const isVector = ['eps', 'ai'].includes(ext);
        const freepikFilename = isVector ? filename.replace(/\.[^.]+$/, '.jpg') : filename;
        data.push({ 'File name': freepikFilename, Title: title, Keywords: keywords });
        break;
      }
    }
  });

  const quotes = platform === '123RF' || platform === 'Miri Canvas';
  const delimiter = platform === 'Freepik' ? ';' : ',';
  const csv = Papa.unparse(data, { quotes, header: true, delimiter });
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', `${platform.toLowerCase().replace(/ /g, '_')}_export.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Track export count
  const count = parseInt(localStorage.getItem('ms_total_exported') || '0');
  localStorage.setItem('ms_total_exported', (count + data.length).toString());
}
