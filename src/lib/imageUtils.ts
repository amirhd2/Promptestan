import { ImageQualityPreset } from '../types';

export interface OptimizedImageResult {
  dataUrl: string;
  aspectRatio: number;
  width: number;
  height: number;
  originalBytes: number;
  optimizedBytes: number;
  didOptimize: boolean;
}

export interface QualityPresetConfig {
  id: ImageQualityPreset;
  label: string;
  maxDimension: number;
  quality: number;
  description: string;
}

export const IMAGE_QUALITY_PRESET_KEY = 'prompt_album_image_quality';

export const IMAGE_QUALITY_PRESETS: Record<ImageQualityPreset, QualityPresetConfig> = {
  compact: {
    id: 'compact',
    label: 'کم‌حجم',
    maxDimension: 1080,
    quality: 0.72,
    description: 'حداکثر ۱۰۸۰px · کیفیت ۷۲٪',
  },
  balanced: {
    id: 'balanced',
    label: 'متعادل',
    maxDimension: 1280,
    quality: 0.8,
    description: 'حداکثر ۱۲۸۰px · کیفیت ۸۰٪',
  },
  high: {
    id: 'high',
    label: 'کیفیت بالا',
    maxDimension: 1600,
    quality: 0.86,
    description: 'حداکثر ۱۶۰۰px · کیفیت ۸۶٪',
  },
};

export const IMAGE_QUALITY_PRESET_LIST: QualityPresetConfig[] = [
  IMAGE_QUALITY_PRESETS.compact,
  IMAGE_QUALITY_PRESETS.balanced,
  IMAGE_QUALITY_PRESETS.high,
];

export function loadImageQualityPreset(): ImageQualityPreset {
  if (typeof window === 'undefined') return 'balanced';
  try {
    const saved = localStorage.getItem(IMAGE_QUALITY_PRESET_KEY);
    if (saved === 'compact' || saved === 'balanced' || saved === 'high') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'balanced';
}

export function saveImageQualityPreset(preset: ImageQualityPreset): void {
  try {
    localStorage.setItem(IMAGE_QUALITY_PRESET_KEY, preset);
  } catch {
    // ignore storage errors
  }
}

export function isWebpDataUrl(src: string): boolean {
  return src.startsWith('data:image/webp');
}

export function estimateDataUrlBytes(src: string): number {
  if (!src || !src.startsWith('data:')) return 0;
  const commaIdx = src.indexOf(',');
  if (commaIdx === -1) return 0;
  const meta = src.slice(0, commaIdx);
  const data = src.slice(commaIdx + 1);
  if (meta.includes(';base64')) {
    const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
    return Math.max(0, Math.floor((data.length * 3) / 4) - padding);
  }
  return data.length;
}

export function formatBytesFa(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '۰ بایت';
  if (bytes < 1024) {
    return `${Math.round(bytes).toLocaleString('fa-IR')} بایت`;
  }
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} کیلوبایت`.replace(/\d/g, (d) =>
      '۰۱۲۳۴۵۶۷۸۹'[Number(d)],
    ).replace('.', '٫');
  }
  const mb = kb / 1024;
  return `${mb.toFixed(mb < 10 ? 2 : 1)} مگابایت`
    .replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])
    .replace('.', '٫');
}

export function calcSavingsPercent(beforeBytes: number, afterBytes: number): number {
  if (beforeBytes <= 0 || afterBytes >= beforeBytes) return 0;
  return Math.round(((beforeBytes - afterBytes) / beforeBytes) * 100);
}

function encodeImageElementToWebp(
  img: HTMLImageElement,
  preset: ImageQualityPreset,
): { dataUrl: string; aspectRatio: number; width: number; height: number } {
  const cfg = IMAGE_QUALITY_PRESETS[preset];
  const origW = img.naturalWidth || img.width || 800;
  const origH = img.naturalHeight || img.height || 800;

  let targetW = origW;
  let targetH = origH;

  if (origW > cfg.maxDimension || origH > cfg.maxDimension) {
    if (origW >= origH) {
      targetW = cfg.maxDimension;
      targetH = Math.round((origH / origW) * cfg.maxDimension);
    } else {
      targetH = cfg.maxDimension;
      targetW = Math.round((origW / origH) * cfg.maxDimension);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('مرورگر امکان پردازش تصویر را ندارد.');
  }

  ctx.drawImage(img, 0, 0, targetW, targetH);

  let dataUrl = canvas.toDataURL('image/webp', cfg.quality);
  if (!dataUrl.startsWith('data:image/webp')) {
    dataUrl = canvas.toDataURL('image/jpeg', Math.min(0.92, cfg.quality + 0.04));
  }

  return {
    dataUrl,
    aspectRatio: Number((targetW / targetH).toFixed(4)),
    width: targetW,
    height: targetH,
  };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => reject(new Error('فرمت تصویر قابل پردازش نیست.'));
    img.onload = () => resolve(img);
    img.src = src;
  });
}

export async function optimizeImageFile(
  file: File,
  preset: ImageQualityPreset = loadImageQualityPreset(),
): Promise<OptimizedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('فایل انتخاب‌شده یک تصویر معتبر نیست.');
  }

  const originalDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('خطا در خواندن فایل تصویر.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });

  const originalBytes = file.size || estimateDataUrlBytes(originalDataUrl);
  const img = await loadImageElement(originalDataUrl);
  const encoded = encodeImageElementToWebp(img, preset);
  const optimizedBytes = estimateDataUrlBytes(encoded.dataUrl);

  // If the original file is already smaller WebP within target dimensions, keep it untouched
  const origW = img.naturalWidth || img.width || encoded.width;
  const origH = img.naturalHeight || img.height || encoded.height;
  const cfg = IMAGE_QUALITY_PRESETS[preset];
  const withinBounds = origW <= cfg.maxDimension && origH <= cfg.maxDimension;

  if (isWebpDataUrl(originalDataUrl) && withinBounds && optimizedBytes >= originalBytes) {
    return {
      dataUrl: originalDataUrl,
      aspectRatio: Number((origW / origH).toFixed(4)),
      width: origW,
      height: origH,
      originalBytes,
      optimizedBytes: originalBytes,
      didOptimize: false,
    };
  }

  // Keep original if WebP encoding somehow inflated size on a non-WebP file
  if (optimizedBytes >= originalBytes && withinBounds) {
    return {
      dataUrl: originalDataUrl,
      aspectRatio: Number((origW / origH).toFixed(4)),
      width: origW,
      height: origH,
      originalBytes,
      optimizedBytes: originalBytes,
      didOptimize: false,
    };
  }

  return {
    dataUrl: encoded.dataUrl,
    aspectRatio: encoded.aspectRatio,
    width: encoded.width,
    height: encoded.height,
    originalBytes,
    optimizedBytes,
    didOptimize: true,
  };
}

export async function optimizeImageDataUrl(
  src: string,
  preset: ImageQualityPreset = loadImageQualityPreset(),
): Promise<OptimizedImageResult> {
  const sourceDataUrl = src.startsWith('data:') ? src : await urlToDataUrl(src);
  if (!sourceDataUrl.startsWith('data:')) {
    const aspectRatio = await measureImageAspectRatio(src);
    return {
      dataUrl: src,
      aspectRatio,
      width: 0,
      height: 0,
      originalBytes: 0,
      optimizedBytes: 0,
      didOptimize: false,
    };
  }

  const originalBytes = estimateDataUrlBytes(sourceDataUrl);
  const img = await loadImageElement(sourceDataUrl);
  const origW = img.naturalWidth || img.width || 800;
  const origH = img.naturalHeight || img.height || 800;
  const origAspect = Number((origW / origH).toFixed(4));
  const cfg = IMAGE_QUALITY_PRESETS[preset];
  const withinBounds = origW <= cfg.maxDimension && origH <= cfg.maxDimension;
  const alreadyWebp = isWebpDataUrl(sourceDataUrl);

  const encoded = encodeImageElementToWebp(img, preset);
  const optimizedBytes = estimateDataUrlBytes(encoded.dataUrl);

  // Guard against double-compressing already-optimal WebP images: require at least 5% savings
  const minRequiredSavings = alreadyWebp && withinBounds ? originalBytes * 0.95 : originalBytes;
  if (optimizedBytes >= minRequiredSavings) {
    return {
      dataUrl: sourceDataUrl,
      aspectRatio: origAspect,
      width: origW,
      height: origH,
      originalBytes,
      optimizedBytes: originalBytes,
      didOptimize: false,
    };
  }

  return {
    dataUrl: encoded.dataUrl,
    aspectRatio: encoded.aspectRatio,
    width: encoded.width,
    height: encoded.height,
    originalBytes,
    optimizedBytes,
    didOptimize: true,
  };
}

export async function urlToDataUrl(src: string): Promise<string> {
  if (src.startsWith('data:')) {
    return src;
  }

  try {
    const response = await fetch(src);
    if (!response.ok) return src;
    const blob = await response.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : src);
      reader.onerror = () => resolve(src);
      reader.readAsDataURL(blob);
    });
  } catch {
    return src;
  }
}

export function measureImageAspectRatio(src: string): Promise<number> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth && img.naturalHeight) {
        resolve(Number((img.naturalWidth / img.naturalHeight).toFixed(4)));
      } else {
        resolve(1);
      }
    };
    img.onerror = () => resolve(1);
    img.src = src;
  });
}
