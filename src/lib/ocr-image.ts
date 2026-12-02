/**
 * Pra-pemrosesan gambar sebelum OCR (Tesseract).
 * Foto/screenshot tabel yang langsung di-OCR hasilnya buruk karena:
 *  - resolusi kecil, - garis tabel terbaca sebagai huruf, - latar berwarna / bayangan.
 * Solusi: perbesar -> grayscale -> threshold adaptif -> hapus garis tabel.
 *
 * Bagian "murni" (toGray, adaptiveInk, removeLongRuns) tidak memakai DOM
 * sehingga bisa dites di Node.
 */

export function toGray(rgba: Uint8ClampedArray, pixelCount: number): Uint8ClampedArray {
  const gray = new Uint8ClampedArray(pixelCount);
  for (let i = 0, j = 0; i < pixelCount; i++, j += 4) {
    const a = rgba[j + 3]! / 255;
    const v = (rgba[j]! * 299 + rgba[j + 1]! * 587 + rgba[j + 2]! * 114) / 1000;
    gray[i] = v * a + 255 * (1 - a); // piksel transparan dianggap putih
  }
  return gray;
}

/** Threshold adaptif (rata-rata lokal, integral image). Hasil: 1 = tinta, 0 = latar. */
export function adaptiveInk(
  gray: Uint8ClampedArray,
  w: number,
  h: number,
  windowSize: number,
  sensitivity = 0.12,
  absoluteMax = 200
): Uint8Array {
  const stride = w + 1;
  const integral = new Uint32Array(stride * (h + 1));
  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    for (let x = 0; x < w; x++) {
      rowSum += gray[y * w + x]!;
      integral[(y + 1) * stride + (x + 1)] = integral[y * stride + (x + 1)]! + rowSum;
    }
  }
  const half = Math.max(1, windowSize >> 1);
  const ink = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - half);
    const y1 = Math.min(h - 1, y + half);
    for (let x = 0; x < w; x++) {
      const v = gray[y * w + x]!;
      if (v >= absoluteMax) continue;
      const x0 = Math.max(0, x - half);
      const x1 = Math.min(w - 1, x + half);
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integral[(y1 + 1) * stride + (x1 + 1)]! -
        integral[y0 * stride + (x1 + 1)]! -
        integral[(y1 + 1) * stride + x0]! +
        integral[y0 * stride + x0]!;
      if (v < (sum / area) * (1 - sensitivity)) ink[y * w + x] = 1;
    }
  }
  return ink;
}

/** Hapus garis tabel: deretan piksel tinta yang sangat panjang (horizontal/vertikal). */
export function removeLongRuns(
  ink: Uint8Array,
  w: number,
  h: number,
  minHorizontal: number,
  minVertical: number,
  maxGap = 2
): void {
  const mask = new Uint8Array(w * h);

  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      if (!ink[y * w + x]) {
        x++;
        continue;
      }
      const start = x;
      let end = x;
      let gap = 0;
      while (x < w) {
        if (ink[y * w + x]) {
          end = x;
          gap = 0;
        } else if (++gap > maxGap) break;
        x++;
      }
      if (end - start + 1 >= minHorizontal) {
        for (let k = start; k <= end; k++) mask[y * w + k] = 1;
      }
    }
  }

  for (let x = 0; x < w; x++) {
    let y = 0;
    while (y < h) {
      if (!ink[y * w + x]) {
        y++;
        continue;
      }
      const start = y;
      let end = y;
      let gap = 0;
      while (y < h) {
        if (ink[y * w + x]) {
          end = y;
          gap = 0;
        } else if (++gap > maxGap) break;
        y++;
      }
      if (end - start + 1 >= minVertical) {
        for (let k = start; k <= end; k++) mask[k * w + x] = 1;
      }
    }
  }

  // hapus garis + 1 piksel di sekitarnya (sisa anti-alias)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          ink[yy * w + xx] = 0;
        }
      }
    }
  }
}

/** Seluruh langkah pada buffer RGBA -> buffer grayscale hitam-di-atas-putih (siap OCR). */
export function binarizeForOcr(
  rgba: Uint8ClampedArray,
  w: number,
  h: number
): Uint8ClampedArray {
  const gray = toGray(rgba, w * h);
  const windowSize = Math.max(25, Math.round(w / 16)) | 1;
  const ink = adaptiveInk(gray, w, h, windowSize);
  removeLongRuns(
    ink,
    w,
    h,
    Math.max(60, Math.round(w * 0.06)),
    Math.max(60, Math.round(h * 0.04))
  );
  const out = new Uint8ClampedArray(w * h);
  for (let i = 0; i < out.length; i++) out[i] = ink[i] ? 0 : 255;
  return out;
}

// ---------- bagian DOM (hanya jalan di browser) ----------

const TARGET_WIDTH = 2200;
const MAX_PIXELS = 10_000_000;
const PAD = 30;

async function loadBitmap(file: Blob): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file, {
        imageOrientation: "from-image",
      } as unknown as ImageBitmapOptions);
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch {
      // lanjut ke fallback <img>
    }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  await img.decode();
  return {
    source: img,
    width: img.naturalWidth,
    height: img.naturalHeight,
    close: () => URL.revokeObjectURL(url),
  };
}

/** Ubah foto/screenshot menjadi canvas hitam-putih yang bersih untuk Tesseract. */
export async function prepareImageForOcr(file: Blob): Promise<HTMLCanvasElement> {
  const bmp = await loadBitmap(file);
  try {
    let scale = Math.min(4, Math.max(0.5, TARGET_WIDTH / bmp.width));
    if (bmp.width * bmp.height * scale * scale > MAX_PIXELS) {
      scale = Math.sqrt(MAX_PIXELS / (bmp.width * bmp.height));
    }
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));

    const work = document.createElement("canvas");
    work.width = w;
    work.height = h;
    const ctx = work.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Canvas tidak tersedia");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp.source, 0, 0, w, h);

    const rgba = ctx.getImageData(0, 0, w, h).data;
    const bw = binarizeForOcr(rgba, w, h);

    const out = document.createElement("canvas");
    out.width = w + PAD * 2;
    out.height = h + PAD * 2;
    const octx = out.getContext("2d");
    if (!octx) throw new Error("Canvas tidak tersedia");
    octx.fillStyle = "#ffffff";
    octx.fillRect(0, 0, out.width, out.height);
    const img = octx.createImageData(w, h);
    for (let i = 0, j = 0; i < bw.length; i++, j += 4) {
      const v = bw[i]!;
      img.data[j] = v;
      img.data[j + 1] = v;
      img.data[j + 2] = v;
      img.data[j + 3] = 255;
    }
    octx.putImageData(img, PAD, PAD);
    return out;
  } finally {
    bmp.close();
  }
}