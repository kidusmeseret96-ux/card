import QRCode from 'qrcode';
import {
  CANONICAL_CARD_HEIGHT,
  CANONICAL_CARD_WIDTH,
  CardSide,
  DEFAULT_PRINT_FINISH,
  IdRecord,
  IdTemplate,
  PrintFinishConfig,
  SheetConfig,
  TemplateBox,
  TextStyle,
} from '../types/idStudio';
import { drawBarcodeToCanvas } from './barcodeGenerator';

const imageCache = new Map<string, HTMLImageElement>();
const qrCache = new Map<string, HTMLCanvasElement>();

export async function getCachedImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  const cached = imageCache.get(src);
  if (cached && cached.complete && cached.naturalWidth > 0) return cached;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function getCachedQrCanvas(value: string, fgColor: string, bgColor: string): Promise<HTMLCanvasElement> {
  const key = `${value}__${fgColor}__${bgColor}`;
  const existing = qrCache.get(key);
  if (existing) return existing;

  const c = document.createElement('canvas');
  await QRCode.toCanvas(c, value || 'FAYDA-ID', {
    width: 320,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: fgColor || '#000000',
      light: bgColor === 'transparent' ? '#00000000' : bgColor || '#ffffff',
    },
  });
  qrCache.set(key, c);
  return c;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function applyTextTransform(text: string, transform: TextStyle['textTransform']): string {
  if (!text) return '';
  switch (transform) {
    case 'uppercase':
      return text.toUpperCase();
    case 'lowercase':
      return text.toLowerCase();
    case 'capitalize':
      return text.replace(/\b\w/g, (ch) => ch.toUpperCase());
    default:
      return text;
  }
}

function makeLinearGradient(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  angleDeg: number,
  startColor: string,
  endColor: string
): CanvasGradient {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const halfLen = (Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad))) / 2;
  const dx = Math.cos(rad) * halfLen;
  const dy = Math.sin(rad) * halfLen;
  const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  grad.addColorStop(0, startColor);
  grad.addColorStop(1, endColor);
  return grad;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  multiline: boolean,
  letterSpacing: number
): string[] {
  const measure = (s: string) => {
    const base = ctx.measureText(s).width;
    return letterSpacing ? base + Math.max(0, s.length - 1) * letterSpacing : base;
  };

  if (!multiline) {
    return text.split('\n');
  }

  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let currentLine = '';

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (measure(testLine) <= maxWidth || !currentLine) {
        currentLine = testLine;
      } else {
        lines.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) lines.push(currentLine);
  }

  return lines;
}

function drawTextWithSpacing(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  letterSpacing: number,
  mode: 'fill' | 'stroke'
) {
  if (!letterSpacing || Math.abs(letterSpacing) < 0.05) {
    if (mode === 'fill') ctx.fillText(text, x, y);
    else ctx.strokeText(text, x, y);
    return;
  }

  let cursor = x;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (mode === 'fill') ctx.fillText(ch, cursor, y);
    else ctx.strokeText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + letterSpacing;
  }
}

function drawTextBox(
  ctx: CanvasRenderingContext2D,
  box: TemplateBox,
  rawText: string
) {
  const s = box.textStyle;
  const text = applyTextTransform(rawText, s.textTransform);
  const bgFit = s.backgroundFit ?? 'box';
  const bgPadX = s.backgroundPadX ?? (bgFit === 'text' ? 4 : 0);
  const bgPadY = s.backgroundPadY ?? (bgFit === 'text' ? 2 : 0);

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, s.opacity));

  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  if (s.rotation) {
    ctx.translate(cx, cy);
    ctx.rotate((s.rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }

  const innerX = box.x + s.paddingX;
  const innerY = box.y + s.paddingY;
  const innerW = Math.max(4, box.width - s.paddingX * 2);
  const innerH = Math.max(4, box.height - s.paddingY * 2);

  let fontSize = s.fontSize;
  const buildFont = (sz: number) =>
    `${s.italic ? 'italic ' : ''}${s.fontWeight} ${sz}px ${s.fontFamily}`;

  let lines: string[] = [];
  let lineAdvance = fontSize * s.lineHeight;
  let totalTextHeight = 0;
  let startY = innerY + fontSize * 0.85;
  let lineMetas: { line: string; lineWidth: number; lineX: number; lineY: number }[] = [];

  if (text) {
    ctx.font = buildFont(fontSize);
    lines = wrapTextLines(ctx, text, innerW, s.multiline, s.letterSpacing);

    if (s.autoShrink) {
      const measureLine = (l: string) =>
        ctx.measureText(l).width +
        (s.letterSpacing ? Math.max(0, l.length - 1) * s.letterSpacing : 0);

      while (fontSize > 8) {
        ctx.font = buildFont(fontSize);
        lines = wrapTextLines(ctx, text, innerW, s.multiline, s.letterSpacing);
        const maxLineW = Math.max(...lines.map(measureLine), 0);
        const totalH = lines.length * fontSize * s.lineHeight;
        if (maxLineW <= innerW + 1 && totalH <= innerH + 2) break;
        fontSize -= 1;
      }
    }

    ctx.font = buildFont(fontSize);
    lineAdvance = fontSize * s.lineHeight;
    totalTextHeight = lines.length * lineAdvance;

    startY = innerY + fontSize * 0.85;
    if (s.verticalAlign === 'middle') {
      startY = innerY + (innerH - totalTextHeight) / 2 + fontSize * 0.85;
    } else if (s.verticalAlign === 'bottom') {
      startY = innerY + innerH - totalTextHeight + fontSize * 0.85;
    }

    lineMetas = lines.map((line, i) => {
      const lineWidth =
        ctx.measureText(line).width +
        (s.letterSpacing ? Math.max(0, line.length - 1) * s.letterSpacing : 0);
      let lineX = innerX;
      if (s.textAlign === 'center') lineX = innerX + (innerW - lineWidth) / 2;
      else if (s.textAlign === 'right') lineX = innerX + innerW - lineWidth;
      const lineY = startY + i * lineAdvance;
      return { line, lineWidth, lineX, lineY };
    });
  }

  // Resolve background & border rectangle (Full Box vs Hug Letters)
  let bgX = box.x - bgPadX;
  let bgY = box.y - bgPadY;
  let bgW = Math.max(2, box.width + bgPadX * 2);
  let bgH = Math.max(2, box.height + bgPadY * 2);
  let shouldDrawBgRect = true;

  if (bgFit === 'text') {
    const nonEmpty = lineMetas.filter((m) => m.line.length > 0 && m.lineWidth > 0);
    if (nonEmpty.length === 0) {
      shouldDrawBgRect = false;
    } else {
      const minX = Math.min(...nonEmpty.map((m) => m.lineX));
      const maxX = Math.max(...nonEmpty.map((m) => m.lineX + m.lineWidth));
      const topY = startY - fontSize * 0.82;
      const bottomY = startY + (lines.length - 1) * lineAdvance + fontSize * 0.2;
      bgX = minX - bgPadX;
      bgY = topY - bgPadY;
      bgW = Math.max(2, maxX - minX + bgPadX * 2);
      bgH = Math.max(2, bottomY - topY + bgPadY * 2);
    }
  }

  // Background fill
  if (shouldDrawBgRect && s.backgroundMode !== 'none') {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, s.opacity * s.backgroundOpacity));
    drawRoundedRectPath(ctx, bgX, bgY, bgW, bgH, s.borderRadius);
    if (s.backgroundMode === 'solid') {
      ctx.fillStyle = s.backgroundColor;
    } else {
      ctx.fillStyle = makeLinearGradient(
        ctx,
        bgX,
        bgY,
        bgW,
        bgH,
        s.backgroundGradientAngle,
        s.backgroundGradientStart,
        s.backgroundGradientEnd
      );
    }
    ctx.fill();
    ctx.restore();
  }

  // Border
  if (shouldDrawBgRect && s.borderWidth > 0) {
    drawRoundedRectPath(ctx, bgX, bgY, bgW, bgH, s.borderRadius);
    ctx.lineWidth = s.borderWidth;
    ctx.strokeStyle = s.borderColor;
    ctx.stroke();
  }

  if (!text) {
    ctx.restore();
    return;
  }

  // Clip text to box bounds only when explicitly requested
  ctx.save();
  if (s.clipToBox) {
    drawRoundedRectPath(ctx, box.x, box.y, box.width, box.height, s.borderRadius);
    ctx.clip();
  }

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  (ctx as unknown as { textRendering?: string }).textRendering = 'geometricPrecision';

  const actualMaxX =
    lineMetas.length > 0
      ? Math.max(innerX + innerW, ...lineMetas.map((m) => m.lineX + m.lineWidth))
      : innerX + innerW;

  const fillStyle = s.useTextGradient
    ? makeLinearGradient(
        ctx,
        innerX,
        innerY,
        Math.max(innerW, actualMaxX - innerX),
        innerH,
        s.textGradientAngle,
        s.textGradientStart,
        s.textGradientEnd
      )
    : s.color;

  for (const { line, lineWidth, lineX, lineY } of lineMetas) {
    const rx = !s.rotation ? Math.round(lineX) : lineX;
    const ry = !s.rotation ? Math.round(lineY) : lineY;

    if (s.shadowEnabled) {
      ctx.save();
      ctx.shadowColor = s.shadowColor;
      ctx.shadowBlur = s.shadowBlur;
      ctx.shadowOffsetX = s.shadowOffsetX;
      ctx.shadowOffsetY = s.shadowOffsetY;
      ctx.fillStyle = fillStyle;
      drawTextWithSpacing(ctx, line, rx, ry, s.letterSpacing, 'fill');
      ctx.restore();
    }

    if (s.strokeEnabled && s.strokeWidth > 0) {
      ctx.save();
      ctx.lineWidth = s.strokeWidth;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = s.strokeColor;
      drawTextWithSpacing(ctx, line, rx, ry, s.letterSpacing, 'stroke');
      ctx.restore();
    }

    ctx.fillStyle = fillStyle;
    drawTextWithSpacing(ctx, line, rx, ry, s.letterSpacing, 'fill');

    if (s.underline && line.length > 0) {
      ctx.save();
      ctx.strokeStyle = fillStyle;
      ctx.lineWidth = Math.max(1, fontSize * 0.06);
      ctx.beginPath();
      ctx.moveTo(rx, ry + fontSize * 0.12);
      ctx.lineTo(rx + lineWidth, ry + fontSize * 0.12);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
  ctx.restore();
}

async function drawImageBox(
  ctx: CanvasRenderingContext2D,
  box: TemplateBox,
  imageSrc: string
) {
  const s = box.imageStyle;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, s.opacity));

  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  if (s.rotation) {
    ctx.translate(cx, cy);
    ctx.rotate((s.rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }

  if (s.backgroundColor && s.backgroundColor !== 'transparent') {
    drawRoundedRectPath(ctx, box.x, box.y, box.width, box.height, s.borderRadius);
    ctx.fillStyle = s.backgroundColor;
    ctx.fill();
  }

  if (imageSrc) {
    const img = await getCachedImage(imageSrc);
    if (img) {
      ctx.save();
      drawRoundedRectPath(ctx, box.x, box.y, box.width, box.height, s.borderRadius);
      ctx.clip();

      const filterParts: string[] = [];
      if (s.grayscale) filterParts.push('grayscale(100%)');
      if (s.brightness !== 100) filterParts.push(`brightness(${s.brightness}%)`);
      if (s.contrast !== 100) filterParts.push(`contrast(${s.contrast}%)`);
      if (filterParts.length > 0) {
        ctx.filter = filterParts.join(' ');
      }

      const iw = img.naturalWidth;
      const ih = img.naturalHeight;

      if (s.objectFit === 'fill') {
        ctx.drawImage(img, box.x, box.y, box.width, box.height);
      } else {
        const scale =
          s.objectFit === 'cover'
            ? Math.max(box.width / iw, box.height / ih)
            : Math.min(box.width / iw, box.height / ih);
        const drawW = iw * scale;
        const drawH = ih * scale;
        const dx = box.x + (box.width - drawW) / 2;
        const dy = box.y + (box.height - drawH) / 2;
        ctx.drawImage(img, dx, dy, drawW, drawH);
      }
      ctx.restore();
    }
  }

  if (s.borderWidth > 0) {
    drawRoundedRectPath(ctx, box.x, box.y, box.width, box.height, s.borderRadius);
    ctx.lineWidth = s.borderWidth;
    ctx.strokeStyle = s.borderColor;
    ctx.stroke();
  }

  ctx.restore();
}

export async function renderCardSideToCanvas(
  ctx: CanvasRenderingContext2D,
  template: IdTemplate,
  side: CardSide,
  record: IdRecord | null,
  options?: {
    offsetX?: number;
    offsetY?: number;
    targetWidth?: number;
    targetHeight?: number;
    cornerRadius?: number;
    usePlaceholders?: boolean;
  }
): Promise<void> {
  const ox = options?.offsetX ?? 0;
  const oy = options?.offsetY ?? 0;
  const targetW = options?.targetWidth ?? CANONICAL_CARD_WIDTH;
  const targetH = options?.targetHeight ?? CANONICAL_CARD_HEIGHT;
  const cornerRadius = options?.cornerRadius ?? template.cardCornerRadius;
  const usePlaceholders = options?.usePlaceholders ?? false;

  const scaleX = targetW / CANONICAL_CARD_WIDTH;
  const scaleY = targetH / CANONICAL_CARD_HEIGHT;

  ctx.save();
  ctx.translate(ox, oy);
  drawRoundedRectPath(ctx, 0, 0, targetW, targetH, cornerRadius);
  ctx.clip();

  ctx.scale(scaleX, scaleY);

  // Card background base
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, CANONICAL_CARD_WIDTH, CANONICAL_CARD_HEIGHT);

  const bgSrc = side === 'front' ? template.frontImage : template.backImage;
  if (bgSrc) {
    const bgImg = await getCachedImage(bgSrc);
    if (bgImg) {
      ctx.drawImage(bgImg, 0, 0, CANONICAL_CARD_WIDTH, CANONICAL_CARD_HEIGHT);
    }
  }

  const sideBoxes = template.boxes
    .filter((b) => b.side === side)
    .sort((a, b) => a.zIndex - b.zIndex);

  for (const box of sideBoxes) {
    const val = record?.values[box.fieldName];
    if (box.kind === 'patch') {
      drawTextBox(ctx, box, '');
    } else if (box.kind === 'text') {
      const display = val !== undefined && val !== '' ? val : usePlaceholders ? box.placeholder : '';
      drawTextBox(ctx, box, display);
    } else if (box.kind === 'image') {
      const imgSrc = val || '';
      await drawImageBox(ctx, box, imgSrc);
    } else if (box.kind === 'qrcode') {
      if (val && val.startsWith('data:image/')) {
        await drawImageBox(ctx, box, val);
      } else {
        const qrText = val || (usePlaceholders ? box.placeholder || box.fieldName : '');
        if (qrText) {
          const qrCanvas = await getCachedQrCanvas(
            qrText,
            box.textStyle.color || '#000000',
            box.imageStyle.backgroundColor || '#ffffff'
          );
          ctx.save();
          drawRoundedRectPath(ctx, box.x, box.y, box.width, box.height, box.imageStyle.borderRadius);
          ctx.clip();
          ctx.drawImage(qrCanvas, box.x, box.y, box.width, box.height);
          ctx.restore();
        }
      }
    } else if (box.kind === 'barcode') {
      if (val && val.startsWith('data:image/')) {
        await drawImageBox(ctx, box, val);
      } else {
        const codeText = val || (usePlaceholders ? box.placeholder || '123456789012' : '');
        if (codeText) {
          ctx.save();
          drawRoundedRectPath(ctx, box.x, box.y, box.width, box.height, box.imageStyle.borderRadius);
          ctx.clip();
          drawBarcodeToCanvas(
            ctx,
            codeText,
            box.x,
            box.y,
            box.width,
            box.height,
            box.textStyle.color || '#000000',
            box.imageStyle.backgroundColor || 'transparent'
          );
          ctx.restore();
        }
      }
    }
  }

  ctx.restore();
}

let measureCanvas: HTMLCanvasElement | null = null;

export function checkTextBoxOverflow(box: TemplateBox, rawText: string): boolean {
  if (!rawText || box.kind !== 'text') return false;
  if (typeof document === 'undefined') return false;
  if (!measureCanvas) measureCanvas = document.createElement('canvas');
  const ctx = measureCanvas.getContext('2d');
  if (!ctx) return false;

  const s = box.textStyle;
  const text = applyTextTransform(rawText, s.textTransform);
  const innerW = Math.max(4, box.width - s.paddingX * 2);
  const innerH = Math.max(4, box.height - s.paddingY * 2);
  const testSize = s.autoShrink ? Math.min(s.fontSize, 11) : s.fontSize;

  ctx.font = `${s.italic ? 'italic ' : ''}${s.fontWeight} ${testSize}px ${s.fontFamily}`;
  const lines = wrapTextLines(ctx, text, innerW, s.multiline, s.letterSpacing);
  const maxLineW = Math.max(
    ...lines.map(
      (l) =>
        ctx.measureText(l).width +
        (s.letterSpacing ? Math.max(0, l.length - 1) * s.letterSpacing : 0)
    ),
    0
  );
  const totalH = lines.length * testSize * s.lineHeight;
  if (!s.clipToBox && !s.multiline) {
    return box.x + s.paddingX + maxLineW > CANONICAL_CARD_WIDTH - 12;
  }
  return maxLineW > innerW + 2 || totalH > innerH + 2;
}

function applyFinishToCardCanvas(
  sourceCanvas: HTMLCanvasElement,
  finish: PrintFinishConfig,
  cornerRadius: number
): HTMLCanvasElement {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;

  const needsColorFilter =
    finish.contrast !== 100 ||
    finish.brightness !== 100 ||
    finish.saturation !== 100 ||
    Boolean(finish.grayscale);

  let workingCanvas = sourceCanvas;

  if (needsColorFilter) {
    const filtered = document.createElement('canvas');
    filtered.width = w;
    filtered.height = h;
    const fctx = filtered.getContext('2d');
    if (fctx) {
      const parts: string[] = [];
      if (finish.grayscale) parts.push('grayscale(100%)');
      if (finish.brightness !== 100) parts.push(`brightness(${finish.brightness}%)`);
      if (finish.contrast !== 100) parts.push(`contrast(${finish.contrast}%)`);
      if (finish.saturation !== 100) parts.push(`saturate(${finish.saturation}%)`);
      fctx.filter = parts.join(' ');
      fctx.drawImage(sourceCanvas, 0, 0);
      workingCanvas = filtered;
    }
  }

  const wctx = workingCanvas.getContext('2d');
  if (!wctx) return workingCanvas;

  // Apply Warm/Cool balance & Unsharp Mask Sharpening in one pixel pass
  if (finish.sharpness > 0 || finish.warmth !== 0) {
    const idata = wctx.getImageData(0, 0, w, h);
    const d = idata.data;
    const copy = finish.sharpness > 0 ? new Uint8ClampedArray(d) : null;
    const k = (finish.sharpness / 100) * 0.42;
    const warmShift = finish.warmth * 0.9;

    if (copy) {
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const idx = (y * w + x) * 4;
          for (let c = 0; c < 3; c++) {
            const center = copy[idx + c];
            const neighbors =
              copy[((y - 1) * w + x) * 4 + c] +
              copy[((y + 1) * w + x) * 4 + c] +
              copy[(y * w + (x - 1)) * 4 + c] +
              copy[(y * w + (x + 1)) * 4 + c];
            let val = center + k * (4 * center - neighbors);
            if (warmShift !== 0) {
              if (c === 0) val += warmShift;
              else if (c === 2) val -= warmShift;
            }
            d[idx + c] = val < 0 ? 0 : val > 255 ? 255 : val;
          }
        }
      }
    } else if (warmShift !== 0) {
      for (let i = 0; i < d.length; i += 4) {
        d[i] = Math.max(0, Math.min(255, d[i] + warmShift));
        d[i + 2] = Math.max(0, Math.min(255, d[i + 2] - warmShift));
      }
    }
    wctx.putImageData(idata, 0, 0);
  }

  // Glossy / Semi-Glossy Specular Sheen overlay clipped to card shape
  if (finish.glossSheen > 0) {
    const alpha = Math.min(0.32, (finish.glossSheen / 100) * 0.28);
    wctx.save();
    drawRoundedRectPath(wctx, 0, 0, w, h, cornerRadius);
    wctx.clip();
    const grad = wctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, `rgba(255, 255, 255, ${alpha * 0.85})`);
    grad.addColorStop(0.28, `rgba(255, 255, 255, ${alpha * 0.12})`);
    grad.addColorStop(0.48, `rgba(255, 255, 255, ${alpha})`);
    grad.addColorStop(0.65, `rgba(255, 255, 255, 0)`);
    grad.addColorStop(1, `rgba(255, 255, 255, ${alpha * 0.25})`);
    wctx.fillStyle = grad;
    wctx.fillRect(0, 0, w, h);
    wctx.restore();
  }

  return workingCanvas;
}

export async function renderPrintSheetToCanvas(
  canvas: HTMLCanvasElement,
  template: IdTemplate,
  records: IdRecord[],
  config: SheetConfig,
  includedIndices?: boolean[],
  sheetStartIndex = 0
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  canvas.width = config.sheetWidth;
  canvas.height = config.sheetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = config.backgroundColor || '#FFFFFF';
  ctx.fillRect(0, 0, config.sheetWidth, config.sheetHeight);

  if (config.mirrorHorizontal) {
    ctx.translate(config.sheetWidth, 0);
    ctx.scale(-1, 1);
  }

  const finish = config.finish ?? DEFAULT_PRINT_FINISH;
  const hasFinish =
    finish.sharpness > 0 ||
    finish.contrast !== 100 ||
    finish.brightness !== 100 ||
    finish.saturation !== 100 ||
    finish.glossSheen > 0 ||
    finish.warmth !== 0 ||
    Boolean(finish.grayscale);

  const sheetSlice = records.slice(sheetStartIndex, sheetStartIndex + 5);

  for (let row = 0; row < sheetSlice.length; row++) {
    const globalIdx = sheetStartIndex + row;
    if (includedIndices && includedIndices[globalIdx] === false) continue;

    const record = sheetSlice[row];
    const y = config.marginTop + row * (config.cardHeight + config.gapY);

    const leftIsFront = config.frontSidePosition === 'left';
    const leftW = leftIsFront ? config.frontWidth : config.backWidth;
    const rightW = leftIsFront ? config.backWidth : config.frontWidth;

    const leftX = config.marginX;
    const rightX = config.marginX + leftW + config.gapX;

    const frontX = leftIsFront ? leftX : rightX;
    const backX = leftIsFront ? rightX : leftX;

    if (hasFinish) {
      const frontBuf = document.createElement('canvas');
      frontBuf.width = config.frontWidth;
      frontBuf.height = config.cardHeight;
      const fCtx = frontBuf.getContext('2d');
      if (fCtx) {
        await renderCardSideToCanvas(fCtx, template, 'front', record, {
          offsetX: 0,
          offsetY: 0,
          targetWidth: config.frontWidth,
          targetHeight: config.cardHeight,
          cornerRadius: config.frontCornerRadius,
          usePlaceholders: false,
        });
        const processedFront = applyFinishToCardCanvas(
          frontBuf,
          finish,
          config.frontCornerRadius
        );
        ctx.drawImage(processedFront, frontX, y);
      }

      const backBuf = document.createElement('canvas');
      backBuf.width = config.backWidth;
      backBuf.height = config.cardHeight;
      const bCtx = backBuf.getContext('2d');
      if (bCtx) {
        await renderCardSideToCanvas(bCtx, template, 'back', record, {
          offsetX: 0,
          offsetY: 0,
          targetWidth: config.backWidth,
          targetHeight: config.cardHeight,
          cornerRadius: config.backCornerRadius,
          usePlaceholders: false,
        });
        const processedBack = applyFinishToCardCanvas(
          backBuf,
          finish,
          config.backCornerRadius
        );
        ctx.drawImage(processedBack, backX, y);
      }
    } else {
      await renderCardSideToCanvas(ctx, template, 'front', record, {
        offsetX: frontX,
        offsetY: y,
        targetWidth: config.frontWidth,
        targetHeight: config.cardHeight,
        cornerRadius: config.frontCornerRadius,
        usePlaceholders: false,
      });

      await renderCardSideToCanvas(ctx, template, 'back', record, {
        offsetX: backX,
        offsetY: y,
        targetWidth: config.backWidth,
        targetHeight: config.cardHeight,
        cornerRadius: config.backCornerRadius,
        usePlaceholders: false,
      });
    }

    if (config.showCutGuides) {
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 8]);
      drawRoundedRectPath(
        ctx,
        leftX,
        y,
        leftW,
        config.cardHeight,
        leftIsFront ? config.frontCornerRadius : config.backCornerRadius
      );
      ctx.stroke();
      drawRoundedRectPath(
        ctx,
        rightX,
        y,
        rightW,
        config.cardHeight,
        leftIsFront ? config.backCornerRadius : config.frontCornerRadius
      );
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}
