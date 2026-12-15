/** Draws an image into a width×height WebP; crop fills the frame, otherwise it fits with a dark border. */
export async function resizeImage(file: File, width: number, height: number, crop: boolean): Promise<File> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image resizing is unavailable in this browser.');
    context.fillStyle = '#091428';
    context.fillRect(0, 0, width, height);
    const scale = crop
      ? Math.max(width / bitmap.width, height / bitmap.height)
      : Math.min(width / bitmap.width, height / bitmap.height);
    const drawWidth = bitmap.width * scale;
    const drawHeight = bitmap.height * scale;
    context.drawImage(bitmap, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      (value) => value ? resolve(value) : reject(new Error('Image resizing failed.')), 'image/webp', 0.9));
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}-${width}x${height}.webp`, { type: 'image/webp' });
  } finally { bitmap.close(); }
}
