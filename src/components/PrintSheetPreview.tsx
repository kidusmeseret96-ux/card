import React, { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  FlipHorizontal2,
  FolderArchive,
  Printer,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_PRINT_FINISH,
  DEFAULT_SHEET_CONFIG,
  IdRecord,
  IdTemplate,
  PRINT_FINISH_PRESETS,
  PrintFinishConfig,
  SheetConfig,
} from '../types/idStudio';
import { renderPrintSheetToCanvas } from '../utils/canvasRenderer';

interface PrintSheetPreviewProps {
  template: IdTemplate;
  records: IdRecord[];
  sheetConfig: SheetConfig;
  onChangeSheetConfig: (updater: (prev: SheetConfig) => SheetConfig) => void;
  onBackToBatch: () => void;
  onEditRecord: (recordIndex: number) => void;
  onDownloadPng: (mirrored: boolean, sheetStartIndex?: number) => void;
  isExporting: boolean;
}

export const PrintSheetPreview: React.FC<PrintSheetPreviewProps> = ({
  template,
  records,
  sheetConfig,
  onChangeSheetConfig,
  onBackToBatch,
  onEditRecord,
  onDownloadPng,
  isExporting,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [activeSheetIndex, setActiveSheetIndex] = useState(0);
  const [includedRows, setIncludedRows] = useState<boolean[]>(() =>
    records.map(() => true)
  );
  const [previewMirrored, setPreviewMirrored] = useState<boolean>(true);
  const [zoomMode, setZoomMode] = useState<'fit' | number>('fit');
  const [isRendering, setIsRendering] = useState(false);
  const [isZipping, setIsZipping] = useState(false);

  const totalSheets = Math.max(1, Math.ceil(records.length / 5));
  const safeSheetIdx = Math.min(activeSheetIndex, totalSheets - 1);
  const sheetStart = safeSheetIdx * 5;
  const sheetRecords = records.slice(sheetStart, sheetStart + 5);

  useEffect(() => {
    setIncludedRows((prev) =>
      records.map((_, i) => (prev[i] !== undefined ? prev[i] : true))
    );
  }, [records.length]);

  useEffect(() => {
    let active = true;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const render = async () => {
      setIsRendering(true);
      await renderPrintSheetToCanvas(
        canvas,
        template,
        records,
        {
          ...sheetConfig,
          mirrorHorizontal: previewMirrored,
        },
        includedRows,
        sheetStart
      );
      if (active) setIsRendering(false);
    };

    void render();
    return () => {
      active = false;
    };
  }, [template, records, sheetConfig, includedRows, previewMirrored, sheetStart]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickY = ((e.clientY - rect.top) / rect.height) * sheetConfig.sheetHeight;

    for (let r = 0; r < sheetRecords.length; r++) {
      const top = sheetConfig.marginTop + r * (sheetConfig.cardHeight + sheetConfig.gapY);
      const bottom = top + sheetConfig.cardHeight;
      if (clickY >= top && clickY <= bottom) {
        onEditRecord(sheetStart + r);
        return;
      }
    }
  };

  const handleDownloadAllZip = async () => {
    setIsZipping(true);
    try {
      const zip = new JSZip();
      const offscreen = document.createElement('canvas');
      const slug = (template.name || 'id_sheet')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');

      for (let s = 0; s < totalSheets; s++) {
        await renderPrintSheetToCanvas(
          offscreen,
          template,
          records,
          { ...sheetConfig, mirrorHorizontal: true },
          includedRows,
          s * 5
        );
        const blob = await new Promise<Blob | null>((res) =>
          offscreen.toBlob((b) => res(b), 'image/png')
        );
        if (blob) {
          zip.file(`${slug}_sheet_${s + 1}_mirrored_2480x3508.png`, blob);
        }
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug}_all_${totalSheets}_sheets.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setIsZipping(false);
    }
  };

  const handleExportChecklist = () => {
    const lines: string[] = [
      `CardPress Studio — Batch Order Checklist`,
      `Template: ${template.name}`,
      `Total IDs: ${records.length} (${totalSheets} A4 Sheet${totalSheets === 1 ? '' : 's'})`,
      `Generated: ${new Date().toLocaleString()}`,
      `--------------------------------------------------`,
      '',
    ];

    records.forEach((rec, idx) => {
      const sheetNum = Math.floor(idx / 5) + 1;
      const rowNum = (idx % 5) + 1;
      const textEntries = Object.entries(rec.values)
        .filter(([, v]) => v && !v.startsWith('data:image'))
        .map(([k, v]) => `${k}: ${v.replace(/\n/g, ' / ')}`);
      lines.push(
        `ID ${String(idx + 1).padStart(2, '0')} [Sheet ${sheetNum}, Row ${rowNum}]`
      );
      if (textEntries.length === 0) {
        lines.push('  (Empty)');
      } else {
        textEntries.forEach((entry) => lines.push(`  ${entry}`));
      }
      lines.push('');
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `batch_checklist_${records.length}_ids.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden bg-slate-50">
      {/* LEFT CONTROLS SIDEBAR */}
      <aside className="w-80 bg-white border-r border-slate-200 flex flex-col min-h-0 shrink-0">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">A4 Print Sheet Setup</h2>
            <p className="text-xs text-slate-400 font-mono tabular-nums">
              {sheetConfig.sheetWidth} × {sheetConfig.sheetHeight} px · 300 DPI
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToBatch}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Edit IDs</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Multi-Sheet Switcher */}
          {totalSheets > 1 && (
            <div className="flex items-center justify-between p-2 bg-slate-100 rounded-lg">
              <button
                type="button"
                disabled={safeSheetIdx === 0}
                onClick={() => setActiveSheetIndex((i) => Math.max(0, i - 1))}
                className="p-1 text-slate-700 hover:bg-white rounded disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold text-slate-900 tabular-nums">
                Sheet {safeSheetIdx + 1} of {totalSheets} (IDs {sheetStart + 1}–
                {Math.min(sheetStart + 5, records.length)})
              </span>
              <button
                type="button"
                disabled={safeSheetIdx >= totalSheets - 1}
                onClick={() =>
                  setActiveSheetIndex((i) => Math.min(totalSheets - 1, i + 1))
                }
                className="p-1 text-slate-700 hover:bg-white rounded disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Preview Orientation Toggle */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-800">
              Preview Orientation
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setPreviewMirrored(true)}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  previewMirrored
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Mirrored (Print)
              </button>
              <button
                type="button"
                onClick={() => setPreviewMirrored(false)}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  !previewMirrored
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Normal (Proof)
              </button>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Click any card directly on the sheet preview to jump back and edit its text or photo.
            </p>
          </div>

          {/* Print Finish & Image Effects (13 Presets + Fine Sliders) */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            {(() => {
              const finish: PrintFinishConfig = sheetConfig.finish ?? DEFAULT_PRINT_FINISH;
              const updateFinish = (patch: Partial<PrintFinishConfig>) => {
                onChangeSheetConfig((prev) => ({
                  ...prev,
                  finish: {
                    ...(prev.finish ?? DEFAULT_PRINT_FINISH),
                    presetId: 'custom',
                    ...patch,
                  },
                }));
              };

              return (
                <>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                      <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                      <span>Print Finish & Effects</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeSheetConfig((p) => ({ ...p, finish: { ...DEFAULT_PRINT_FINISH } }))
                      }
                      className="text-[11px] text-blue-600 hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {PRINT_FINISH_PRESETS.map((preset) => {
                      const isActive = finish.presetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            onChangeSheetConfig((prev) => ({
                              ...prev,
                              finish: { ...preset.config },
                            }))
                          }
                          className={`px-2 py-1.5 text-[11px] font-medium rounded-md border text-left truncate transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2 pt-1">
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span>Sharpness (Crisp Text & Photo)</span>
                        <span className="font-mono tabular-nums">{finish.sharpness}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={finish.sharpness}
                        onChange={(e) => updateFinish({ sharpness: Number(e.target.value) })}
                        className="w-full accent-blue-600"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span>Gloss / Sheen Highlight</span>
                        <span className="font-mono tabular-nums">{finish.glossSheen}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={finish.glossSheen}
                        onChange={(e) => updateFinish({ glossSheen: Number(e.target.value) })}
                        className="w-full accent-blue-600"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span>Contrast</span>
                        <span className="font-mono tabular-nums">{finish.contrast}%</span>
                      </div>
                      <input
                        type="range"
                        min={70}
                        max={150}
                        value={finish.contrast}
                        onChange={(e) => updateFinish({ contrast: Number(e.target.value) })}
                        className="w-full accent-blue-600"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span>Brightness</span>
                        <span className="font-mono tabular-nums">{finish.brightness}%</span>
                      </div>
                      <input
                        type="range"
                        min={70}
                        max={140}
                        value={finish.brightness}
                        onChange={(e) => updateFinish({ brightness: Number(e.target.value) })}
                        className="w-full accent-blue-600"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span>Color Saturation</span>
                        <span className="font-mono tabular-nums">{finish.saturation}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={160}
                        value={finish.saturation}
                        onChange={(e) => updateFinish({ saturation: Number(e.target.value) })}
                        className="w-full accent-blue-600"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span>Tone (Cool ↔ Warm)</span>
                        <span className="font-mono tabular-nums">
                          {finish.warmth > 0 ? `+${finish.warmth}` : finish.warmth}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-30}
                        max={30}
                        value={finish.warmth}
                        onChange={(e) => updateFinish({ warmth: Number(e.target.value) })}
                        className="w-full accent-blue-600"
                      />
                    </div>

                    <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer pt-0.5">
                      <span>Black & White Print Mode</span>
                      <input
                        type="checkbox"
                        checked={Boolean(finish.grayscale)}
                        onChange={(e) => updateFinish({ grayscale: e.target.checked })}
                        className="rounded accent-blue-600"
                      />
                    </label>
                  </div>
                </>
              );
            })()}
          </div>

          {/* Card Slots Included on This Sheet */}
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <span className="block text-xs font-semibold text-slate-800">
              Sheet {safeSheetIdx + 1} Rows (Click checkbox to toggle)
            </span>
            <div className="space-y-1.5">
              {sheetRecords.map((rec, localIdx) => {
                const globalIdx = sheetStart + localIdx;
                const firstVal =
                  Object.values(rec.values).find((v) => v && !v.startsWith('data:image')) ||
                  `Slot ${String(globalIdx + 1).padStart(2, '0')}`;
                return (
                  <label
                    key={rec.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border border-slate-200 bg-slate-50/70 text-xs cursor-pointer hover:bg-slate-100/70"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={includedRows[globalIdx] !== false}
                        onChange={(e) => {
                          const next = [...includedRows];
                          next[globalIdx] = e.target.checked;
                          setIncludedRows(next);
                        }}
                        className="rounded accent-blue-600"
                      />
                      <span className="font-mono font-semibold text-slate-700 tabular-nums shrink-0">
                        {String(globalIdx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-slate-600 truncate">{firstVal}</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        onEditRecord(globalIdx);
                      }}
                      className="text-[11px] text-blue-600 hover:underline shrink-0 cursor-pointer"
                    >
                      Edit
                    </button>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Sheet Geometry Calibration */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">Sheet Layout Geometry</span>
              <button
                type="button"
                onClick={() => onChangeSheetConfig(() => ({ ...DEFAULT_SHEET_CONFIG }))}
                className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Exact A4</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="block text-[10px] text-slate-400 mb-0.5">Front Width (px)</span>
                <input
                  type="number"
                  value={sheetConfig.frontWidth}
                  onChange={(e) =>
                    onChangeSheetConfig((p) => ({
                      ...p,
                      frontWidth: Math.max(400, Number(e.target.value) || 1073),
                    }))
                  }
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded"
                />
              </div>
              <div>
                <span className="block text-[10px] text-slate-400 mb-0.5">Back Width (px)</span>
                <input
                  type="number"
                  value={sheetConfig.backWidth}
                  onChange={(e) =>
                    onChangeSheetConfig((p) => ({
                      ...p,
                      backWidth: Math.max(400, Number(e.target.value) || 1053),
                    }))
                  }
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded"
                />
              </div>
              <div>
                <span className="block text-[10px] text-slate-400 mb-0.5">Card Height (px)</span>
                <input
                  type="number"
                  value={sheetConfig.cardHeight}
                  onChange={(e) =>
                    onChangeSheetConfig((p) => ({
                      ...p,
                      cardHeight: Math.max(250, Number(e.target.value) || 662),
                    }))
                  }
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded"
                />
              </div>
              <div>
                <span className="block text-[10px] text-slate-400 mb-0.5">Row Gap (px)</span>
                <input
                  type="number"
                  value={sheetConfig.gapY}
                  onChange={(e) =>
                    onChangeSheetConfig((p) => ({
                      ...p,
                      gapY: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded"
                />
              </div>
              <div>
                <span className="block text-[10px] text-slate-400 mb-0.5">Side Margin (px)</span>
                <input
                  type="number"
                  value={sheetConfig.marginX}
                  onChange={(e) =>
                    onChangeSheetConfig((p) => ({
                      ...p,
                      marginX: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded"
                />
              </div>
              <div>
                <span className="block text-[10px] text-slate-400 mb-0.5">Top Margin (px)</span>
                <input
                  type="number"
                  value={sheetConfig.marginTop}
                  onChange={(e) =>
                    onChangeSheetConfig((p) => ({
                      ...p,
                      marginTop: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded"
                />
              </div>
              <div>
                <span className="block text-[10px] text-slate-400 mb-0.5">Center Gap (px)</span>
                <input
                  type="number"
                  value={sheetConfig.gapX}
                  onChange={(e) =>
                    onChangeSheetConfig((p) => ({
                      ...p,
                      gapX: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded"
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <span className="block text-[10px] text-slate-400 mb-0.5">Front R</span>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={sheetConfig.frontCornerRadius}
                    onChange={(e) =>
                      onChangeSheetConfig((p) => ({
                        ...p,
                        frontCornerRadius: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full px-1.5 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded"
                  />
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400 mb-0.5">Back R</span>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={sheetConfig.backCornerRadius}
                    onChange={(e) =>
                      onChangeSheetConfig((p) => ({
                        ...p,
                        backCornerRadius: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full px-1.5 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded"
                  />
                </div>
              </div>
            </div>

            <div>
              <span className="block text-[10px] text-slate-400 mb-1">
                Normal Side Order (before mirroring)
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
                <button
                  type="button"
                  onClick={() =>
                    onChangeSheetConfig((p) => ({ ...p, frontSidePosition: 'left' }))
                  }
                  className={`py-1 text-[11px] font-medium rounded cursor-pointer ${
                    sheetConfig.frontSidePosition === 'left'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Front L · Back R
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeSheetConfig((p) => ({ ...p, frontSidePosition: 'right' }))
                  }
                  className={`py-1 text-[11px] font-medium rounded cursor-pointer ${
                    sheetConfig.frontSidePosition === 'right'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Back L · Front R
                </button>
              </div>
            </div>

            <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer pt-1">
              <span>Show Cut Guides</span>
              <input
                type="checkbox"
                checked={sheetConfig.showCutGuides}
                onChange={(e) =>
                  onChangeSheetConfig((p) => ({ ...p, showCutGuides: e.target.checked }))
                }
                className="rounded accent-blue-600"
              />
            </label>
          </div>
        </div>

        {/* Download & Print Actions */}
        <div className="p-4 border-t border-slate-200 space-y-2 bg-slate-50">
          <button
            type="button"
            disabled={isExporting}
            onClick={() => onDownloadPng(true, sheetStart)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
            <span>
              {isExporting
                ? 'Rendering...'
                : `Download Sheet ${safeSheetIdx + 1} Mirrored PNG`}
            </span>
          </button>

          {totalSheets > 1 && (
            <button
              type="button"
              disabled={isZipping}
              onClick={() => void handleDownloadAllZip()}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              <FolderArchive className="w-3.5 h-3.5" />
              <span>
                {isZipping
                  ? 'Creating ZIP...'
                  : `Download All ${totalSheets} Sheets (.ZIP)`}
              </span>
            </button>
          )}

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={isExporting}
              onClick={() => onDownloadPng(false, sheetStart)}
              className="inline-flex items-center justify-center gap-1 px-2 py-2 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>Normal</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-1 px-2 py-2 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer"
            >
              <Printer className="w-3 h-3" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={handleExportChecklist}
              className="inline-flex items-center justify-center gap-1 px-2 py-2 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer"
              title="Download customer order checklist (.txt)"
            >
              <FileText className="w-3 h-3" />
              <span>List</span>
            </button>
          </div>
        </div>
      </aside>

      {/* RIGHT SHEET VIEWPORT */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-studio-mat">
        <div className="h-12 bg-white border-b border-slate-200 px-5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="font-semibold text-slate-900">
              {previewMirrored ? 'Print-Ready Mirrored A4 Sheet' : 'Normal Reading Proof Sheet'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-500">
              {sheetConfig.sheetWidth}×{sheetConfig.sheetHeight}px
            </span>
            {isRendering && <span className="text-blue-600">Updating...</span>}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'fit', label: 'Fit Page' },
                { id: 0.35, label: '35%' },
                { id: 0.55, label: '55%' },
                { id: 1, label: '100%' },
              ] as const
            ).map((z) => (
              <button
                key={String(z.id)}
                type="button"
                onClick={() => setZoomMode(z.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  zoomMode === z.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {z.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-auto p-8 flex justify-center items-start">
          <div
            id="print-sheet-target"
            className="bg-white shadow-xl border border-slate-300/80 shrink-0"
            style={
              zoomMode === 'fit'
                ? {
                    height: 'calc(100vh - 160px)',
                    aspectRatio: `${sheetConfig.sheetWidth} / ${sheetConfig.sheetHeight}`,
                  }
                : {
                    width: Math.round(sheetConfig.sheetWidth * zoomMode),
                    height: Math.round(sheetConfig.sheetHeight * zoomMode),
                  }
            }
          >
            <canvas
              ref={canvasRef}
              onClick={handleCanvasClick}
              title="Click any card to edit it in Batch Fill"
              className="w-full h-full block cursor-pointer"
            />
          </div>
        </div>
      </main>
    </div>
  );
};
