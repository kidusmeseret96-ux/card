import React, { useRef, useState } from 'react';
import { Check, Layers, Plus, Scissors, Trash2, Upload, X } from 'lucide-react';
import { ExtractionRegion } from '../types/idStudio';
import { RenderedDocumentPage, loadFileAsImagePages } from '../utils/pdfExtractor';

interface DocumentExtractorModalProps {
  isOpen: boolean;
  imageFieldNames: string[];
  activeRecordIndex: number;
  totalRecords: number;
  savedRegions: ExtractionRegion[];
  onSaveRegions: (regions: ExtractionRegion[]) => void;
  onApplyCroppedImage: (recordIndex: number, fieldName: string, dataUrl: string) => void;
  onClose: () => void;
}

async function cropPageRegion(
  page: RenderedDocumentPage,
  xPct: number,
  yPct: number,
  wPct: number,
  hPct: number
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const sx = Math.max(0, Math.round((xPct / 100) * img.naturalWidth));
      const sy = Math.max(0, Math.round((yPct / 100) * img.naturalHeight));
      const sw = Math.max(4, Math.round((wPct / 100) * img.naturalWidth));
      const sh = Math.max(4, Math.round((hPct / 100) * img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = sw;
      c.height = sh;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      }
      resolve(c.toDataURL('image/png'));
    };
    img.src = page.dataUrl;
  });
}

export const DocumentExtractorModal: React.FC<DocumentExtractorModalProps> = ({
  isOpen,
  imageFieldNames,
  activeRecordIndex,
  totalRecords,
  savedRegions,
  onSaveRegions,
  onApplyCroppedImage,
  onClose,
}) => {
  const [pages, setPages] = useState<RenderedDocumentPage[]>([]);
  const [activePageIdx, setActivePageIdx] = useState(0);
  const [targetField, setTargetField] = useState<string>(imageFieldNames[0] || 'Member Photo');
  const [selection, setSelection] = useState<{ x: number; y: number; w: number; h: number } | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  if (!isOpen) return null;

  const activePage = pages[activePageIdx] || null;

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setIsLoading(true);
    setStatusMsg(null);
    try {
      const all: RenderedDocumentPage[] = [];
      for (const file of Array.from(fileList)) {
        const rendered = await loadFileAsImagePages(file);
        all.push(...rendered);
      }
      setPages(all);
      setActivePageIdx(0);
      setSelection(null);
      setStatusMsg(`Loaded ${all.length} page(s) from ${fileList.length} file(s).`);
    } catch {
      setStatusMsg('Failed to read one or more files. Please use PDF, PNG, or JPG.');
    } finally {
      setIsLoading(false);
    }
  };

  const toPct = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return { x: 0, y: 0 };
    const r = el.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)),
      y: Math.max(0, Math.min(100, ((clientY - r.top) / r.height) * 100)),
    };
  };

  const handleApplyCropToActive = async () => {
    if (!activePage || !selection || selection.w < 1 || selection.h < 1) return;
    const cropped = await cropPageRegion(
      activePage,
      selection.x,
      selection.y,
      selection.w,
      selection.h
    );
    onApplyCroppedImage(activeRecordIndex, targetField, cropped);
    setStatusMsg(`Extracted "${targetField}" into ID 0${activeRecordIndex + 1}`);
  };

  const handleSavePresetRegion = () => {
    if (!selection || selection.w < 1 || selection.h < 1) return;
    const newRegion: ExtractionRegion = {
      id: `reg_${Date.now()}`,
      label: targetField,
      targetFieldName: targetField,
      xPct: selection.x,
      yPct: selection.y,
      wPct: selection.w,
      hPct: selection.h,
    };
    const filtered = savedRegions.filter((r) => r.targetFieldName !== targetField);
    onSaveRegions([...filtered, newRegion]);
    setStatusMsg(`Saved 1-click crop region for "${targetField}"`);
  };

  const handleBulkApplySavedRegions = async () => {
    if (pages.length === 0 || savedRegions.length === 0) return;
    setIsLoading(true);
    let count = 0;
    const limit = Math.min(pages.length, totalRecords);
    for (let i = 0; i < limit; i++) {
      const page = pages[i];
      for (const reg of savedRegions) {
        const cropped = await cropPageRegion(page, reg.xPct, reg.yPct, reg.wPct, reg.hPct);
        onApplyCroppedImage(i, reg.targetFieldName, cropped);
        count++;
      }
    }
    setIsLoading(false);
    setStatusMsg(
      `Extracted ${count} image(s) across ${limit} ID card(s) using saved regions!`
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-5">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              ID Document & PDF Extractor (Bulk 5-File Support)
            </h2>
            <p className="text-xs text-slate-400">
              Drop up to 5+ customer PDFs or screenshots, crop Portrait/QR/Barcode regions, or save regions for 1-click bulk extraction
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left Rail */}
          <aside className="w-72 border-r border-slate-200 p-4 flex flex-col gap-4 overflow-y-auto shrink-0 bg-slate-50/60">
            <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-lg bg-white cursor-pointer text-center transition-colors">
              <Upload className="w-5 h-5 text-blue-600 mb-1.5" />
              <span className="text-xs font-semibold text-slate-800">
                Drop 1–5+ PDFs or Images
              </span>
              <span className="text-[11px] text-slate-400 mt-0.5">
                Supports Fayda PDFs, PNG, JPG
              </span>
              <input
                type="file"
                multiple
                accept=".pdf,image/*"
                className="hidden"
                onChange={(e) => void handleFilesSelected(e.target.files)}
              />
            </label>

            {pages.length > 0 && (
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-700">
                  Loaded Files ({pages.length})
                </span>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {pages.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setActivePageIdx(idx)}
                      className={`w-full text-left px-2.5 py-1.5 rounded text-xs truncate cursor-pointer border ${
                        idx === activePageIdx
                          ? 'bg-blue-50 border-blue-300 text-slate-900 font-medium'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <span className="font-mono tabular-nums mr-1.5 text-slate-400">
                        0{idx + 1}
                      </span>
                      {p.fileName}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-slate-200">
              <label className="block text-xs font-semibold text-slate-700">
                Target Image Field
              </label>
              <select
                value={targetField}
                onChange={(e) => setTargetField(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
              >
                {(imageFieldNames.length > 0 ? imageFieldNames : ['Member Photo']).map((fn) => (
                  <option key={fn} value={fn}>
                    {fn}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={!activePage || !selection}
                onClick={() => void handleApplyCropToActive()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 rounded-md cursor-pointer"
              >
                <Scissors className="w-3.5 h-3.5" />
                <span>Send Crop to ID 0{activeRecordIndex + 1}</span>
              </button>

              <button
                type="button"
                disabled={!selection}
                onClick={handleSavePresetRegion}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 disabled:opacity-40 rounded-md cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Save Region for 1-Click Reuse</span>
              </button>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Saved Regions ({savedRegions.length})
                </span>
              </div>
              {savedRegions.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Draw a box over a portrait or QR code and click "Save Region" to reuse across batches.
                </p>
              ) : (
                <div className="space-y-1">
                  {savedRegions.map((reg) => (
                    <div
                      key={reg.id}
                      className="flex items-center justify-between px-2 py-1.5 bg-white border border-slate-200 rounded text-xs"
                    >
                      <span className="truncate font-medium text-slate-700">
                        {reg.targetFieldName}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onSaveRegions(savedRegions.filter((r) => r.id !== reg.id))
                        }
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    disabled={pages.length === 0 || isLoading}
                    onClick={() => void handleBulkApplySavedRegions()}
                    className="w-full mt-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-md cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>
                      Bulk Extract to IDs 01–0{Math.min(pages.length, totalRecords)}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </aside>

          {/* Right: Interactive Crop Stage */}
          <main className="flex-1 bg-studio-mat overflow-auto p-6 flex flex-col items-center justify-center relative">
            {statusMsg && (
              <div className="mb-3 px-3 py-1.5 bg-slate-900 text-white text-xs rounded-md">
                {statusMsg}
              </div>
            )}

            {isLoading && (
              <div className="text-xs font-medium text-slate-700 mb-3">
                Processing PDF / image pages...
              </div>
            )}

            {activePage ? (
              <div
                ref={stageRef}
                onMouseDown={(e) => {
                  const pt = toPct(e.clientX, e.clientY);
                  dragStartRef.current = pt;
                  setSelection({ x: pt.x, y: pt.y, w: 0, h: 0 });
                }}
                onMouseMove={(e) => {
                  if (!dragStartRef.current) return;
                  const pt = toPct(e.clientX, e.clientY);
                  setSelection({
                    x: Math.min(dragStartRef.current.x, pt.x),
                    y: Math.min(dragStartRef.current.y, pt.y),
                    w: Math.abs(pt.x - dragStartRef.current.x),
                    h: Math.abs(pt.y - dragStartRef.current.y),
                  });
                }}
                onMouseUp={() => {
                  dragStartRef.current = null;
                }}
                className="relative max-w-full shadow-lg bg-white cursor-crosshair select-none border border-slate-300"
              >
                <img
                  src={activePage.dataUrl}
                  alt={activePage.fileName}
                  className="max-h-[68vh] w-auto block pointer-events-none"
                />

                {/* Saved regions indicators */}
                {savedRegions.map((reg) => (
                  <div
                    key={reg.id}
                    style={{
                      left: `${reg.xPct}%`,
                      top: `${reg.yPct}%`,
                      width: `${reg.wPct}%`,
                      height: `${reg.hPct}%`,
                    }}
                    className="absolute border border-dashed border-emerald-600 bg-emerald-500/10 pointer-events-none"
                  >
                    <span className="bg-emerald-700 text-white text-[10px] px-1 rounded-br">
                      {reg.targetFieldName}
                    </span>
                  </div>
                ))}

                {/* Active marquee */}
                {selection && selection.w > 0.5 && (
                  <div
                    style={{
                      left: `${selection.x}%`,
                      top: `${selection.y}%`,
                      width: `${selection.w}%`,
                      height: `${selection.h}%`,
                    }}
                    className="absolute border-2 border-blue-600 bg-blue-500/15 pointer-events-none"
                  />
                )}
              </div>
            ) : (
              <div className="text-center max-w-sm space-y-2 text-slate-500">
                <p className="text-sm font-semibold text-slate-800">
                  No ID Screenshot or PDF Loaded
                </p>
                <p className="text-xs">
                  Upload a customer's Fayda PDF or screenshot on the left, then drag a box around their Portrait or QR code to extract it cleanly.
                </p>
              </div>
            )}
          </main>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-end bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Done</span>
          </button>
        </div>
      </div>
    </div>
  );
};
