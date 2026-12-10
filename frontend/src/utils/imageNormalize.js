/**
 * High-resolution branding image normalizer and outer-whitespace trimmer.
 * Preserves sharp PNG quality (no thumbnail downscaling) and crops outer
 * transparent/white margins while preserving all interior pixels intact.
 */
export function canvasToTrimmedDataUrl(
  srcCanvas,
  {
    maxWidth = 1000,
    maxHeight = 420,
    trimWhitespace = true,
    format = 'png',
    paddingPx = 6,
  } = {},
) {
  const srcW = Math.max(1, srcCanvas.width);
  const srcH = Math.max(1, srcCanvas.height);
  const srcCtx = srcCanvas.getContext('2d');

  let cropX = 0;
  let cropY = 0;
  let cropW = srcW;
  let cropH = srcH;

  if (trimWhitespace && srcCtx) {
    try {
      const { data } = srcCtx.getImageData(0, 0, srcW, srcH);
      let minX = srcW;
      let minY = srcH;
      let maxX = -1;
      let maxY = -1;

      for (let y = 0; y < srcH; y += 1) {
        const rowOff = y * srcW * 4;
        for (let x = 0; x < srcW; x += 1) {
          const i = rowOff + x * 4;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a >= 16 && (r < 245 || g < 245 || b < 245)) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (maxX >= minX && maxY >= minY) {
        cropX = Math.max(0, minX - paddingPx);
        cropY = Math.max(0, minY - paddingPx);
        const right = Math.min(srcW, maxX + 1 + paddingPx);
        const bottom = Math.min(srcH, maxY + 1 + paddingPx);
        cropW = Math.max(1, right - cropX);
        cropH = Math.max(1, bottom - cropY);
      }
    } catch {
      // Fallback to uncropped bounds if image data cannot be read
    }
  }

  const downScale = Math.min(1, maxWidth / cropW, maxHeight / cropH);
  const outW = Math.max(1, Math.round(cropW * downScale));
  const outH = Math.max(1, Math.round(cropH * downScale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';

  if (format === 'jpeg') {
    outCtx.fillStyle = '#FFFFFF';
    outCtx.fillRect(0, 0, outW, outH);
    outCtx.drawImage(srcCanvas, cropX, cropY, cropW, cropH, 0, 0, outW, outH);
    return outCanvas.toDataURL('image/jpeg', 0.95);
  }

  outCtx.drawImage(srcCanvas, cropX, cropY, cropW, cropH, 0, 0, outW, outH);
  const pngUrl = outCanvas.toDataURL('image/png');
  if (pngUrl.length <= 350000) {
    return pngUrl;
  }

  // Fallback for very dense photo uploads: high-quality white-backed JPEG
  const jpgCanvas = document.createElement('canvas');
  jpgCanvas.width = outW;
  jpgCanvas.height = outH;
  const jpgCtx = jpgCanvas.getContext('2d');
  jpgCtx.imageSmoothingEnabled = true;
  jpgCtx.imageSmoothingQuality = 'high';
  jpgCtx.fillStyle = '#FFFFFF';
  jpgCtx.fillRect(0, 0, outW, outH);
  jpgCtx.drawImage(outCanvas, 0, 0);
  return jpgCanvas.toDataURL('image/jpeg', 0.95);
}

export function normalizeBrandingImageFile(file, options = {}) {
  const {
    maxWidth = 1000,
    maxHeight = 420,
    trimWhitespace = true,
    format = 'png',
    paddingPx = 6,
  } = options;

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
          const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name || '');
          const svgScale = isSvg && w0 < 800 ? 800 / Math.max(1, w0) : 1;
          const srcW = Math.max(1, Math.round(w0 * svgScale));
          const srcH = Math.max(1, Math.round(h0 * svgScale));

          const srcCanvas = document.createElement('canvas');
          srcCanvas.width = srcW;
          srcCanvas.height = srcH;
          const srcCtx = srcCanvas.getContext('2d');
          srcCtx.imageSmoothingEnabled = true;
          srcCtx.imageSmoothingQuality = 'high';
          srcCtx.drawImage(img, 0, 0, srcW, srcH);

          resolve(
            canvasToTrimmedDataUrl(srcCanvas, {
              maxWidth,
              maxHeight,
              trimWhitespace,
              format,
              paddingPx,
            }),
          );
        } catch (err) {
          reject(err);
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function fileToNormalizedJpegDataUrl(file, maxWidth = 800, maxHeight = 360) {
  return normalizeBrandingImageFile(file, {
    maxWidth: Math.max(maxWidth || 800, 800),
    maxHeight: Math.max(maxHeight || 360, 360),
    trimWhitespace: true,
    format: 'png',
  });
}
