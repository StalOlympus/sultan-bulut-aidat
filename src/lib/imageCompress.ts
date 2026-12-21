function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Görsel yüklenemedi.'));
    img.src = src;
  });
}

function fileToDataUrl(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Dosya okunamadı.'));
    reader.readAsDataURL(file);
  });
}

function canvasToCompressedDataUrl(
  canvas: HTMLCanvasElement,
  quality = 0.72
): { dataUrl: string; mimeType: string } {
  const webp = canvas.toDataURL('image/webp', quality);
  if (webp.startsWith('data:image/webp')) {
    return { dataUrl: webp, mimeType: 'image/webp' };
  }
  return {
    dataUrl: canvas.toDataURL('image/jpeg', quality),
    mimeType: 'image/jpeg',
  };
}

export async function compressImageFile(
  file: File | Blob,
  maxWidth = 1200,
  quality = 0.72
): Promise<{ dataUrl: string; mimeType: string; approxKB: number }> {
  const rawDataUrl = await fileToDataUrl(file);
  const img = await loadImage(rawDataUrl);

  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > maxWidth) {
    height = Math.round((height * maxWidth) / width);
    width = maxWidth;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Tarayıcı görsel sıkıştırma bağlamı oluşturulamadı.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  let result = canvasToCompressedDataUrl(canvas, quality);
  // Hedef ~180 KB altı için çok büyükse biraz daha küçült
  if (result.dataUrl.length > 260_000) {
    result = canvasToCompressedDataUrl(canvas, Math.max(0.48, quality - 0.2));
  }

  const approxKB = Math.max(1, Math.round((result.dataUrl.length * 0.75) / 1024));
  return { ...result, approxKB };
}

export async function renderPdfPageToDataUrl(
  pdfDoc: { getPage: (n: number) => Promise<any> },
  pageNumber = 1,
  scale = 1.6,
  quality = 0.72
): Promise<{ dataUrl: string; mimeType: string; approxKB: number }> {
  const page = await pdfDoc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('PDF önizleme oluşturulamadı.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;

  // Önizleme genişliğini en fazla 1100px ile sınırla
  let targetCanvas = canvas;
  if (canvas.width > 1100) {
    const ratio = 1100 / canvas.width;
    const resized = document.createElement('canvas');
    resized.width = 1100;
    resized.height = Math.max(1, Math.round(canvas.height * ratio));
    const rCtx = resized.getContext('2d');
    if (rCtx) {
      rCtx.fillStyle = '#FFFFFF';
      rCtx.fillRect(0, 0, resized.width, resized.height);
      rCtx.drawImage(canvas, 0, 0, resized.width, resized.height);
      targetCanvas = resized;
    }
  }

  const result = canvasToCompressedDataUrl(targetCanvas, quality);
  const approxKB = Math.max(1, Math.round((result.dataUrl.length * 0.75) / 1024));
  return { ...result, approxKB };
}

export function dataUrlToApproxKB(dataUrl: string): number {
  return Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
}
