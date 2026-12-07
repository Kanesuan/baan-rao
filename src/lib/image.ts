/** Shrink photos in the browser before upload so storage stays small and pages load fast.
 *  - fixes phone rotation (EXIF), optional centre square crop, caps the longest side
 *  - WebP where the browser can encode it, else JPEG; never returns something bigger than the original */
export async function compressImage(file: File, opts: { max: number; square?: boolean; quality?: number }): Promise<{ blob: Blob; type: string; ext: string }> {
  const q = opts.quality ?? 0.8;
  let src: ImageBitmap | HTMLImageElement;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions); }
  catch { src = await loadImg(file); }
  const w = src.width, h = src.height;
  let sx = 0, sy = 0, sw = w, sh = h;
  if (opts.square) { const s = Math.min(w, h); sx = (w - s) / 2; sy = (h - s) / 2; sw = sh = s; }
  const scale = Math.min(1, opts.max / Math.max(sw, sh));
  const cw = Math.round(sw * scale), ch = Math.round(sh * scale);
  const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch); // transparent PNGs → white, so JPEG has no black box
  ctx.drawImage(src as CanvasImageSource, sx, sy, sw, sh, 0, 0, cw, ch);
  if ('close' in src) src.close();
  const toBlob = (type: string) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, q));
  let blob = await toBlob('image/webp');
  if (!blob || blob.type !== 'image/webp') blob = await toBlob('image/jpeg');
  if (!blob) throw new Error('ย่อรูปไม่สำเร็จ ลองรูปอื่น');
  const type = blob.type || 'image/jpeg';
  // already small and in a web format? keep the original
  if (blob.size >= file.size && /^image\/(jpeg|webp|png)$/.test(file.type) && !opts.square && scale === 1) return { blob: file, type: file.type, ext: file.type.split('/')[1].replace('jpeg', 'jpg') };
  return { blob, type, ext: type === 'image/webp' ? 'webp' : 'jpg' };
}
function loadImg(file: File) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); res(img); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('เปิดรูปนี้ไม่ได้ ลองรูปแบบ JPG/PNG')); };
    img.src = url;
  });
}
export const fmtSize = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
