/**
 * Convert an uploaded File (PNG, JPG/JPEG, SVG, WebP) into a white-backed
 * Baseline JPEG data URL scaled cleanly inside (maxWidth x maxHeight) so it
 * renders identically in the React UI and in the pure-Python %PDF-1.4 XObject writer.
 */
export function fileToNormalizedJpegDataUrl(file, maxWidth = 360, maxHeight = 140) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No file selected'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file'));
      img.onload = () => {
        try {
          const w0 = img.naturalWidth || img.width || maxWidth;
          const h0 = img.naturalHeight || img.height || maxHeight;
          const scale = Math.min(maxWidth / Math.max(1, w0), maxHeight / Math.max(1, h0), 2);
          const w = Math.max(1, Math.round(w0 * scale));
          const h = Math.max(1, Math.round(h0 * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.92));
        } catch (err) {
          reject(err);
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
