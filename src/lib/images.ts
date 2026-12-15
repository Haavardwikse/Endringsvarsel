"use client";

/** Gjør bilder mindre før opplasting (raskere på dårlig dekning). Maks 1600 px, JPEG. */
export async function shrinkImage(file: File, max = 1600, quality = 0.8): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Ikke et bilde");
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file; // f.eks. HEIC som nettleseren ikke kan lese: last opp som det er
  const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * k);
  canvas.height = Math.round(bitmap.height * k);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((res) => canvas.toBlob((b) => res(b ?? file), "image/jpeg", quality));
}
