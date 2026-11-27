export interface SampledRegionStyle {
  textColor: string;
  backgroundColor: string;
  backgroundGradientStart: string;
  backgroundGradientEnd: string;
  isGradientBackground: boolean;
  estimatedFontSize: number;
  estimatedFontWeight: number;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function colorDist(a: [number, number, number], b: [number, number, number]): number {
  return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
}

function averageRgb(pixels: [number, number, number][]): [number, number, number] {
  if (pixels.length === 0) return [255, 255, 255];
  let sr = 0, sg = 0, sb = 0;
  for (const p of pixels) {
    sr += p[0];
    sg += p[1];
    sb += p[2];
  }
  return [sr / pixels.length, sg / pixels.length, sb / pixels.length];
}

export async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export async function pickSinglePixelColor(
  imageSrc: string,
  cardWidth: number,
  cardHeight: number,
  cardX: number,
  cardY: number
): Promise<string> {
  const img = await loadImageElement(imageSrc);
  const canvas = document.createElement('canvas');
  canvas.width = cardWidth;
  canvas.height = cardHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '#0f172a';
  ctx.drawImage(img, 0, 0, cardWidth, cardHeight);

  const px = Math.max(0, Math.min(cardWidth - 1, Math.round(cardX)));
  const py = Math.max(0, Math.min(cardHeight - 1, Math.round(cardY)));
  const data = ctx.getImageData(px, py, 1, 1).data;
  return rgbToHex(data[0], data[1], data[2]);
}

/**
 * Samples a user-dragged rectangular region over existing text on a template image.
 * Estimates the exact ink color, background solid/gradient color, font size, and font weight.
 */
export async function sampleStyleFromTemplateRegion(
  imageSrc: string,
  cardWidth: number,
  cardHeight: number,
  rectX: number,
  rectY: number,
  rectW: number,
  rectH: number
): Promise<SampledRegionStyle> {
  const img = await loadImageElement(imageSrc);
  const canvas = document.createElement('canvas');
  canvas.width = cardWidth;
  canvas.height = cardHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      textColor: '#0f172a',
      backgroundColor: '#ffffff',
      backgroundGradientStart: '#ffffff',
      backgroundGradientEnd: '#f1f5f9',
      isGradientBackground: false,
      estimatedFontSize: 22,
      estimatedFontWeight: 600,
    };
  }

  ctx.drawImage(img, 0, 0, cardWidth, cardHeight);

  const sx = Math.max(0, Math.round(rectX));
  const sy = Math.max(0, Math.round(rectY));
  const sw = Math.max(8, Math.min(cardWidth - sx, Math.round(rectW)));
  const sh = Math.max(8, Math.min(cardHeight - sy, Math.round(rectH)));

  const imgData = ctx.getImageData(sx, sy, sw, sh).data;

  const borderPixels: [number, number, number][] = [];
  const topEdgePixels: [number, number, number][] = [];
  const bottomEdgePixels: [number, number, number][] = [];

  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const idx = (y * sw + x) * 4;
      const rgb: [number, number, number] = [imgData[idx], imgData[idx + 1], imgData[idx + 2]];
      const isEdge = x <= 1 || x >= sw - 2 || y <= 1 || y >= sh - 2;
      if (isEdge) borderPixels.push(rgb);
      if (y <= 2) topEdgePixels.push(rgb);
      if (y >= sh - 3) bottomEdgePixels.push(rgb);
    }
  }

  const bgAvg = averageRgb(borderPixels);
  const topAvg = averageRgb(topEdgePixels);
  const bottomAvg = averageRgb(bottomEdgePixels);
  const isGradientBackground = colorDist(topAvg, bottomAvg) > 12;

  // Find pixels with highest contrast relative to local row background
  const candidates: { rgb: [number, number, number]; dist: number; x: number; y: number }[] = [];
  for (let y = 0; y < sh; y++) {
    const t = sh > 1 ? y / (sh - 1) : 0;
    const localBg: [number, number, number] = [
      topAvg[0] + (bottomAvg[0] - topAvg[0]) * t,
      topAvg[1] + (bottomAvg[1] - topAvg[1]) * t,
      topAvg[2] + (bottomAvg[2] - topAvg[2]) * t,
    ];
    for (let x = 0; x < sw; x++) {
      const idx = (y * sw + x) * 4;
      const rgb: [number, number, number] = [imgData[idx], imgData[idx + 1], imgData[idx + 2]];
      const d = colorDist(rgb, localBg);
      candidates.push({ rgb, dist: d, x, y });
    }
  }

  candidates.sort((a, b) => b.dist - a.dist);
  const maxDist = candidates[0]?.dist ?? 0;

  let textRgb: [number, number, number] = [15, 23, 42];
  let estimatedFontSize = Math.max(12, Math.round(sh * 0.65));
  let estimatedFontWeight = 600;

  if (maxDist > 22) {
    // Take top 8% highest contrast ink core pixels to avoid anti-aliased edge washout
    const inkThreshold = Math.max(20, maxDist * 0.62);
    const inkPixels = candidates.filter((c) => c.dist >= inkThreshold);
    const coreCount = Math.max(1, Math.min(inkPixels.length, Math.ceil(inkPixels.length * 0.4)));
    textRgb = averageRgb(inkPixels.slice(0, coreCount).map((c) => c.rgb));

    // Measure vertical ink extent to estimate font size
    let minY = sh;
    let maxY = 0;
    let minX = sw;
    let maxX = 0;
    for (const p of inkPixels) {
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
    }
    const inkHeight = Math.max(8, maxY - minY + 1);
    const inkWidth = Math.max(8, maxX - minX + 1);
    // Cap height is roughly 0.72 of CSS fontSize
    estimatedFontSize = Math.max(10, Math.min(72, Math.round(inkHeight / 0.76)));

    // Estimate boldness from ink fill ratio within ink bounding box
    const inkDensity = inkPixels.length / (inkHeight * inkWidth);
    if (inkDensity > 0.36) estimatedFontWeight = 700;
    else if (inkDensity > 0.24) estimatedFontWeight = 600;
    else estimatedFontWeight = 400;
  }

  return {
    textColor: rgbToHex(textRgb[0], textRgb[1], textRgb[2]),
    backgroundColor: rgbToHex(bgAvg[0], bgAvg[1], bgAvg[2]),
    backgroundGradientStart: rgbToHex(topAvg[0], topAvg[1], topAvg[2]),
    backgroundGradientEnd: rgbToHex(bottomAvg[0], bottomAvg[1], bottomAvg[2]),
    isGradientBackground,
    estimatedFontSize,
    estimatedFontWeight,
  };
}

export async function extractPaletteFromImage(imageSrc: string, maxColors = 6): Promise<string[]> {
  try {
    const img = await loadImageElement(imageSrc);
    const w = 96;
    const h = 60;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;

    // Quantize into 24-level buckets and pick diverse prominent colors
    const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const qr = Math.round(r / 24) * 24;
      const qg = Math.round(g / 24) * 24;
      const qb = Math.round(b / 24) * 24;
      const key = `${qr},${qg},${qb}`;
      const prev = buckets.get(key);
      if (prev) {
        prev.r += r;
        prev.g += g;
        prev.b += b;
        prev.count += 1;
      } else {
        buckets.set(key, { r, g, b, count: 1 });
      }
    }

    const sorted = Array.from(buckets.values())
      .map((b) => ({
        rgb: [b.r / b.count, b.g / b.count, b.b / b.count] as [number, number, number],
        count: b.count,
      }))
      .sort((a, b) => b.count - a.count);

    const chosen: [number, number, number][] = [];
    for (const item of sorted) {
      const tooClose = chosen.some((c) => colorDist(c, item.rgb) < 42);
      if (!tooClose) {
        chosen.push(item.rgb);
        if (chosen.length >= maxColors) break;
      }
    }

    return chosen.map((c) => rgbToHex(c[0], c[1], c[2]));
  } catch {
    return [];
  }
}

export async function sampleSurroundingPatchStyle(
  imageSrc: string,
  cardWidth: number,
  cardHeight: number,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
): Promise<{
  backgroundColor: string;
  backgroundGradientStart: string;
  backgroundGradientEnd: string;
  isGradient: boolean;
}> {
  const img = await loadImageElement(imageSrc);
  const canvas = document.createElement('canvas');
  canvas.width = cardWidth;
  canvas.height = cardHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      backgroundColor: '#ffffff',
      backgroundGradientStart: '#ffffff',
      backgroundGradientEnd: '#f1f5f9',
      isGradient: false,
    };
  }
  ctx.drawImage(img, 0, 0, cardWidth, cardHeight);

  const sampleRow = (y: number) => {
    const clampedY = Math.max(0, Math.min(cardHeight - 1, Math.round(y)));
    const sx = Math.max(0, Math.round(boxX));
    const sw = Math.max(4, Math.min(cardWidth - sx, Math.round(boxW)));
    const d = ctx.getImageData(sx, clampedY, sw, 1).data;
    const pts: [number, number, number][] = [];
    for (let i = 0; i < d.length; i += 4) pts.push([d[i], d[i + 1], d[i + 2]]);
    return averageRgb(pts);
  };

  const top = sampleRow(boxY - 2);
  const bot = sampleRow(boxY + boxH + 2);
  const mid = averageRgb([top, bot]);
  return {
    backgroundColor: rgbToHex(mid[0], mid[1], mid[2]),
    backgroundGradientStart: rgbToHex(top[0], top[1], top[2]),
    backgroundGradientEnd: rgbToHex(bot[0], bot[1], bot[2]),
    isGradient: colorDist(top, bot) > 8,
  };
}
