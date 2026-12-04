import imageCompression from 'browser-image-compression';

/** Miniatura JPEG pequeña (≈480 px, < 60 KB) como data URL. La foto original no se guarda. */
export async function makeThumb(file: File): Promise<string> {
  const small = await imageCompression(file, {
    maxWidthOrHeight: 480,
    maxSizeMB: 0.06,
    fileType: 'image/jpeg',
    initialQuality: 0.72,
    useWebWorker: false, // el worker se descarga de un CDN: sin internet fallaría
  });
  return imageCompression.getDataUrlFromFile(small);
}
