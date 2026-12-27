/**
 * Compress and resize an image File to a compact Data URL before uploading to D1.
 * Prevents oversized multi-MB base64 payloads from exceeding Cloudflare D1's 50 MB
 * query response limit or crashing mobile WebViews.
 */
export interface CompressImageOptions {
  maxDim?: number;
  quality?: number;
  preserveTransparency?: boolean;
}

export async function compressImageFile(
  file: File,
  options: CompressImageOptions = {}
): Promise<string> {
  const { maxDim = 800, quality = 0.72, preserveTransparency = false } = options;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid or unsupported image file.'));
      img.onload = () => {
        let { width, height } = img;
        if (!width || !height) {
          reject(new Error('Image dimensions could not be read.'));
          return;
        }

        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.max(1, Math.round((height * maxDim) / width));
            width = maxDim;
          } else {
            width = Math.max(1, Math.round((width * maxDim) / height));
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas 2D context unavailable.'));
          return;
        }

        const usePng =
          preserveTransparency &&
          (file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/svg+xml');

        if (!usePng) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(img, 0, 0, width, height);

        const outMime = usePng ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(outMime, quality));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
