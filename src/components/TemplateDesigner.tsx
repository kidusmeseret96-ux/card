import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Barcode,
  Bold,
  Copy,
  Eraser,
  Eye,
  Image as ImageIcon,
  Italic,
  Lock,
  MousePointer,
  Pipette,
  Plus,
  QrCode,
  Redo2,
  RotateCcw,
  Save,
  ScanSearch,
  Sparkles,
  Trash2,
  Type,
  Underline,
  Undo2,
  Unlock,
  Upload,
} from 'lucide-react';
import {
  CANONICAL_CARD_HEIGHT,
  CANONICAL_CARD_WIDTH,
  CardSide,
  CustomFontAsset,
  FONT_OPTIONS,
  FieldKind,
  IdRecord,
  IdTemplate,
  TemplateBox,
  TextStyle,
  createBox,
} from '../types/idStudio';
import {
  extractPaletteFromImage,
  pickSinglePixelColor,
  sampleStyleFromTemplateRegion,
  sampleSurroundingPatchStyle,
} from '../utils/imageStyleSampler';
import { CardCanvasPreview } from './CardCanvasPreview';

type ToolMode =
  | 'select'
  | 'draw-text'
  | 'draw-image'
  | 'draw-qrcode'
  | 'draw-barcode'
  | 'draw-patch'
  | 'sample-style';

type EyedropperTarget =
  | null
  | { property: 'textColor' | 'bgColor' | 'bgGradStart' | 'bgGradEnd' | 'textGradStart' | 'textGradEnd' | 'borderColor' | 'shadowColor' | 'strokeColor' };

interface TemplateDesignerProps {
  template: IdTemplate;
  savedTemplates: IdTemplate[];
  sampleRecord?: IdRecord | null;
  onChangeTemplate: (updater: (prev: IdTemplate) => IdTemplate, recordHistory?: boolean) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onSaveTemplateToLibrary: () => void;
  onLoadTemplateFromLibrary: (tpl: IdTemplate) => void;
  onDeleteTemplateFromLibrary: (id: string) => void;
  onLoadSampleTemplate: () => void;
  onResetBlankTemplate: () => void;
  onGoToBatch: () => void;
}

type ResizeHandle = 'nw' | 'n' | 'ne' | 'w' | 'e' | 'sw' | 's' | 'se';

export const TemplateDesigner: React.FC<TemplateDesignerProps> = ({
  template,
  savedTemplates,
  sampleRecord = null,
  onChangeTemplate,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onSaveTemplateToLibrary,
  onLoadTemplateFromLibrary,
  onDeleteTemplateFromLibrary,
  onLoadSampleTemplate,
  onResetBlankTemplate,
  onGoToBatch,
}) => {
  const [activeSide, setActiveSide] = useState<CardSide>('front');
  const [selectedBoxId, setSelectedBoxId] = useState<string | null>(null);
  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [eyedropperTarget, setEyedropperTarget] = useState<EyedropperTarget>(null);
  const [zoom, setZoom] = useState<number>(0.76);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [showSavedList, setShowSavedList] = useState(false);
  const [previewRealData, setPreviewRealData] = useState(false);

  // Drag / Resize / Marquee states
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [dragState, setDragState] = useState<{
    type: 'move' | 'resize' | 'marquee';
    boxId?: string;
    handle?: ResizeHandle;
    startX: number;
    startY: number;
    origBox?: { x: number; y: number; width: number; height: number };
    currentX: number;
    currentY: number;
  } | null>(null);

  const [snapGuides, setSnapGuides] = useState<{ x?: number; y?: number }>({});

  const sideBoxes = useMemo(
    () => template.boxes.filter((b) => b.side === activeSide).sort((a, b) => a.zIndex - b.zIndex),
    [template.boxes, activeSide]
  );

  const selectedBox = useMemo(
    () => template.boxes.find((b) => b.id === selectedBoxId) || null,
    [template.boxes, selectedBoxId]
  );

  const uniqueFieldNames = useMemo(() => {
    const set = new Set<string>();
    template.boxes.forEach((b) => {
      if (b.fieldName.trim()) set.add(b.fieldName.trim());
    });
    return Array.from(set);
  }, [template.boxes]);

  const showToast = useCallback((msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const updateBox = useCallback(
    (boxId: string, updater: (box: TemplateBox) => TemplateBox, recordHistory = true) => {
      onChangeTemplate(
        (prev) => ({
          ...prev,
          updatedAt: new Date().toISOString(),
          boxes: prev.boxes.map((b) => (b.id === boxId ? updater(b) : b)),
        }),
        recordHistory
      );
    },
    [onChangeTemplate]
  );

  const updateSelectedTextStyle = useCallback(
    (patch: Partial<TextStyle>) => {
      if (!selectedBox) return;
      updateBox(selectedBox.id, (b) => ({
        ...b,
        textStyle: { ...b.textStyle, ...patch },
      }));
    },
    [selectedBox, updateBox]
  );

  const deleteBox = useCallback(
    (boxId: string) => {
      onChangeTemplate((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        boxes: prev.boxes.filter((b) => b.id !== boxId),
      }));
      if (selectedBoxId === boxId) setSelectedBoxId(null);
    },
    [onChangeTemplate, selectedBoxId]
  );

  const duplicateBox = useCallback(
    (box: TemplateBox) => {
      const nextZ = Math.max(0, ...template.boxes.map((b) => b.zIndex)) + 1;
      const copy: TemplateBox = {
        ...box,
        id: `box_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        fieldName: `${box.fieldName} Copy`,
        x: Math.min(CANONICAL_CARD_WIDTH - box.width, box.x + 20),
        y: Math.min(CANONICAL_CARD_HEIGHT - box.height, box.y + 20),
        zIndex: nextZ,
        textStyle: { ...box.textStyle },
        imageStyle: { ...box.imageStyle },
      };
      onChangeTemplate((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        boxes: [...prev.boxes, copy],
      }));
      setSelectedBoxId(copy.id);
    },
    [onChangeTemplate, template.boxes]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) onRedo();
        else onUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        onRedo();
        return;
      }

      if (!selectedBox || selectedBox.locked) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteBox(selectedBox.id);
        return;
      }

      const step = e.shiftKey ? 10 : 1;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        updateBox(selectedBox.id, (b) => ({ ...b, x: Math.max(0, b.x - step) }));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        updateBox(selectedBox.id, (b) => ({
          ...b,
          x: Math.min(CANONICAL_CARD_WIDTH - b.width, b.x + step),
        }));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        updateBox(selectedBox.id, (b) => ({ ...b, y: Math.max(0, b.y - step) }));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        updateBox(selectedBox.id, (b) => ({
          ...b,
          y: Math.min(CANONICAL_CARD_HEIGHT - b.height, b.y + step),
        }));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedBox, deleteBox, updateBox, onUndo, onRedo]);

  const toCardCoords = useCallback(
    (clientX: number, clientY: number) => {
      const el = stageRef.current;
      if (!el) return { x: 0, y: 0 };
      const rect = el.getBoundingClientRect();
      const x = ((clientX - rect.left) / rect.width) * CANONICAL_CARD_WIDTH;
      const y = ((clientY - rect.top) / rect.height) * CANONICAL_CARD_HEIGHT;
      return {
        x: Math.max(0, Math.min(CANONICAL_CARD_WIDTH, x)),
        y: Math.max(0, Math.min(CANONICAL_CARD_HEIGHT, y)),
      };
    },
    []
  );

  const handleTemplateUpload = (side: CardSide, file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      const palette = await extractPaletteFromImage(dataUrl, 6);
      onChangeTemplate((prev) => {
        const mergedPalette = Array.from(
          new Set([...(palette || []), ...(prev.extractedPalette || [])])
        ).slice(0, 8);
        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          frontImage: side === 'front' ? dataUrl : prev.frontImage,
          backImage: side === 'back' ? dataUrl : prev.backImage,
          extractedPalette: mergedPalette,
        };
      });
      setActiveSide(side);
      showToast(`Uploaded ${side} template & extracted ${palette.length} palette colors`);
    };
    reader.readAsDataURL(file);
  };

  const handleCustomFontUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      const baseName = file.name.replace(/\.(ttf|otf|woff2?|eot)$/i, '').replace(/[^a-zA-Z0-9 _-]/g, '');
      const family = `Custom_${baseName}_${Date.now().toString().slice(-4)}`;
      try {
        const fontFace = new FontFace(family, `url(${dataUrl})`);
        await fontFace.load();
        document.fonts.add(fontFace);
        const asset: CustomFontAsset = {
          id: `font_${Date.now()}`,
          name: baseName || 'Custom Font',
          family: `"${family}", sans-serif`,
          dataUrl,
        };
        onChangeTemplate((prev) => ({
          ...prev,
          customFonts: [...(prev.customFonts || []), asset],
        }));
        if (selectedBox && selectedBox.kind === 'text') {
          updateSelectedTextStyle({ fontFamily: asset.family });
        }
        showToast(`Loaded custom font "${asset.name}"`);
      } catch {
        showToast('Could not load font file. Please use TTF, OTF, or WOFF2.');
      }
    };
    reader.readAsDataURL(file);
  };

  const addQuickBox = (kind: FieldKind) => {
    const count = template.boxes.filter((b) => b.kind === kind).length + 1;
    const defaultName =
      kind === 'text'
        ? `Field ${count}`
        : kind === 'image'
        ? count === 1
          ? 'Member Photo'
          : `Photo ${count}`
        : kind === 'qrcode'
        ? 'QR Code'
        : kind === 'barcode'
        ? 'Barcode'
        : `Patch ${count}`;
    const nextZ = Math.max(0, ...template.boxes.map((b) => b.zIndex)) + 1;
    const box = createBox({
      side: activeSide,
      kind,
      fieldName: defaultName,
      x: 120 + ((count * 24) % 240),
      y: 120 + ((count * 24) % 240),
      zIndex: nextZ,
    });
    onChangeTemplate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      boxes: [...prev.boxes, box],
    }));
    setSelectedBoxId(box.id);
    setToolMode('select');
  };

  const handleStageMouseDown = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const pt = toCardCoords(e.clientX, e.clientY);

    // Handle single-click color eyedropper
    if (eyedropperTarget) {
      const bgSrc = activeSide === 'front' ? template.frontImage : template.backImage;
      if (bgSrc && selectedBox) {
        const hex = await pickSinglePixelColor(
          bgSrc,
          CANONICAL_CARD_WIDTH,
          CANONICAL_CARD_HEIGHT,
          pt.x,
          pt.y
        );
        const prop = eyedropperTarget.property;
        if (prop === 'textColor') updateSelectedTextStyle({ color: hex, useTextGradient: false });
        else if (prop === 'bgColor')
          updateSelectedTextStyle({ backgroundColor: hex, backgroundMode: 'solid' });
        else if (prop === 'bgGradStart')
          updateSelectedTextStyle({ backgroundGradientStart: hex, backgroundMode: 'gradient' });
        else if (prop === 'bgGradEnd')
          updateSelectedTextStyle({ backgroundGradientEnd: hex, backgroundMode: 'gradient' });
        else if (prop === 'textGradStart')
          updateSelectedTextStyle({ textGradientStart: hex, useTextGradient: true });
        else if (prop === 'textGradEnd')
          updateSelectedTextStyle({ textGradientEnd: hex, useTextGradient: true });
        else if (prop === 'borderColor') updateSelectedTextStyle({ borderColor: hex });
        else if (prop === 'shadowColor') updateSelectedTextStyle({ shadowColor: hex });
        else if (prop === 'strokeColor') updateSelectedTextStyle({ strokeColor: hex });
        showToast(`Sampled color ${hex}`);
      }
      setEyedropperTarget(null);
      return;
    }

    if (toolMode !== 'select') {
      setDragState({
        type: 'marquee',
        startX: pt.x,
        startY: pt.y,
        currentX: pt.x,
        currentY: pt.y,
      });
      return;
    }

    // Clicked empty canvas
    setSelectedBoxId(null);
  };

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragState) return;
    const pt = toCardCoords(e.clientX, e.clientY);

    if (dragState.type === 'marquee') {
      setDragState((prev) => (prev ? { ...prev, currentX: pt.x, currentY: pt.y } : null));
      return;
    }

    if (dragState.type === 'move' && dragState.boxId && dragState.origBox) {
      const dx = pt.x - dragState.startX;
      const dy = pt.y - dragState.startY;
      let nextX = dragState.origBox.x + dx;
      let nextY = dragState.origBox.y + dy;

      // Snap to card center and other boxes
      const snapThreshold = 6;
      let guideX: number | undefined;
      let guideY: number | undefined;

      const cardCenterX = CANONICAL_CARD_WIDTH / 2;
      const cardCenterY = CANONICAL_CARD_HEIGHT / 2;
      const boxCenterX = nextX + dragState.origBox.width / 2;
      const boxCenterY = nextY + dragState.origBox.height / 2;

      if (Math.abs(boxCenterX - cardCenterX) < snapThreshold) {
        nextX = cardCenterX - dragState.origBox.width / 2;
        guideX = cardCenterX;
      }
      if (Math.abs(boxCenterY - cardCenterY) < snapThreshold) {
        nextY = cardCenterY - dragState.origBox.height / 2;
        guideY = cardCenterY;
      }

      for (const other of sideBoxes) {
        if (other.id === dragState.boxId) continue;
        if (Math.abs(nextX - other.x) < snapThreshold) {
          nextX = other.x;
          guideX = other.x;
        }
        if (Math.abs(nextY - other.y) < snapThreshold) {
          nextY = other.y;
          guideY = other.y;
        }
      }

      setSnapGuides({ x: guideX, y: guideY });

      nextX = Math.max(0, Math.min(CANONICAL_CARD_WIDTH - dragState.origBox.width, Math.round(nextX)));
      nextY = Math.max(0, Math.min(CANONICAL_CARD_HEIGHT - dragState.origBox.height, Math.round(nextY)));

      updateBox(dragState.boxId, (b) => ({ ...b, x: nextX, y: nextY }), false);
      return;
    }

    if (dragState.type === 'resize' && dragState.boxId && dragState.origBox && dragState.handle) {
      const dx = pt.x - dragState.startX;
      const dy = pt.y - dragState.startY;
      const orig = dragState.origBox;
      const minSize = 6;

      let x = orig.x;
      let y = orig.y;
      let width = orig.width;
      let height = orig.height;
      const h = dragState.handle;

      if (h.includes('e')) width = Math.max(minSize, orig.width + dx);
      if (h.includes('s')) height = Math.max(minSize, orig.height + dy);
      if (h.includes('w')) {
        const maxDx = orig.width - minSize;
        const clampedDx = Math.min(dx, maxDx);
        x = orig.x + clampedDx;
        width = orig.width - clampedDx;
      }
      if (h.includes('n')) {
        const maxDy = orig.height - minSize;
        const clampedDy = Math.min(dy, maxDy);
        y = orig.y + clampedDy;
        height = orig.height - clampedDy;
      }

      updateBox(
        dragState.boxId,
        (b) => ({
          ...b,
          x: Math.round(Math.max(0, x)),
          y: Math.round(Math.max(0, y)),
          width: Math.round(Math.min(CANONICAL_CARD_WIDTH - x, width)),
          height: Math.round(Math.min(CANONICAL_CARD_HEIGHT - y, height)),
        }),
        false
      );
    }
  };

  const handleStageMouseUp = async () => {
    if (!dragState) return;
    setSnapGuides({});

    if (dragState.type === 'marquee') {
      const x = Math.round(Math.min(dragState.startX, dragState.currentX));
      const y = Math.round(Math.min(dragState.startY, dragState.currentY));
      let w = Math.round(Math.abs(dragState.currentX - dragState.startX));
      let h = Math.round(Math.abs(dragState.currentY - dragState.startY));

      if (toolMode === 'sample-style') {
        if (w < 12) w = 140;
        if (h < 12) h = 42;
        const bgSrc = activeSide === 'front' ? template.frontImage : template.backImage;
        if (!bgSrc) {
          showToast('Upload a template image first to sample styles from it');
          setDragState(null);
          setToolMode('select');
          return;
        }
        const sampled = await sampleStyleFromTemplateRegion(
          bgSrc,
          CANONICAL_CARD_WIDTH,
          CANONICAL_CARD_HEIGHT,
          x,
          y,
          w,
          h
        );

        if (selectedBox && selectedBox.kind === 'text') {
          updateBox(selectedBox.id, (b) => ({
            ...b,
            textStyle: {
              ...b.textStyle,
              color: sampled.textColor,
              useTextGradient: false,
              fontSize: sampled.estimatedFontSize,
              fontWeight: sampled.estimatedFontWeight,
              backgroundMode: sampled.isGradientBackground ? 'gradient' : 'solid',
              backgroundColor: sampled.backgroundColor,
              backgroundGradientStart: sampled.backgroundGradientStart,
              backgroundGradientEnd: sampled.backgroundGradientEnd,
              backgroundOpacity: 1,
            },
          }));
          showToast(
            `Copied style (${sampled.textColor}, ${sampled.estimatedFontSize}px, weight ${sampled.estimatedFontWeight})`
          );
        } else {
          // Create a new text box right over that region using the sampled style!
          const count = template.boxes.filter((b) => b.kind === 'text').length + 1;
          const nextZ = Math.max(0, ...template.boxes.map((b) => b.zIndex)) + 1;
          const newBox = createBox({
            side: activeSide,
            kind: 'text',
            fieldName: `Field ${count}`,
            x,
            y,
            width: Math.max(80, w),
            height: Math.max(28, h),
            zIndex: nextZ,
          });
          newBox.textStyle = {
            ...newBox.textStyle,
            color: sampled.textColor,
            fontSize: sampled.estimatedFontSize,
            fontWeight: sampled.estimatedFontWeight,
            backgroundMode: sampled.isGradientBackground ? 'gradient' : 'solid',
            backgroundColor: sampled.backgroundColor,
            backgroundGradientStart: sampled.backgroundGradientStart,
            backgroundGradientEnd: sampled.backgroundGradientEnd,
            backgroundOpacity: 1,
          };
          onChangeTemplate((prev) => ({
            ...prev,
            updatedAt: new Date().toISOString(),
            boxes: [...prev.boxes, newBox],
          }));
          setSelectedBoxId(newBox.id);
          showToast(
            `Created box with copied style (${sampled.textColor}, ${sampled.estimatedFontSize}px)`
          );
        }
        setToolMode('select');
        setDragState(null);
        return;
      }

      // Draw new box
      const kind: FieldKind =
        toolMode === 'draw-image'
          ? 'image'
          : toolMode === 'draw-qrcode'
          ? 'qrcode'
          : toolMode === 'draw-barcode'
          ? 'barcode'
          : toolMode === 'draw-patch'
          ? 'patch'
          : 'text';

      const defaultW =
        kind === 'image'
          ? 200
          : kind === 'qrcode'
          ? 210
          : kind === 'barcode'
          ? 260
          : kind === 'patch'
          ? 260
          : 280;
      const defaultH =
        kind === 'image'
          ? 250
          : kind === 'qrcode'
          ? 210
          : kind === 'barcode'
          ? 60
          : kind === 'patch'
          ? 42
          : 44;

      const finalW = w < 18 ? defaultW : w;
      const finalH = h < 18 ? defaultH : h;
      const count = template.boxes.filter((b) => b.kind === kind).length + 1;
      const nextZ = Math.max(0, ...template.boxes.map((b) => b.zIndex)) + 1;

      const finalX = Math.min(x, CANONICAL_CARD_WIDTH - finalW);
      const finalY = Math.min(y, CANONICAL_CARD_HEIGHT - finalH);

      const box = createBox({
        side: activeSide,
        kind,
        fieldName:
          kind === 'text'
            ? `Field ${count}`
            : kind === 'image'
            ? count === 1
              ? 'Member Photo'
              : `Photo ${count}`
            : kind === 'qrcode'
            ? 'QR Code'
            : kind === 'barcode'
            ? 'Barcode'
            : `Patch ${count}`,
        x: finalX,
        y: finalY,
        width: finalW,
        height: finalH,
        zIndex: nextZ,
      });

      if (kind === 'patch') {
        const bgSrc = activeSide === 'front' ? template.frontImage : template.backImage;
        if (bgSrc) {
          const matched = await sampleSurroundingPatchStyle(
            bgSrc,
            CANONICAL_CARD_WIDTH,
            CANONICAL_CARD_HEIGHT,
            finalX,
            finalY,
            finalW,
            finalH
          );
          box.textStyle.backgroundMode = matched.isGradient ? 'gradient' : 'solid';
          box.textStyle.backgroundColor = matched.backgroundColor;
          box.textStyle.backgroundGradientStart = matched.backgroundGradientStart;
          box.textStyle.backgroundGradientEnd = matched.backgroundGradientEnd;
        }
      }

      onChangeTemplate((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        boxes: [...prev.boxes, box],
      }));
      setSelectedBoxId(box.id);
      setToolMode('select');
    } else if (dragState.type === 'move' || dragState.type === 'resize') {
      // Commit final position to history
      onChangeTemplate((prev) => ({ ...prev, updatedAt: new Date().toISOString() }), true);
    }

    setDragState(null);
  };

  const handleExportTemplateJson = () => {
    const blob = new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${template.name.replace(/\s+/g, '_').toLowerCase() || 'id_template'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportTemplateJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result as string) as IdTemplate;
        if (parsed && Array.isArray(parsed.boxes)) {
          onLoadTemplateFromLibrary(parsed);
          showToast(`Imported template "${parsed.name}"`);
        }
      } catch {
        showToast('Invalid template JSON file');
      }
    };
    reader.readAsText(file);
  };

  const applyTextStyleToAll = () => {
    if (!selectedBox || selectedBox.kind !== 'text') return;
    const styleCopy = { ...selectedBox.textStyle };
    onChangeTemplate((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      boxes: prev.boxes.map((b) =>
        b.kind === 'text' ? { ...b, textStyle: { ...styleCopy, rotation: b.textStyle.rotation } } : b
      ),
    }));
    showToast('Applied font & color style to all text boxes');
  };

  const activeBgImage = activeSide === 'front' ? template.frontImage : template.backImage;

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden bg-slate-50">
      {/* LEFT RAIL: Template Assets, Saved Templates, and Named Fields List */}
      <aside className="w-72 bg-white border-r border-slate-200 flex flex-col min-h-0 shrink-0">
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Template Name</label>
            <input
              type="text"
              value={template.name}
              onChange={(e) =>
                onChangeTemplate((prev) => ({ ...prev, name: e.target.value }), false)
              }
              className="w-full px-2.5 py-1.5 text-sm font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
              placeholder="e.g., Fayda ID Template"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onSaveTemplateToLibrary();
                showToast('Template saved to library');
              }}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSavedList((v) => !v)}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
            >
              <span>Saved ({savedTemplates.length})</span>
            </button>
          </div>

          {showSavedList && (
            <div className="p-2 bg-slate-50 border border-slate-200 rounded-md space-y-1.5 max-h-44 overflow-y-auto">
              <div className="flex items-center justify-between text-xs text-slate-500 pb-1 border-b border-slate-200">
                <span>Saved Templates</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleExportTemplateJson}
                    className="text-blue-600 hover:underline cursor-pointer"
                    title="Export JSON"
                  >
                    Export
                  </button>
                  <span>·</span>
                  <label className="text-blue-600 hover:underline cursor-pointer">
                    Import
                    <input
                      type="file"
                      accept=".json"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleImportTemplateJson(f);
                      }}
                    />
                  </label>
                </div>
              </div>
              {savedTemplates.length === 0 ? (
                <p className="text-xs text-slate-400 py-1">No saved templates yet.</p>
              ) : (
                savedTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="flex items-center justify-between gap-1 text-xs py-1 px-1.5 rounded hover:bg-white"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onLoadTemplateFromLibrary(tpl);
                        setShowSavedList(false);
                        showToast(`Loaded "${tpl.name}"`);
                      }}
                      className="text-left font-medium text-slate-800 truncate flex-1 cursor-pointer"
                    >
                      {tpl.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTemplateFromLibrary(tpl.id)}
                      className="text-slate-400 hover:text-red-600 p-0.5 cursor-pointer"
                      title="Delete saved template"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          <div className="flex items-center justify-between text-xs pt-1">
            <button
              type="button"
              onClick={() => {
                onLoadSampleTemplate();
                showToast('Loaded sample Digital ID template');
              }}
              className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 font-medium cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Load Sample ID</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onResetBlankTemplate();
                setSelectedBoxId(null);
                showToast('Cleared template');
              }}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {/* Front & Back Image Uploaders */}
        <div className="p-4 border-b border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Card Template Images</span>
            <span className="text-xs text-slate-400 tabular-nums">1063×662</span>
          </div>

          {(['front', 'back'] as CardSide[]).map((side) => {
            const img = side === 'front' ? template.frontImage : template.backImage;
            const isCurrent = activeSide === side;
            return (
              <div
                key={side}
                onClick={() => setActiveSide(side)}
                className={`p-2 rounded-md border transition-colors cursor-pointer ${
                  isCurrent ? 'border-blue-600 bg-blue-50/40' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs font-semibold text-slate-800 capitalize">
                    {side} Side
                  </span>
                  <label
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>{img ? 'Replace' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleTemplateUpload(side, f);
                      }}
                    />
                  </label>
                </div>
                {img ? (
                  <img
                    src={img}
                    alt={`${side} template`}
                    className="w-full h-14 object-cover rounded border border-slate-200 bg-white"
                  />
                ) : (
                  <div className="h-12 flex items-center justify-center rounded border border-dashed border-slate-300 text-xs text-slate-400">
                    No {side} image uploaded
                  </div>
                )}
              </div>
            );
          })}

          <div className="pt-1">
            <div className="flex items-center justify-between text-xs text-slate-600 mb-1">
              <span>Card Corner Radius</span>
              <span className="font-mono tabular-nums">{template.cardCornerRadius}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={40}
              value={template.cardCornerRadius}
              onChange={(e) =>
                onChangeTemplate((prev) => ({
                  ...prev,
                  cardCornerRadius: Number(e.target.value),
                }))
              }
              className="w-full accent-blue-600"
            />
          </div>
        </div>

        {/* Fields / Layers List for Active Side */}
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 capitalize">
              {activeSide} Boxes ({sideBoxes.length})
            </span>
            <div className="flex items-center gap-2">
              {sideBoxes.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const allLocked = sideBoxes.every((b) => b.locked);
                    onChangeTemplate((prev) => ({
                      ...prev,
                      boxes: prev.boxes.map((b) =>
                        b.side === activeSide ? { ...b, locked: !allLocked } : b
                      ),
                    }));
                    showToast(allLocked ? 'Unlocked all boxes' : 'Locked all boxes (Operator mode)');
                  }}
                  className="text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                  title="Lock or unlock all boxes on this side"
                >
                  {sideBoxes.every((b) => b.locked) ? 'Unlock All' : 'Lock All'}
                </button>
              )}
              <button
                type="button"
                onClick={() => addQuickBox('text')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Box</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {sideBoxes.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400 space-y-2">
                <p>No boxes on the {activeSide} side yet.</p>
                <p>Select a draw tool above the card and drag to place text or photo fields.</p>
              </div>
            ) : (
              sideBoxes.map((box) => {
                const isSel = box.id === selectedBoxId;
                const sharedCount = template.boxes.filter(
                  (b) => b.fieldName.trim() === box.fieldName.trim()
                ).length;
                return (
                  <div
                    key={box.id}
                    onClick={() => setSelectedBoxId(box.id)}
                    className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border text-xs cursor-pointer transition-colors ${
                      isSel
                        ? 'bg-blue-50 border-blue-300 text-slate-900'
                        : 'bg-white border-transparent hover:bg-slate-50 hover:border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-slate-400 shrink-0">
                        {box.kind === 'text' && <Type className="w-3.5 h-3.5" />}
                        {box.kind === 'image' && <ImageIcon className="w-3.5 h-3.5" />}
                        {box.kind === 'qrcode' && <QrCode className="w-3.5 h-3.5" />}
                        {box.kind === 'barcode' && <Barcode className="w-3.5 h-3.5" />}
                        {box.kind === 'patch' && <Eraser className="w-3.5 h-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <div className="font-medium truncate">{box.fieldName}</div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          {box.width}×{box.height}
                          {sharedCount > 1 ? ` · Linked (${sharedCount})` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateBox(box.id, (b) => ({ ...b, locked: !b.locked }));
                        }}
                        className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                        title={box.locked ? 'Unlock' : 'Lock'}
                      >
                        {box.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteBox(box.id);
                        }}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="Delete box"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </aside>

      {/* CENTER WORKSPACE: Interactive Canvas */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Designer Toolbar */}
        <div className="h-12 bg-white border-b border-slate-200 px-4 flex items-center justify-between gap-4 shrink-0 overflow-x-auto">
          {/* Side Switcher */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveSide('front');
                setSelectedBoxId(null);
              }}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeSide === 'front'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Front Side
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveSide('back');
                setSelectedBoxId(null);
              }}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeSide === 'back'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Back Side
            </button>
          </div>

          {/* Drawing & Sampling Tools */}
          <div className="flex items-center gap-1 shrink-0">
            {[
              { id: 'select' as ToolMode, label: 'Select', icon: MousePointer },
              { id: 'draw-text' as ToolMode, label: 'Text Box', icon: Type },
              { id: 'draw-image' as ToolMode, label: 'Photo Box', icon: ImageIcon },
              { id: 'draw-qrcode' as ToolMode, label: 'QR Code', icon: QrCode },
              { id: 'draw-barcode' as ToolMode, label: 'Barcode', icon: Barcode },
              { id: 'draw-patch' as ToolMode, label: 'Patch / Eraser', icon: Eraser },
            ].map((tool) => {
              const Icon = tool.icon;
              const active = toolMode === tool.id && !eyedropperTarget;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => {
                    setToolMode(tool.id);
                    setEyedropperTarget(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tool.label}</span>
                </button>
              );
            })}

            <div className="w-px h-5 bg-slate-200 mx-1" />

            <button
              type="button"
              onClick={() => {
                setToolMode('sample-style');
                setEyedropperTarget(null);
                showToast('Drag a box around existing text on the card to copy its color, size & background');
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                toolMode === 'sample-style'
                  ? 'bg-blue-600 text-white'
                  : 'text-blue-700 bg-blue-50 hover:bg-blue-100'
              }`}
              title="Drag over existing text on your uploaded image to copy its text color, size, weight, and background"
            >
              <ScanSearch className="w-3.5 h-3.5" />
              <span>Copy Style from Image</span>
            </button>
          </div>

          {/* Preview Data Toggle, Undo/Redo & Zoom */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPreviewRealData((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                previewRealData
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
              title="Toggle between placeholder text and real Customer 01 data while designing"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{previewRealData ? 'Real ID 01' : 'Placeholder'}</span>
            </button>

            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                className="p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 rounded cursor-pointer"
                title="Undo (Ctrl+Z)"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                className="p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 rounded cursor-pointer"
                title="Redo (Ctrl+Y)"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>

            <select
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded text-slate-700 cursor-pointer"
              aria-label="Canvas Zoom"
            >
              <option value={0.55}>55%</option>
              <option value={0.76}>76%</option>
              <option value={0.95}>95%</option>
              <option value={1.15}>115%</option>
            </select>
          </div>
        </div>

        {/* Status / Instruction Banner */}
        {(statusNotice || eyedropperTarget || toolMode !== 'select') && (
          <div className="bg-slate-900 text-white text-xs px-4 py-1.5 flex items-center justify-between shrink-0">
            <span>
              {eyedropperTarget
                ? 'Eyedropper active: Click any pixel on the card image to pick its color.'
                : toolMode === 'sample-style'
                ? 'Style Sampler active: Drag a rectangle over existing text on the card to copy its color, font size, weight, and background.'
                : toolMode !== 'select'
                ? `Draw mode: Click and drag on the card to place your ${toolMode.replace('draw-', '')} box.`
                : statusNotice}
            </span>
            {(eyedropperTarget || toolMode !== 'select') && (
              <button
                type="button"
                onClick={() => {
                  setToolMode('select');
                  setEyedropperTarget(null);
                }}
                className="text-slate-300 hover:text-white underline ml-4 cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        )}

        {/* Canvas Viewport */}
        <div className="flex-1 overflow-auto bg-studio-mat flex items-center justify-center p-8 relative">
          <div
            ref={stageRef}
            onMouseDown={handleStageMouseDown}
            onMouseMove={handleStageMouseMove}
            onMouseUp={handleStageMouseUp}
            onMouseLeave={handleStageMouseUp}
            style={{
              width: Math.round(CANONICAL_CARD_WIDTH * zoom),
              height: Math.round(CANONICAL_CARD_HEIGHT * zoom),
              cursor: eyedropperTarget || toolMode !== 'select' ? 'crosshair' : 'default',
            }}
            className="relative shadow-lg bg-white select-none shrink-0"
          >
            {/* WYSIWYG Canvas Underneath */}
            <div className="absolute inset-0 pointer-events-none">
              <CardCanvasPreview
                template={template}
                side={activeSide}
                record={previewRealData ? sampleRecord : null}
                usePlaceholders={true}
                scale={1}
              />
            </div>

            {/* Empty Template Upload Prompt Overlay */}
            {!activeBgImage && toolMode === 'select' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/90 backdrop-blur-[1px] pointer-events-none p-6 text-center">
                <p className="text-sm font-semibold text-slate-900 mb-1">
                  Upload your {activeSide === 'front' ? 'Front' : 'Back'} ID Template
                </p>
                <p className="text-xs text-slate-500 max-w-sm mb-4">
                  Upload your own blank or existing ID card image, then draw named Text, Photo, QR, or Barcode boxes on top.
                </p>
                <div className="flex items-center gap-3 pointer-events-auto">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload {activeSide === 'front' ? 'Front' : 'Back'} Image</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleTemplateUpload(activeSide, f);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      onLoadSampleTemplate();
                      showToast('Loaded sample Digital ID template & 5 cards');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Load Sample ID</span>
                  </button>
                </div>
              </div>
            )}

            {/* Snap Alignment Guides */}
            {snapGuides.x !== undefined && (
              <div
                className="absolute top-0 bottom-0 w-px bg-blue-500 pointer-events-none z-20"
                style={{ left: `${(snapGuides.x / CANONICAL_CARD_WIDTH) * 100}%` }}
              />
            )}
            {snapGuides.y !== undefined && (
              <div
                className="absolute left-0 right-0 h-px bg-blue-500 pointer-events-none z-20"
                style={{ top: `${(snapGuides.y / CANONICAL_CARD_HEIGHT) * 100}%` }}
              />
            )}

            {/* Interactive Bounding Boxes */}
            {sideBoxes.map((box) => {
              const isSel = box.id === selectedBoxId;
              const leftPct = (box.x / CANONICAL_CARD_WIDTH) * 100;
              const topPct = (box.y / CANONICAL_CARD_HEIGHT) * 100;
              const wPct = (box.width / CANONICAL_CARD_WIDTH) * 100;
              const hPct = (box.height / CANONICAL_CARD_HEIGHT) * 100;

              return (
                <div
                  key={box.id}
                  onMouseDown={(e) => {
                    if (toolMode !== 'select' || eyedropperTarget) return;
                    e.stopPropagation();
                    setSelectedBoxId(box.id);
                    if (box.locked) return;
                    const pt = toCardCoords(e.clientX, e.clientY);
                    setDragState({
                      type: 'move',
                      boxId: box.id,
                      startX: pt.x,
                      startY: pt.y,
                      origBox: { x: box.x, y: box.y, width: box.width, height: box.height },
                      currentX: pt.x,
                      currentY: pt.y,
                    });
                  }}
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    width: `${wPct}%`,
                    height: `${hPct}%`,
                  }}
                  className={`absolute transition-shadow ${
                    toolMode === 'select' && !eyedropperTarget
                      ? 'cursor-move'
                      : 'pointer-events-none'
                  } ${
                    isSel
                      ? 'ring-2 ring-blue-600 bg-blue-500/5 z-20'
                      : 'ring-1 ring-slate-400/50 hover:ring-blue-400 z-10'
                  }`}
                >
                  {/* External Name Tag */}
                  <div
                    className={`absolute -top-5 left-0 px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap rounded-t pointer-events-none ${
                      isSel ? 'bg-blue-600 text-white' : 'bg-slate-800/80 text-white opacity-80'
                    }`}
                  >
                    {box.fieldName}
                  </div>

                  {/* 8 Resize Handles */}
                  {isSel &&
                    !box.locked &&
                    (['nw', 'n', 'ne', 'w', 'e', 'sw', 's', 'se'] as ResizeHandle[]).map((h) => {
                      const posClass: Record<ResizeHandle, string> = {
                        nw: '-top-1.5 -left-1.5 cursor-nwse-resize',
                        n: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize',
                        ne: '-top-1.5 -right-1.5 cursor-nesw-resize',
                        w: 'top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize',
                        e: 'top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize',
                        sw: '-bottom-1.5 -left-1.5 cursor-nesw-resize',
                        s: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize',
                        se: '-bottom-1.5 -right-1.5 cursor-nwse-resize',
                      };
                      return (
                        <div
                          key={h}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            const pt = toCardCoords(e.clientX, e.clientY);
                            setDragState({
                              type: 'resize',
                              boxId: box.id,
                              handle: h,
                              startX: pt.x,
                              startY: pt.y,
                              origBox: {
                                x: box.x,
                                y: box.y,
                                width: box.width,
                                height: box.height,
                              },
                              currentX: pt.x,
                              currentY: pt.y,
                            });
                          }}
                          className={`absolute w-3 h-3 bg-white border-2 border-blue-600 rounded-xs ${posClass[h]}`}
                        />
                      );
                    })}
                </div>
              );
            })}

            {/* Marquee Selection Box */}
            {dragState?.type === 'marquee' && (
              <div
                style={{
                  left: `${(Math.min(dragState.startX, dragState.currentX) / CANONICAL_CARD_WIDTH) * 100}%`,
                  top: `${(Math.min(dragState.startY, dragState.currentY) / CANONICAL_CARD_HEIGHT) * 100}%`,
                  width: `${(Math.abs(dragState.currentX - dragState.startX) / CANONICAL_CARD_WIDTH) * 100}%`,
                  height: `${(Math.abs(dragState.currentY - dragState.startY) / CANONICAL_CARD_HEIGHT) * 100}%`,
                }}
                className={`absolute border-2 pointer-events-none z-30 ${
                  toolMode === 'sample-style'
                    ? 'border-blue-600 bg-blue-500/15'
                    : 'border-slate-900 bg-slate-900/10'
                }`}
              />
            )}
          </div>
        </div>
      </main>

      {/* RIGHT INSPECTOR PANEL: Field Naming, Styling, Gradients, Effects */}
      <aside className="w-80 bg-white border-l border-slate-200 flex flex-col min-h-0 shrink-0">
        {!selectedBox ? (
          <div className="p-6 flex-1 flex flex-col justify-between">
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-slate-900">Box Properties & Styling</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Select any box on the card—or choose a tool above the card to draw a new Text Box, Photo Frame, QR Code, or Barcode.
              </p>

              <div className="pt-2 space-y-2 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-700">Quick Add to {activeSide}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => addQuickBox('text')}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer"
                  >
                    <Type className="w-3.5 h-3.5 text-blue-600" />
                    <span>+ Text Box</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addQuickBox('image')}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-blue-600" />
                    <span>+ Photo Box</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addQuickBox('qrcode')}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5 text-blue-600" />
                    <span>+ QR Code</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addQuickBox('barcode')}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer"
                  >
                    <Barcode className="w-3.5 h-3.5 text-blue-600" />
                    <span>+ Barcode</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addQuickBox('patch')}
                    className="col-span-2 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer"
                  >
                    <Eraser className="w-3.5 h-3.5 text-blue-600" />
                    <span>+ Clean Patch / Eraser Box</span>
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onGoToBatch}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <span>Next: Fill IDs</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <>
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">
                Edit {selectedBox.kind.toUpperCase()} Box
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => duplicateBox(selectedBox)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                  title="Duplicate Box"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteBox(selectedBox.id)}
                  className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                  title="Delete Box"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {/* External Field Name */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-800">
                  External Field Name
                </label>
                <input
                  type="text"
                  list="existing-field-names"
                  value={selectedBox.fieldName}
                  onChange={(e) =>
                    updateBox(selectedBox.id, (b) => ({ ...b, fieldName: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 text-sm font-medium bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                  placeholder="e.g., Full Name"
                />
                <datalist id="existing-field-names">
                  {uniqueFieldNames.map((fn) => (
                    <option key={fn} value={fn} />
                  ))}
                </datalist>
                <p className="text-[11px] text-slate-400 leading-snug">
                  Use the same name on two boxes (like Portrait + Thumbnail) to fill both with one input.
                </p>

                {selectedBox.kind !== 'patch' && (
                  <div className="pt-1">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Form Section / Group
                    </label>
                    <input
                      type="text"
                      list="field-group-suggestions"
                      value={selectedBox.groupName || ''}
                      onChange={(e) =>
                        updateBox(selectedBox.id, (b) => ({ ...b, groupName: e.target.value }))
                      }
                      placeholder="e.g., Personal Info, Dates, Address"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                    />
                    <datalist id="field-group-suggestions">
                      <option value="Personal Info" />
                      <option value="Dates & IDs" />
                      <option value="Address" />
                      <option value="Photos" />
                      <option value="General" />
                    </datalist>
                  </div>
                )}

                {selectedBox.kind !== 'image' && selectedBox.kind !== 'patch' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1 mt-2">
                      Preview Placeholder Text
                    </label>
                    <input
                      type="text"
                      value={selectedBox.placeholder}
                      onChange={(e) =>
                        updateBox(selectedBox.id, (b) => ({ ...b, placeholder: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                    />
                  </div>
                )}
              </div>

              {/* Coordinates & Rotation */}
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">Position & Size</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateBox(selectedBox.id, (b) => ({ ...b, zIndex: b.zIndex + 1 }))
                      }
                      className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                      title="Bring Forward"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateBox(selectedBox.id, (b) => ({
                          ...b,
                          zIndex: Math.max(0, b.zIndex - 1),
                        }))
                      }
                      className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                      title="Send Backward"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { key: 'x', label: 'X', val: selectedBox.x },
                    { key: 'y', label: 'Y', val: selectedBox.y },
                    { key: 'width', label: 'W', val: selectedBox.width },
                    { key: 'height', label: 'H', val: selectedBox.height },
                  ].map((dim) => (
                    <div key={dim.key}>
                      <span className="block text-[10px] text-slate-400 mb-0.5">{dim.label}</span>
                      <input
                        type="number"
                        value={Math.round(dim.val)}
                        onChange={(e) => {
                          const v = Number(e.target.value) || 0;
                          updateBox(selectedBox.id, (b) => ({ ...b, [dim.key]: v }));
                        }}
                        className="w-full px-1.5 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-slate-600">Rotation</span>
                  <div className="flex items-center gap-1">
                    {[-90, 0, 90].map((deg) => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() => {
                          if (selectedBox.kind === 'text') updateSelectedTextStyle({ rotation: deg });
                          else
                            updateBox(selectedBox.id, (b) => ({
                              ...b,
                              imageStyle: { ...b.imageStyle, rotation: deg },
                            }));
                        }}
                        className="px-1.5 py-0.5 text-[11px] font-mono tabular-nums bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                      >
                        {deg}°
                      </button>
                    ))}
                    <input
                      type="number"
                      value={
                        selectedBox.kind === 'text'
                          ? selectedBox.textStyle.rotation
                          : selectedBox.imageStyle.rotation
                      }
                      onChange={(e) => {
                        const deg = Number(e.target.value) || 0;
                        if (selectedBox.kind === 'text') updateSelectedTextStyle({ rotation: deg });
                        else
                          updateBox(selectedBox.id, (b) => ({
                            ...b,
                            imageStyle: { ...b.imageStyle, rotation: deg },
                          }));
                      }}
                      className="w-12 px-1.5 py-0.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded"
                    />
                  </div>
                </div>
              </div>

              {/* TEXT STYLING */}
              {selectedBox.kind === 'text' && (
                <>
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800">Typography</span>
                      <button
                        type="button"
                        onClick={() => setToolMode('sample-style')}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline cursor-pointer"
                      >
                        <ScanSearch className="w-3 h-3" />
                        <span>Sample from Image</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <select
                        value={selectedBox.textStyle.fontFamily}
                        onChange={(e) => updateSelectedTextStyle({ fontFamily: e.target.value })}
                        className="flex-1 min-w-0 px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md"
                      >
                        {(template.customFonts || []).map((cf) => (
                          <option key={cf.id} value={cf.family}>
                            ★ {cf.name} (Custom)
                          </option>
                        ))}
                        {FONT_OPTIONS.map((f) => (
                          <option key={f.value} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                      <label
                        className="px-2 py-1.5 text-[11px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer shrink-0"
                        title="Upload custom .ttf / .otf / .woff2 font"
                      >
                        + Font
                        <input
                          type="file"
                          accept=".ttf,.otf,.woff,.woff2"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleCustomFontUpload(f);
                          }}
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">
                          Font Size (px)
                        </label>
                        <input
                          type="number"
                          min={8}
                          max={140}
                          value={selectedBox.textStyle.fontSize}
                          onChange={(e) =>
                            updateSelectedTextStyle({ fontSize: Number(e.target.value) || 12 })
                          }
                          className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Weight</label>
                        <select
                          value={selectedBox.textStyle.fontWeight}
                          onChange={(e) =>
                            updateSelectedTextStyle({ fontWeight: Number(e.target.value) })
                          }
                          className="w-full px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded"
                        >
                          <option value={400}>400 Regular</option>
                          <option value={500}>500 Medium</option>
                          <option value={600}>600 SemiBold</option>
                          <option value={700}>700 Bold</option>
                          <option value={800}>800 ExtraBold</option>
                        </select>
                      </div>
                    </div>

                    {/* Formatting & Align Buttons */}
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded">
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedTextStyle({
                              fontWeight: selectedBox.textStyle.fontWeight >= 700 ? 400 : 700,
                            })
                          }
                          className={`p-1.5 rounded cursor-pointer ${
                            selectedBox.textStyle.fontWeight >= 700
                              ? 'bg-white shadow-xs text-slate-900'
                              : 'text-slate-600'
                          }`}
                          title="Bold"
                        >
                          <Bold className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedTextStyle({ italic: !selectedBox.textStyle.italic })
                          }
                          className={`p-1.5 rounded cursor-pointer ${
                            selectedBox.textStyle.italic
                              ? 'bg-white shadow-xs text-slate-900'
                              : 'text-slate-600'
                          }`}
                          title="Italic"
                        >
                          <Italic className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedTextStyle({ underline: !selectedBox.textStyle.underline })
                          }
                          className={`p-1.5 rounded cursor-pointer ${
                            selectedBox.textStyle.underline
                              ? 'bg-white shadow-xs text-slate-900'
                              : 'text-slate-600'
                          }`}
                          title="Underline"
                        >
                          <Underline className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded">
                        {(['left', 'center', 'right'] as const).map((al) => {
                          const Icon =
                            al === 'left' ? AlignLeft : al === 'center' ? AlignCenter : AlignRight;
                          return (
                            <button
                              key={al}
                              type="button"
                              onClick={() => updateSelectedTextStyle({ textAlign: al })}
                              className={`p-1.5 rounded cursor-pointer ${
                                selectedBox.textStyle.textAlign === al
                                  ? 'bg-white shadow-xs text-slate-900'
                                  : 'text-slate-600'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">
                          Vertical Align
                        </label>
                        <select
                          value={selectedBox.textStyle.verticalAlign}
                          onChange={(e) =>
                            updateSelectedTextStyle({
                              verticalAlign: e.target.value as TextStyle['verticalAlign'],
                            })
                          }
                          className="w-full px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded"
                        >
                          <option value="top">Top</option>
                          <option value="middle">Middle</option>
                          <option value="bottom">Bottom</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Text Case</label>
                        <select
                          value={selectedBox.textStyle.textTransform}
                          onChange={(e) =>
                            updateSelectedTextStyle({
                              textTransform: e.target.value as TextStyle['textTransform'],
                            })
                          }
                          className="w-full px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded"
                        >
                          <option value="none">Normal</option>
                          <option value="uppercase">UPPERCASE</option>
                          <option value="lowercase">lowercase</option>
                          <option value="capitalize">Title Case</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">
                          Letter Spacing
                        </label>
                        <input
                          type="number"
                          step={0.5}
                          value={selectedBox.textStyle.letterSpacing}
                          onChange={(e) =>
                            updateSelectedTextStyle({ letterSpacing: Number(e.target.value) || 0 })
                          }
                          className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">
                          Line Height
                        </label>
                        <input
                          type="number"
                          step={0.05}
                          min={0.8}
                          max={3}
                          value={selectedBox.textStyle.lineHeight}
                          onChange={(e) =>
                            updateSelectedTextStyle({ lineHeight: Number(e.target.value) || 1.25 })
                          }
                          className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1">
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedBox.textStyle.multiline}
                          onChange={(e) => updateSelectedTextStyle({ multiline: e.target.checked })}
                          className="rounded accent-blue-600"
                        />
                        <span>Wrap lines</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedBox.textStyle.autoShrink}
                          onChange={(e) => updateSelectedTextStyle({ autoShrink: e.target.checked })}
                          className="rounded accent-blue-600"
                        />
                        <span>Auto-shrink</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedBox.textStyle.clipToBox)}
                          onChange={(e) => updateSelectedTextStyle({ clipToBox: e.target.checked })}
                          className="rounded accent-blue-600"
                        />
                        <span>Clip edges</span>
                      </label>
                    </div>
                  </div>

                  {/* Text Color & Gradient */}
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800">Text Color</span>
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedBox.textStyle.useTextGradient}
                          onChange={(e) =>
                            updateSelectedTextStyle({ useTextGradient: e.target.checked })
                          }
                          className="rounded accent-blue-600"
                        />
                        <span>Gradient</span>
                      </label>
                    </div>

                    {!selectedBox.textStyle.useTextGradient ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={selectedBox.textStyle.color}
                            onChange={(e) => updateSelectedTextStyle({ color: e.target.value })}
                            className="w-8 h-8 rounded border border-slate-200 cursor-pointer"
                          />
                          <input
                            type="text"
                            value={selectedBox.textStyle.color}
                            onChange={(e) => updateSelectedTextStyle({ color: e.target.value })}
                            className="flex-1 px-2 py-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded"
                          />
                          <button
                            type="button"
                            onClick={() => setEyedropperTarget({ property: 'textColor' })}
                            className="p-1.5 text-slate-600 hover:bg-slate-100 border border-slate-200 rounded cursor-pointer"
                            title="Pick text color from image"
                          >
                            <Pipette className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {(template.extractedPalette || []).length > 0 && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] text-slate-400">Card Palette:</span>
                            {(template.extractedPalette || []).map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                onClick={() => updateSelectedTextStyle({ color: hex })}
                                style={{ backgroundColor: hex }}
                                className="w-4 h-4 rounded-sm border border-slate-300 cursor-pointer"
                                title={`Use ${hex}`}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex items-center gap-1">
                            <input
                              type="color"
                              value={selectedBox.textStyle.textGradientStart}
                              onChange={(e) =>
                                updateSelectedTextStyle({ textGradientStart: e.target.value })
                              }
                              className="w-7 h-7 rounded border border-slate-200 cursor-pointer"
                            />
                            <button
                              type="button"
                              onClick={() => setEyedropperTarget({ property: 'textGradStart' })}
                              className="p-1 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                              title="Pick Start Color"
                            >
                              <Pipette className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="flex items-center gap-1">
                            <input
                              type="color"
                              value={selectedBox.textStyle.textGradientEnd}
                              onChange={(e) =>
                                updateSelectedTextStyle({ textGradientEnd: e.target.value })
                              }
                              className="w-7 h-7 rounded border border-slate-200 cursor-pointer"
                            />
                            <button
                              type="button"
                              onClick={() => setEyedropperTarget({ property: 'textGradEnd' })}
                              className="p-1 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                              title="Pick End Color"
                            >
                              <Pipette className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-xs text-slate-600">
                          <span>Gradient Angle</span>
                          <span className="font-mono tabular-nums">
                            {selectedBox.textStyle.textGradientAngle}°
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={360}
                          value={selectedBox.textStyle.textGradientAngle}
                          onChange={(e) =>
                            updateSelectedTextStyle({ textGradientAngle: Number(e.target.value) })
                          }
                          className="w-full accent-blue-600"
                        />
                      </div>
                    )}
                  </div>

                  {/* Background & Gradients */}
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <span className="block text-xs font-semibold text-slate-800">
                      Box Background & Border
                    </span>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md">
                      {(['none', 'solid', 'gradient'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => updateSelectedTextStyle({ backgroundMode: mode })}
                          className={`py-1 text-xs font-medium capitalize rounded cursor-pointer ${
                            selectedBox.textStyle.backgroundMode === mode
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>

                    {selectedBox.textStyle.backgroundMode === 'solid' && (
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={selectedBox.textStyle.backgroundColor}
                          onChange={(e) =>
                            updateSelectedTextStyle({ backgroundColor: e.target.value })
                          }
                          className="w-8 h-8 rounded border border-slate-200 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={selectedBox.textStyle.backgroundColor}
                          onChange={(e) =>
                            updateSelectedTextStyle({ backgroundColor: e.target.value })
                          }
                          className="flex-1 px-2 py-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded"
                        />
                        <button
                          type="button"
                          onClick={() => setEyedropperTarget({ property: 'bgColor' })}
                          className="p-1.5 text-slate-600 hover:bg-slate-100 border border-slate-200 rounded cursor-pointer"
                          title="Pick background color from image"
                        >
                          <Pipette className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {selectedBox.textStyle.backgroundMode === 'gradient' && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex items-center gap-1">
                            <input
                              type="color"
                              value={selectedBox.textStyle.backgroundGradientStart}
                              onChange={(e) =>
                                updateSelectedTextStyle({ backgroundGradientStart: e.target.value })
                              }
                              className="w-7 h-7 rounded border border-slate-200 cursor-pointer"
                            />
                            <button
                              type="button"
                              onClick={() => setEyedropperTarget({ property: 'bgGradStart' })}
                              className="p-1 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                            >
                              <Pipette className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="flex items-center gap-1">
                            <input
                              type="color"
                              value={selectedBox.textStyle.backgroundGradientEnd}
                              onChange={(e) =>
                                updateSelectedTextStyle({ backgroundGradientEnd: e.target.value })
                              }
                              className="w-7 h-7 rounded border border-slate-200 cursor-pointer"
                            />
                            <button
                              type="button"
                              onClick={() => setEyedropperTarget({ property: 'bgGradEnd' })}
                              className="p-1 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                            >
                              <Pipette className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-xs text-slate-600">
                          <span>Angle</span>
                          <span className="font-mono tabular-nums">
                            {selectedBox.textStyle.backgroundGradientAngle}°
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={360}
                          value={selectedBox.textStyle.backgroundGradientAngle}
                          onChange={(e) =>
                            updateSelectedTextStyle({
                              backgroundGradientAngle: Number(e.target.value),
                            })
                          }
                          className="w-full accent-blue-600"
                        />
                      </div>
                    )}

                    {(selectedBox.textStyle.backgroundMode !== 'none' ||
                      selectedBox.textStyle.borderWidth > 0) && (
                      <div className="space-y-2.5 pt-1">
                        <div>
                          <span className="block text-[10px] text-slate-400 mb-1">
                            Background Size Mode
                          </span>
                          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedTextStyle({
                                  backgroundFit: 'box',
                                  backgroundPadX: 0,
                                  backgroundPadY: 0,
                                })
                              }
                              className={`py-1 text-[11px] font-medium rounded cursor-pointer ${
                                (selectedBox.textStyle.backgroundFit ?? 'box') === 'box'
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600'
                              }`}
                            >
                              Full Box
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedTextStyle({
                                  backgroundFit: 'text',
                                  backgroundPadX: 4,
                                  backgroundPadY: 2,
                                })
                              }
                              className={`py-1 text-[11px] font-medium rounded cursor-pointer ${
                                selectedBox.textStyle.backgroundFit === 'text'
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600'
                              }`}
                            >
                              Hug Letters
                            </button>
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-xs text-slate-600">
                            <span>BG Width Size</span>
                            <span className="font-mono tabular-nums">
                              {(selectedBox.textStyle.backgroundPadX ??
                                (selectedBox.textStyle.backgroundFit === 'text' ? 4 : 0)) > 0
                                ? '+'
                                : ''}
                              {selectedBox.textStyle.backgroundPadX ??
                                (selectedBox.textStyle.backgroundFit === 'text' ? 4 : 0)}
                              px
                            </span>
                          </div>
                          <input
                            type="range"
                            min={selectedBox.textStyle.backgroundFit === 'text' ? -8 : -80}
                            max={80}
                            step={1}
                            value={
                              selectedBox.textStyle.backgroundPadX ??
                              (selectedBox.textStyle.backgroundFit === 'text' ? 4 : 0)
                            }
                            onChange={(e) =>
                              updateSelectedTextStyle({
                                backgroundPadX: Number(e.target.value),
                              })
                            }
                            className="w-full accent-blue-600"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-xs text-slate-600">
                            <span>BG Height Size</span>
                            <span className="font-mono tabular-nums">
                              {(selectedBox.textStyle.backgroundPadY ??
                                (selectedBox.textStyle.backgroundFit === 'text' ? 2 : 0)) > 0
                                ? '+'
                                : ''}
                              {selectedBox.textStyle.backgroundPadY ??
                                (selectedBox.textStyle.backgroundFit === 'text' ? 2 : 0)}
                              px
                            </span>
                          </div>
                          <input
                            type="range"
                            min={selectedBox.textStyle.backgroundFit === 'text' ? -8 : -40}
                            max={60}
                            step={1}
                            value={
                              selectedBox.textStyle.backgroundPadY ??
                              (selectedBox.textStyle.backgroundFit === 'text' ? 2 : 0)
                            }
                            onChange={(e) =>
                              updateSelectedTextStyle({
                                backgroundPadY: Number(e.target.value),
                              })
                            }
                            className="w-full accent-blue-600"
                          />
                        </div>

                        {selectedBox.textStyle.backgroundMode !== 'none' && (
                          <div>
                            <div className="flex items-center justify-between text-xs text-slate-600">
                              <span>Background Opacity</span>
                              <span className="font-mono tabular-nums">
                                {Math.round(selectedBox.textStyle.backgroundOpacity * 100)}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={1}
                              step={0.05}
                              value={selectedBox.textStyle.backgroundOpacity}
                              onChange={(e) =>
                                updateSelectedTextStyle({
                                  backgroundOpacity: Number(e.target.value),
                                })
                              }
                              className="w-full accent-blue-600"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-1.5">
                      <div>
                        <span className="block text-[10px] text-slate-400">Radius</span>
                        <input
                          type="number"
                          min={0}
                          max={40}
                          value={selectedBox.textStyle.borderRadius}
                          onChange={(e) =>
                            updateSelectedTextStyle({ borderRadius: Number(e.target.value) || 0 })
                          }
                          className="w-full px-1.5 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded"
                        />
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-400">Border W</span>
                        <input
                          type="number"
                          min={0}
                          max={12}
                          value={selectedBox.textStyle.borderWidth}
                          onChange={(e) =>
                            updateSelectedTextStyle({ borderWidth: Number(e.target.value) || 0 })
                          }
                          className="w-full px-1.5 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded"
                        />
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-400">Border Col</span>
                        <input
                          type="color"
                          value={selectedBox.textStyle.borderColor}
                          onChange={(e) => updateSelectedTextStyle({ borderColor: e.target.value })}
                          className="w-full h-7 rounded border border-slate-200 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Effects: Shadow & Stroke */}
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <span className="block text-xs font-semibold text-slate-800">Text Effects</span>

                    <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                      <span>Drop Shadow</span>
                      <input
                        type="checkbox"
                        checked={selectedBox.textStyle.shadowEnabled}
                        onChange={(e) =>
                          updateSelectedTextStyle({ shadowEnabled: e.target.checked })
                        }
                        className="rounded accent-blue-600"
                      />
                    </label>
                    {selectedBox.textStyle.shadowEnabled && (
                      <div className="grid grid-cols-4 gap-1.5 pl-2">
                        <input
                          type="color"
                          value={
                            selectedBox.textStyle.shadowColor.startsWith('#')
                              ? selectedBox.textStyle.shadowColor
                              : '#000000'
                          }
                          onChange={(e) => updateSelectedTextStyle({ shadowColor: e.target.value })}
                          className="w-full h-7 rounded border border-slate-200 cursor-pointer"
                          title="Shadow Color"
                        />
                        <input
                          type="number"
                          value={selectedBox.textStyle.shadowBlur}
                          onChange={(e) =>
                            updateSelectedTextStyle({ shadowBlur: Number(e.target.value) || 0 })
                          }
                          className="px-1 py-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded"
                          title="Blur"
                        />
                        <input
                          type="number"
                          value={selectedBox.textStyle.shadowOffsetX}
                          onChange={(e) =>
                            updateSelectedTextStyle({ shadowOffsetX: Number(e.target.value) || 0 })
                          }
                          className="px-1 py-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded"
                          title="Offset X"
                        />
                        <input
                          type="number"
                          value={selectedBox.textStyle.shadowOffsetY}
                          onChange={(e) =>
                            updateSelectedTextStyle({ shadowOffsetY: Number(e.target.value) || 0 })
                          }
                          className="px-1 py-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded"
                          title="Offset Y"
                        />
                      </div>
                    )}

                    <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                      <span>Text Outline / Stroke</span>
                      <input
                        type="checkbox"
                        checked={selectedBox.textStyle.strokeEnabled}
                        onChange={(e) =>
                          updateSelectedTextStyle({ strokeEnabled: e.target.checked })
                        }
                        className="rounded accent-blue-600"
                      />
                    </label>
                    {selectedBox.textStyle.strokeEnabled && (
                      <div className="grid grid-cols-2 gap-2 pl-2">
                        <input
                          type="color"
                          value={selectedBox.textStyle.strokeColor}
                          onChange={(e) => updateSelectedTextStyle({ strokeColor: e.target.value })}
                          className="w-full h-7 rounded border border-slate-200 cursor-pointer"
                        />
                        <input
                          type="number"
                          min={0.5}
                          max={10}
                          step={0.5}
                          value={selectedBox.textStyle.strokeWidth}
                          onChange={(e) =>
                            updateSelectedTextStyle({ strokeWidth: Number(e.target.value) || 1 })
                          }
                          className="px-2 py-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded"
                        />
                      </div>
                    )}

                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-600 mb-1">
                        <span>Opacity</span>
                        <span className="font-mono tabular-nums">
                          {Math.round(selectedBox.textStyle.opacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={selectedBox.textStyle.opacity}
                        onChange={(e) =>
                          updateSelectedTextStyle({ opacity: Number(e.target.value) })
                        }
                        className="w-full accent-blue-600"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={applyTextStyleToAll}
                      className="w-full py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                    >
                      Apply Font & Color to All Text Boxes
                    </button>
                  </div>
                </>
              )}

              {/* PATCH / ERASER BOX STYLING */}
              {selectedBox.kind === 'patch' && (
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">
                      Clean Patch Fill
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        const bgSrc =
                          activeSide === 'front' ? template.frontImage : template.backImage;
                        if (!bgSrc) return;
                        const matched = await sampleSurroundingPatchStyle(
                          bgSrc,
                          CANONICAL_CARD_WIDTH,
                          CANONICAL_CARD_HEIGHT,
                          selectedBox.x,
                          selectedBox.y,
                          selectedBox.width,
                          selectedBox.height
                        );
                        updateSelectedTextStyle({
                          backgroundMode: matched.isGradient ? 'gradient' : 'solid',
                          backgroundColor: matched.backgroundColor,
                          backgroundGradientStart: matched.backgroundGradientStart,
                          backgroundGradientEnd: matched.backgroundGradientEnd,
                          backgroundOpacity: 1,
                        });
                        showToast('Matched surrounding card background');
                      }}
                      className="text-[11px] font-medium text-blue-600 hover:underline cursor-pointer"
                    >
                      Auto-Match Background
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
                    {(['solid', 'gradient'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => updateSelectedTextStyle({ backgroundMode: mode })}
                        className={`py-1 text-xs font-medium capitalize rounded cursor-pointer ${
                          selectedBox.textStyle.backgroundMode === mode
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>

                  {selectedBox.textStyle.backgroundMode === 'solid' ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={selectedBox.textStyle.backgroundColor}
                          onChange={(e) =>
                            updateSelectedTextStyle({ backgroundColor: e.target.value })
                          }
                          className="w-8 h-8 rounded border border-slate-200 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={selectedBox.textStyle.backgroundColor}
                          onChange={(e) =>
                            updateSelectedTextStyle({ backgroundColor: e.target.value })
                          }
                          className="flex-1 px-2 py-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded"
                        />
                        <button
                          type="button"
                          onClick={() => setEyedropperTarget({ property: 'bgColor' })}
                          className="p-1.5 text-slate-600 hover:bg-slate-100 border border-slate-200 rounded cursor-pointer"
                        >
                          <Pipette className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {(template.extractedPalette || []).length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] text-slate-400">Card Palette:</span>
                          {(template.extractedPalette || []).map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => updateSelectedTextStyle({ backgroundColor: hex })}
                              style={{ backgroundColor: hex }}
                              className="w-4 h-4 rounded-sm border border-slate-300 cursor-pointer"
                              title={`Use ${hex}`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex items-center gap-1">
                        <input
                          type="color"
                          value={selectedBox.textStyle.backgroundGradientStart}
                          onChange={(e) =>
                            updateSelectedTextStyle({ backgroundGradientStart: e.target.value })
                          }
                          className="w-7 h-7 rounded border border-slate-200 cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() => setEyedropperTarget({ property: 'bgGradStart' })}
                          className="p-1 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                        >
                          <Pipette className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <input
                          type="color"
                          value={selectedBox.textStyle.backgroundGradientEnd}
                          onChange={(e) =>
                            updateSelectedTextStyle({ backgroundGradientEnd: e.target.value })
                          }
                          className="w-7 h-7 rounded border border-slate-200 cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() => setEyedropperTarget({ property: 'bgGradEnd' })}
                          className="p-1 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                        >
                          <Pipette className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* IMAGE / QR / BARCODE STYLING */}
              {(selectedBox.kind === 'image' ||
                selectedBox.kind === 'qrcode' ||
                selectedBox.kind === 'barcode') && (
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <span className="block text-xs font-semibold text-slate-800">
                    Image & Frame Style
                  </span>

                  {selectedBox.kind === 'image' && (
                    <>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">Fit Mode</label>
                        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded">
                          {(['cover', 'contain', 'fill'] as const).map((fit) => (
                            <button
                              key={fit}
                              type="button"
                              onClick={() =>
                                updateBox(selectedBox.id, (b) => ({
                                  ...b,
                                  imageStyle: { ...b.imageStyle, objectFit: fit },
                                }))
                              }
                              className={`py-1 text-xs font-medium capitalize rounded cursor-pointer ${
                                selectedBox.imageStyle.objectFit === fit
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600'
                              }`}
                            >
                              {fit}
                            </button>
                          ))}
                        </div>
                      </div>

                      <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                        <span>Grayscale (Black & White)</span>
                        <input
                          type="checkbox"
                          checked={selectedBox.imageStyle.grayscale}
                          onChange={(e) =>
                            updateBox(selectedBox.id, (b) => ({
                              ...b,
                              imageStyle: { ...b.imageStyle, grayscale: e.target.checked },
                            }))
                          }
                          className="rounded accent-blue-600"
                        />
                      </label>

                      <div>
                        <div className="flex justify-between text-xs text-slate-600 mb-1">
                          <span>Brightness</span>
                          <span className="font-mono tabular-nums">
                            {selectedBox.imageStyle.brightness}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={60}
                          max={140}
                          value={selectedBox.imageStyle.brightness}
                          onChange={(e) =>
                            updateBox(selectedBox.id, (b) => ({
                              ...b,
                              imageStyle: {
                                ...b.imageStyle,
                                brightness: Number(e.target.value),
                              },
                            }))
                          }
                          className="w-full accent-blue-600"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-xs text-slate-600 mb-1">
                          <span>Contrast</span>
                          <span className="font-mono tabular-nums">
                            {selectedBox.imageStyle.contrast}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={60}
                          max={150}
                          value={selectedBox.imageStyle.contrast}
                          onChange={(e) =>
                            updateBox(selectedBox.id, (b) => ({
                              ...b,
                              imageStyle: {
                                ...b.imageStyle,
                                contrast: Number(e.target.value),
                              },
                            }))
                          }
                          className="w-full accent-blue-600"
                        />
                      </div>
                    </>
                  )}

                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <span className="block text-[10px] text-slate-400">Radius</span>
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={selectedBox.imageStyle.borderRadius}
                        onChange={(e) =>
                          updateBox(selectedBox.id, (b) => ({
                            ...b,
                            imageStyle: {
                              ...b.imageStyle,
                              borderRadius: Number(e.target.value) || 0,
                            },
                          }))
                        }
                        className="w-full px-1.5 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded"
                      />
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">Border W</span>
                      <input
                        type="number"
                        min={0}
                        max={12}
                        value={selectedBox.imageStyle.borderWidth}
                        onChange={(e) =>
                          updateBox(selectedBox.id, (b) => ({
                            ...b,
                            imageStyle: {
                              ...b.imageStyle,
                              borderWidth: Number(e.target.value) || 0,
                            },
                          }))
                        }
                        className="w-full px-1.5 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded"
                      />
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">Border Col</span>
                      <input
                        type="color"
                        value={selectedBox.imageStyle.borderColor}
                        onChange={(e) =>
                          updateBox(selectedBox.id, (b) => ({
                            ...b,
                            imageStyle: { ...b.imageStyle, borderColor: e.target.value },
                          }))
                        }
                        className="w-full h-7 rounded border border-slate-200 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 border-t border-slate-200">
              <button
                type="button"
                onClick={onGoToBatch}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <span>Done Designing · Fill 5 IDs</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
};
