export interface OptimizedImageResult {
  dataUrl: string;
  aspectRatio: number;
  width: number;
  height: number;
}

const MAX_DIMENSION = 1600;
const WEBP_QUALITY = 0.86;

export function optimizeImageFile(file: File): Promise<OptimizedImageResult> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('فایل انتخاب‌شده یک تصویر معتبر نیست.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('خطا در خواندن فایل تصویر.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('فرمت تصویر قابل پردازش نیست.'));
      img.onload = () => {
        const origW = img.naturalWidth || img.width || 800;
        const origH = img.naturalHeight || img.height || 800;

        let targetW = origW;
        let targetH = origH;

        if (origW > MAX_DIMENSION || origH > MAX_DIMENSION) {
          if (origW >= origH) {
            targetW = MAX_DIMENSION;
            targetH = Math.round((origH / origW) * MAX_DIMENSION);
          } else {
            targetH = MAX_DIMENSION;
            targetW = Math.round((origW / origH) * MAX_DIMENSION);
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('مرورگر امکان پردازش تصویر را ندارد.'));
          return;
        }

        ctx.drawImage(img, 0, 0, targetW, targetH);

        let dataUrl = canvas.toDataURL('image/webp', WEBP_QUALITY);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        }

        resolve({
          dataUrl,
          aspectRatio: Number((targetW / targetH).toFixed(4)),
          width: targetW,
          height: targetH,
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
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
