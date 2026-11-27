export type CardSide = 'front' | 'back';

export type FieldKind = 'text' | 'image' | 'qrcode' | 'barcode' | 'patch';

export interface CustomFontAsset {
  id: string;
  name: string;
  family: string;
  dataUrl: string;
}

export interface ExtractionRegion {
  id: string;
  label: string;
  targetFieldName: string;
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
}

export interface TextStyle {
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  italic: boolean;
  underline: boolean;
  textAlign: 'left' | 'center' | 'right';
  verticalAlign: 'top' | 'middle' | 'bottom';
  color: string;
  useTextGradient: boolean;
  textGradientStart: string;
  textGradientEnd: string;
  textGradientAngle: number;
  backgroundMode: 'none' | 'solid' | 'gradient';
  backgroundFit?: 'box' | 'text';
  backgroundPadX?: number;
  backgroundPadY?: number;
  backgroundColor: string;
  backgroundGradientStart: string;
  backgroundGradientEnd: string;
  backgroundGradientAngle: number;
  backgroundOpacity: number;
  paddingX: number;
  paddingY: number;
  borderRadius: number;
  borderWidth: number;
  borderColor: string;
  letterSpacing: number;
  lineHeight: number;
  rotation: number;
  opacity: number;
  textTransform: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
  shadowEnabled: boolean;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  strokeEnabled: boolean;
  strokeColor: string;
  strokeWidth: number;
  autoShrink: boolean;
  multiline: boolean;
  clipToBox?: boolean;
}

export interface ImageStyle {
  objectFit: 'cover' | 'contain' | 'fill';
  borderRadius: number;
  grayscale: boolean;
  brightness: number;
  contrast: number;
  borderWidth: number;
  borderColor: string;
  backgroundColor: string;
  opacity: number;
  rotation: number;
}

export interface TemplateBox {
  id: string;
  side: CardSide;
  kind: FieldKind;
  fieldName: string;
  groupName?: string;
  placeholder: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  locked: boolean;
  textStyle: TextStyle;
  imageStyle: ImageStyle;
}

export interface IdTemplate {
  id: string;
  name: string;
  frontImage: string | null;
  backImage: string | null;
  cardCornerRadius: number;
  boxes: TemplateBox[];
  customFonts?: CustomFontAsset[];
  extractedPalette?: string[];
  updatedAt: string;
}

export interface IdRecord {
  id: string;
  label: string;
  values: Record<string, string>;
}

export interface PrintFinishConfig {
  presetId: string;
  sharpness: number;
  contrast: number;
  brightness: number;
  saturation: number;
  glossSheen: number;
  warmth: number;
  grayscale?: boolean;
}

export const DEFAULT_PRINT_FINISH: PrintFinishConfig = {
  presetId: 'standard',
  sharpness: 15,
  contrast: 100,
  brightness: 100,
  saturation: 100,
  glossSheen: 0,
  warmth: 0,
  grayscale: false,
};

export const PRINT_FINISH_PRESETS: {
  id: string;
  label: string;
  config: PrintFinishConfig;
}[] = [
  {
    id: 'standard',
    label: 'Matte Standard',
    config: { presetId: 'standard', sharpness: 15, contrast: 100, brightness: 100, saturation: 100, glossSheen: 0, warmth: 0, grayscale: false },
  },
  {
    id: 'glossy',
    label: 'Glossy PVC',
    config: { presetId: 'glossy', sharpness: 35, contrast: 114, brightness: 102, saturation: 118, glossSheen: 65, warmth: 2, grayscale: false },
  },
  {
    id: 'semi-glossy',
    label: 'Semi-Glossy',
    config: { presetId: 'semi-glossy', sharpness: 25, contrast: 108, brightness: 101, saturation: 108, glossSheen: 32, warmth: 0, grayscale: false },
  },
  {
    id: 'ultra-sharp',
    label: 'Ultra Sharp',
    config: { presetId: 'ultra-sharp', sharpness: 75, contrast: 108, brightness: 100, saturation: 104, glossSheen: 0, warmth: 0, grayscale: false },
  },
  {
    id: 'vivid-thermal',
    label: 'Vivid Print',
    config: { presetId: 'vivid-thermal', sharpness: 30, contrast: 112, brightness: 105, saturation: 128, glossSheen: 20, warmth: 4, grayscale: false },
  },
  {
    id: 'high-contrast',
    label: 'High Contrast',
    config: { presetId: 'high-contrast', sharpness: 40, contrast: 126, brightness: 98, saturation: 110, glossSheen: 10, warmth: 0, grayscale: false },
  },
  {
    id: 'studio-clarity',
    label: 'Studio Clarity',
    config: { presetId: 'studio-clarity', sharpness: 50, contrast: 115, brightness: 103, saturation: 112, glossSheen: 15, warmth: 2, grayscale: false },
  },
  {
    id: 'bright-lift',
    label: 'Bright Lift',
    config: { presetId: 'bright-lift', sharpness: 20, contrast: 104, brightness: 114, saturation: 102, glossSheen: 10, warmth: 0, grayscale: false },
  },
  {
    id: 'deep-ink',
    label: 'Deep Ink',
    config: { presetId: 'deep-ink', sharpness: 30, contrast: 118, brightness: 94, saturation: 116, glossSheen: 25, warmth: 0, grayscale: false },
  },
  {
    id: 'warm-portrait',
    label: 'Warm Tone',
    config: { presetId: 'warm-portrait', sharpness: 25, contrast: 105, brightness: 103, saturation: 108, glossSheen: 15, warmth: 14, grayscale: false },
  },
  {
    id: 'cool-security',
    label: 'Cool Security',
    config: { presetId: 'cool-security', sharpness: 35, contrast: 107, brightness: 102, saturation: 98, glossSheen: 10, warmth: -14, grayscale: false },
  },
  {
    id: 'pearl-sheen',
    label: 'Pearl Satin',
    config: { presetId: 'pearl-sheen', sharpness: 20, contrast: 106, brightness: 106, saturation: 105, glossSheen: 48, warmth: 5, grayscale: false },
  },
  {
    id: 'mono-laser',
    label: 'B&W Laser',
    config: { presetId: 'mono-laser', sharpness: 45, contrast: 120, brightness: 104, saturation: 0, glossSheen: 0, warmth: 0, grayscale: true },
  },
];

export interface SheetConfig {
  sheetWidth: number;
  sheetHeight: number;
  frontWidth: number;
  backWidth: number;
  cardHeight: number;
  marginX: number;
  marginTop: number;
  gapX: number;
  gapY: number;
  frontCornerRadius: number;
  backCornerRadius: number;
  mirrorHorizontal: boolean;
  frontSidePosition: 'left' | 'right';
  showCutGuides: boolean;
  backgroundColor: string;
  finish?: PrintFinishConfig;
}

export const CANONICAL_CARD_WIDTH = 1063;
export const CANONICAL_CARD_HEIGHT = 662;

export const DEFAULT_SHEET_CONFIG: SheetConfig = {
  sheetWidth: 2480,
  sheetHeight: 3508,
  frontWidth: 1073,
  backWidth: 1053,
  cardHeight: 662,
  marginX: 144,
  marginTop: 25,
  gapX: 65,
  gapY: 33,
  frontCornerRadius: 0,
  backCornerRadius: 33,
  mirrorHorizontal: true,
  frontSidePosition: 'left',
  showCutGuides: false,
  backgroundColor: '#FFFFFF',
  finish: DEFAULT_PRINT_FINISH,
};

export const FONT_OPTIONS = [
  { label: 'Noto Sans Ethiopic + Sans', value: '"Noto Sans Ethiopic", "Plus Jakarta Sans", sans-serif' },
  { label: 'Plus Jakarta Sans', value: '"Plus Jakarta Sans", "Noto Sans Ethiopic", sans-serif' },
  { label: 'DM Sans', value: '"DM Sans", "Noto Sans Ethiopic", sans-serif' },
  { label: 'Montserrat', value: '"Montserrat", "Noto Sans Ethiopic", sans-serif' },
  { label: 'Oswald (Condensed)', value: '"Oswald", "Noto Sans Ethiopic", sans-serif' },
  { label: 'Playfair Display (Serif)', value: '"Playfair Display", Georgia, serif' },
  { label: 'Merriweather (Serif)', value: '"Merriweather", Georgia, serif' },
  { label: 'JetBrains Mono', value: '"JetBrains Mono", monospace' },
  { label: 'Arial / System Sans', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Times New Roman', value: '"Times New Roman", Times, serif' },
];

export function createDefaultTextStyle(): TextStyle {
  return {
    fontFamily: '"Noto Sans Ethiopic", "Plus Jakarta Sans", sans-serif',
    fontSize: 24,
    fontWeight: 600,
    italic: false,
    underline: false,
    textAlign: 'left',
    verticalAlign: 'middle',
    color: '#0f172a',
    useTextGradient: false,
    textGradientStart: '#0f172a',
    textGradientEnd: '#2563eb',
    textGradientAngle: 90,
    backgroundMode: 'none',
    backgroundFit: 'box',
    backgroundPadX: 0,
    backgroundPadY: 0,
    backgroundColor: '#ffffff',
    backgroundGradientStart: '#f8fafc',
    backgroundGradientEnd: '#e2e8f0',
    backgroundGradientAngle: 180,
    backgroundOpacity: 1,
    paddingX: 6,
    paddingY: 4,
    borderRadius: 4,
    borderWidth: 0,
    borderColor: '#cbd5e1',
    letterSpacing: 0,
    lineHeight: 1.25,
    rotation: 0,
    opacity: 1,
    textTransform: 'none',
    shadowEnabled: false,
    shadowColor: 'rgba(0,0,0,0.35)',
    shadowBlur: 4,
    shadowOffsetX: 1,
    shadowOffsetY: 2,
    strokeEnabled: false,
    strokeColor: '#ffffff',
    strokeWidth: 2,
    autoShrink: false,
    multiline: false,
    clipToBox: false,
  };
}

export function createDefaultImageStyle(): ImageStyle {
  return {
    objectFit: 'cover',
    borderRadius: 4,
    grayscale: false,
    brightness: 100,
    contrast: 100,
    borderWidth: 0,
    borderColor: '#0f172a',
    backgroundColor: 'transparent',
    opacity: 1,
    rotation: 0,
  };
}

export function createBox(
  partial: Partial<TemplateBox> & { side: CardSide; kind: FieldKind; fieldName: string }
): TemplateBox {
  const defaultWidth =
    partial.kind === 'image'
      ? 210
      : partial.kind === 'qrcode'
      ? 220
      : partial.kind === 'barcode'
      ? 260
      : partial.kind === 'patch'
      ? 280
      : 320;
  const defaultHeight =
    partial.kind === 'image'
      ? 260
      : partial.kind === 'qrcode'
      ? 220
      : partial.kind === 'barcode'
      ? 68
      : partial.kind === 'patch'
      ? 46
      : 48;

  const baseTextStyle = createDefaultTextStyle();
  if (partial.kind === 'patch') {
    baseTextStyle.backgroundMode = 'solid';
    baseTextStyle.backgroundColor = '#f4f8f2';
    baseTextStyle.borderRadius = 0;
  }

  return {
    id: partial.id || `box_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    side: partial.side,
    kind: partial.kind,
    fieldName: partial.fieldName,
    groupName: partial.groupName ?? (partial.kind === 'image' ? 'Photos' : 'General'),
    placeholder:
      partial.placeholder ??
      (partial.kind === 'text' ? partial.fieldName : ''),
    x: partial.x ?? 80,
    y: partial.y ?? 80,
    width: partial.width ?? defaultWidth,
    height: partial.height ?? defaultHeight,
    zIndex: partial.zIndex ?? 1,
    locked: partial.locked ?? false,
    textStyle: { ...baseTextStyle, ...(partial.textStyle || {}) },
    imageStyle: { ...createDefaultImageStyle(), ...(partial.imageStyle || {}) },
  };
}
