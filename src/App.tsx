import { useCallback, useEffect, useState } from 'react';
import { BatchEditor } from './components/BatchEditor';
import { PrintSheetPreview } from './components/PrintSheetPreview';
import { TemplateDesigner } from './components/TemplateDesigner';
import { TopNav, WorkspaceStep } from './components/TopNav';
import {
  DEFAULT_SHEET_CONFIG,
  ExtractionRegion,
  IdRecord,
  IdTemplate,
  SheetConfig,
} from './types/idStudio';
import { renderPrintSheetToCanvas } from './utils/canvasRenderer';
import {
  createBlankTemplate,
  createEmptyRecords,
  createSampleBatchRecords,
  createSampleIdTemplate,
} from './utils/sampleTemplate';

const STORAGE_KEYS = {
  ACTIVE_TEMPLATE: 'cardpress_active_template_v1',
  SAVED_TEMPLATES: 'cardpress_saved_templates_v1',
  RECORDS: 'cardpress_batch_records_v1',
  SHEET_CONFIG: 'cardpress_sheet_config_v2',
  EXTRACTION_REGIONS: 'cardpress_extraction_regions_v1',
};

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore localStorage quota overflow when large base64 images are loaded
  }
}

function formatCardLabel(idx: number): string {
  const num = idx + 1;
  return `ID Card ${num < 10 ? `0${num}` : num}`;
}

function relabelRecords(list: IdRecord[]): IdRecord[] {
  return list.map((rec, idx) => ({
    ...rec,
    label: formatCardLabel(idx),
  }));
}

export default function App() {
  const [activeStep, setActiveStep] = useState<WorkspaceStep>('designer');

  const [template, setTemplate] = useState<IdTemplate>(() =>
    safeReadJson<IdTemplate>(STORAGE_KEYS.ACTIVE_TEMPLATE, createBlankTemplate())
  );

  const [savedTemplates, setSavedTemplates] = useState<IdTemplate[]>(() =>
    safeReadJson<IdTemplate[]>(STORAGE_KEYS.SAVED_TEMPLATES, [])
  );

  const [records, setRecords] = useState<IdRecord[]>(() =>
    safeReadJson<IdRecord[]>(STORAGE_KEYS.RECORDS, createEmptyRecords(5))
  );

  const [sheetConfig, setSheetConfig] = useState<SheetConfig>(() =>
    safeReadJson<SheetConfig>(STORAGE_KEYS.SHEET_CONFIG, DEFAULT_SHEET_CONFIG)
  );

  const [savedExtractionRegions, setSavedExtractionRegions] = useState<ExtractionRegion[]>(() =>
    safeReadJson<ExtractionRegion[]>(STORAGE_KEYS.EXTRACTION_REGIONS, [])
  );

  const [activeRecordIndex, setActiveRecordIndex] = useState<number>(0);
  const [historyPast, setHistoryPast] = useState<IdTemplate[]>([]);
  const [historyFuture, setHistoryFuture] = useState<IdTemplate[]>([]);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    safeWriteJson(STORAGE_KEYS.ACTIVE_TEMPLATE, template);
  }, [template]);

  useEffect(() => {
    safeWriteJson(STORAGE_KEYS.SAVED_TEMPLATES, savedTemplates);
  }, [savedTemplates]);

  useEffect(() => {
    safeWriteJson(STORAGE_KEYS.RECORDS, records);
  }, [records]);

  useEffect(() => {
    safeWriteJson(STORAGE_KEYS.SHEET_CONFIG, sheetConfig);
  }, [sheetConfig]);

  useEffect(() => {
    safeWriteJson(STORAGE_KEYS.EXTRACTION_REGIONS, savedExtractionRegions);
  }, [savedExtractionRegions]);

  // Re-register uploaded custom fonts whenever active template customFonts change
  useEffect(() => {
    const fonts = template.customFonts || [];
    if (fonts.length === 0) return;

    let cancelled = false;
    const registerFonts = async () => {
      for (const cf of fonts) {
        try {
          const familyName = cf.family.replace(/^"([^"]+)".*$/, '$1');
          const alreadyLoaded = Array.from(document.fonts).some(
            (f) => f.family.replace(/['"]/g, '') === familyName && f.status === 'loaded'
          );
          if (alreadyLoaded) continue;
          const face = new FontFace(familyName, `url(${cf.dataUrl})`);
          const loaded = await face.load();
          if (!cancelled) {
            document.fonts.add(loaded);
          }
        } catch {
          // Ignore malformed custom font data
        }
      }
    };
    void registerFonts();
    return () => {
      cancelled = true;
    };
  }, [template.customFonts]);

  // Keep activeRecordIndex clamped cleanly
  useEffect(() => {
    if (activeRecordIndex >= records.length) {
      setActiveRecordIndex(Math.max(0, records.length - 1));
    }
  }, [records.length, activeRecordIndex]);

  const handleChangeTemplate = useCallback(
    (updater: (prev: IdTemplate) => IdTemplate, recordHistory = true) => {
      setTemplate((prev) => {
        const next = updater(prev);
        if (recordHistory) {
          setHistoryPast((h) => [...h.slice(-39), prev]);
          setHistoryFuture([]);
        }
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setTemplate((curr) => {
        setHistoryFuture((fut) => [curr, ...fut.slice(0, 39)]);
        return previous;
      });
      return past.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistoryFuture((fut) => {
      if (fut.length === 0) return fut;
      const next = fut[0];
      setTemplate((curr) => {
        setHistoryPast((past) => [...past.slice(-39), curr]);
        return next;
      });
      return fut.slice(1);
    });
  }, []);

  const handleSaveTemplateToLibrary = useCallback(() => {
    setSavedTemplates((prev) => {
      const idx = prev.findIndex((t) => t.id === template.id);
      const updated = { ...template, updatedAt: new Date().toISOString() };
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = updated;
        return copy;
      }
      return [updated, ...prev];
    });
  }, [template]);

  const handleLoadTemplateFromLibrary = useCallback((tpl: IdTemplate) => {
    setHistoryPast([]);
    setHistoryFuture([]);
    setTemplate(tpl);
  }, []);

  const handleDeleteTemplateFromLibrary = useCallback((id: string) => {
    setSavedTemplates((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleLoadSampleTemplate = useCallback(() => {
    setHistoryPast([]);
    setHistoryFuture([]);
    setTemplate(createSampleIdTemplate());
    setRecords(createSampleBatchRecords());
    setActiveRecordIndex(0);
  }, []);

  const handleResetBlankTemplate = useCallback(() => {
    setHistoryPast([]);
    setHistoryFuture([]);
    setTemplate(createBlankTemplate());
  }, []);

  const handleUpdateRecordValue = useCallback(
    (index: number, fieldName: string, value: string) => {
      setRecords((prev) =>
        prev.map((rec, i) =>
          i === index
            ? {
                ...rec,
                values: {
                  ...rec.values,
                  [fieldName]: value,
                },
              }
            : rec
        )
      );
    },
    []
  );

  const handleCopyFieldToAll = useCallback((fieldName: string, value: string) => {
    setRecords((prev) =>
      prev.map((rec) => ({
        ...rec,
        values: {
          ...rec.values,
          [fieldName]: value,
        },
      }))
    );
  }, []);

  const handleClearRecord = useCallback((index: number) => {
    setRecords((prev) =>
      prev.map((rec, i) => (i === index ? { ...rec, values: {} } : rec))
    );
  }, []);

  const handleResetBatchToFive = useCallback(() => {
    setRecords(createEmptyRecords(5));
    setActiveRecordIndex(0);
  }, []);

  const handleAddSlots = useCallback((count: number) => {
    setRecords((prev) => {
      const startLen = prev.length;
      const additions: IdRecord[] = Array.from({ length: count }, (_, i) => ({
        id: `card_${Date.now()}_${startLen + i + 1}`,
        label: formatCardLabel(startLen + i),
        values: {},
      }));
      return [...prev, ...additions];
    });
  }, []);

  const handleCloneRecord = useCallback((index: number) => {
    setRecords((prev) => {
      const target = prev[index];
      if (!target) return prev;
      const cloned: IdRecord = {
        id: `card_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        label: '',
        values: { ...target.values },
      };
      const next = [...prev.slice(0, index + 1), cloned, ...prev.slice(index + 1)];
      return relabelRecords(next);
    });
    setActiveRecordIndex(index + 1);
  }, []);

  const handleMoveRecord = useCallback((fromIdx: number, toIdx: number) => {
    setRecords((prev) => {
      if (
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= prev.length ||
        toIdx >= prev.length ||
        fromIdx === toIdx
      ) {
        return prev;
      }
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return relabelRecords(copy);
    });
    setActiveRecordIndex(toIdx);
  }, []);

  const handleDeleteRecord = useCallback((index: number) => {
    setRecords((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((_, i) => i !== index);
      return relabelRecords(next);
    });
    setActiveRecordIndex((curr) => Math.max(0, Math.min(curr, index > 0 ? index - 1 : 0)));
  }, []);

  const handleImportCsvRows = useCallback(
    (rows: Record<string, string>[], mode: 'replace' | 'append') => {
      if (rows.length === 0) return;

      setRecords((prev) => {
        if (mode === 'replace') {
          const targetLen = Math.max(5, rows.length);
          const next = Array.from({ length: targetLen }, (_, idx) => ({
            id: prev[idx]?.id || `card_${Date.now()}_${idx + 1}`,
            label: formatCardLabel(idx),
            values: rows[idx] ? { ...rows[idx] } : {},
          }));
          return next;
        }

        // Append: fill trailing empty slots first, then expand
        const copy = prev.map((r) => ({ ...r, values: { ...r.values } }));
        let insertAt = copy.length;
        for (let i = copy.length - 1; i >= 0; i--) {
          const hasAnyValue = Object.values(copy[i].values).some((v) => v && v.trim() !== '');
          if (hasAnyValue) break;
          insertAt = i;
        }

        for (let r = 0; r < rows.length; r++) {
          const targetIdx = insertAt + r;
          if (targetIdx < copy.length) {
            copy[targetIdx] = {
              ...copy[targetIdx],
              values: { ...copy[targetIdx].values, ...rows[r] },
            };
          } else {
            copy.push({
              id: `card_${Date.now()}_${targetIdx + 1}`,
              label: formatCardLabel(targetIdx),
              values: { ...rows[r] },
            });
          }
        }
        return relabelRecords(copy);
      });

      if (mode === 'replace') {
        setActiveRecordIndex(0);
      }
    },
    []
  );

  const handleFillSampleBatch = useCallback(() => {
    setRecords(createSampleBatchRecords());
    setActiveRecordIndex(0);
  }, []);

  const handleDownloadPng = useCallback(
    async (mirrored = true, sheetStartIndex = 0) => {
      setIsExporting(true);
      try {
        const offscreen = document.createElement('canvas');
        await renderPrintSheetToCanvas(
          offscreen,
          template,
          records,
          {
            ...sheetConfig,
            mirrorHorizontal: mirrored,
          },
          undefined,
          sheetStartIndex
        );

        await new Promise<void>((resolve) => {
          offscreen.toBlob((blob) => {
            if (blob) {
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              const slug = (template.name || 'id_sheet')
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '_')
                .replace(/^_|_$/g, '');
              const sheetNumber = Math.floor(sheetStartIndex / 5) + 1;
              const sheetSuffix = records.length > 5 ? `_sheet${sheetNumber}` : '';
              a.href = url;
              a.download = `${slug}_5up${sheetSuffix}_${mirrored ? 'mirrored' : 'normal'}_2480x3508.png`;
              a.click();
              URL.revokeObjectURL(url);
            }
            resolve();
          }, 'image/png');
        });
      } finally {
        setIsExporting(false);
      }
    },
    [template, records, sheetConfig]
  );

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-50 text-slate-900">
      <TopNav
        activeStep={activeStep}
        recordCount={records.length}
        onSelectStep={setActiveStep}
        onExportPrintPng={() => void handleDownloadPng(true, 0)}
        isExporting={isExporting}
      />

      {activeStep === 'designer' && (
        <TemplateDesigner
          template={template}
          savedTemplates={savedTemplates}
          sampleRecord={records[0] ?? null}
          onChangeTemplate={handleChangeTemplate}
          onUndo={handleUndo}
          onRedo={handleRedo}
          canUndo={historyPast.length > 0}
          canRedo={historyFuture.length > 0}
          onSaveTemplateToLibrary={handleSaveTemplateToLibrary}
          onLoadTemplateFromLibrary={handleLoadTemplateFromLibrary}
          onDeleteTemplateFromLibrary={handleDeleteTemplateFromLibrary}
          onLoadSampleTemplate={handleLoadSampleTemplate}
          onResetBlankTemplate={handleResetBlankTemplate}
          onGoToBatch={() => setActiveStep('batch')}
        />
      )}

      {activeStep === 'batch' && (
        <BatchEditor
          template={template}
          records={records}
          activeIndex={activeRecordIndex}
          savedExtractionRegions={savedExtractionRegions}
          onSaveExtractionRegions={setSavedExtractionRegions}
          onSelectIndex={setActiveRecordIndex}
          onUpdateRecordValue={handleUpdateRecordValue}
          onCopyFieldToAll={handleCopyFieldToAll}
          onClearRecord={handleClearRecord}
          onResetBatchToFive={handleResetBatchToFive}
          onAddSlots={handleAddSlots}
          onCloneRecord={handleCloneRecord}
          onMoveRecord={handleMoveRecord}
          onDeleteRecord={handleDeleteRecord}
          onImportCsvRows={handleImportCsvRows}
          onFillSampleBatch={handleFillSampleBatch}
          onGoToDesigner={() => setActiveStep('designer')}
          onFinishToSheet={() => setActiveStep('sheet')}
        />
      )}

      {activeStep === 'sheet' && (
        <PrintSheetPreview
          template={template}
          records={records}
          sheetConfig={sheetConfig}
          onChangeSheetConfig={setSheetConfig}
          onBackToBatch={() => setActiveStep('batch')}
          onEditRecord={(recordIndex) => {
            setActiveRecordIndex(recordIndex);
            setActiveStep('batch');
          }}
          onDownloadPng={(mirrored, sheetStartIndex) =>
            void handleDownloadPng(mirrored, sheetStartIndex)
          }
          isExporting={isExporting}
        />
      )}
    </div>
  );
}

