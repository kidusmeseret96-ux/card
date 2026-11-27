import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Calendar,
  ChevronDown,
  ChevronRight,
  Copy,
  CopyCheck,
  Crop,
  FileSpreadsheet,
  Image as ImageIcon,
  Languages,
  Layers,
  Plus,
  RotateCcw,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CardSide,
  ExtractionRegion,
  IdRecord,
  IdTemplate,
  TemplateBox,
} from '../types/idStudio';
import { checkTextBoxOverflow } from '../utils/canvasRenderer';
import {
  addYearsDualExpiry,
  formatDualDateFromEthiopian,
  formatDualDateFromGregorian,
} from '../utils/ethiopianDate';
import {
  formatEthiopianPhone,
  formatFanNumber,
  formatFinNumber,
  toTitleCase,
} from '../utils/formatters';
import { translateEnglishToAmharic } from '../utils/amharicTransliterate';
import { CardCanvasPreview } from './CardCanvasPreview';
import { CsvImportModal } from './CsvImportModal';
import { DocumentExtractorModal } from './DocumentExtractorModal';
import { PhotoStudioModal } from './PhotoStudioModal';

interface BatchEditorProps {
  template: IdTemplate;
  records: IdRecord[];
  activeIndex: number;
  savedExtractionRegions: ExtractionRegion[];
  onSaveExtractionRegions: (regions: ExtractionRegion[]) => void;
  onSelectIndex: (idx: number) => void;
  onUpdateRecordValue: (index: number, fieldName: string, value: string) => void;
  onCopyFieldToAll: (fieldName: string, value: string) => void;
  onClearRecord: (index: number) => void;
  onResetBatchToFive: () => void;
  onAddSlots: (count: number) => void;
  onCloneRecord: (index: number) => void;
  onMoveRecord: (fromIdx: number, toIdx: number) => void;
  onDeleteRecord: (index: number) => void;
  onImportCsvRows: (rows: Record<string, string>[], mode: 'replace' | 'append') => void;
  onFillSampleBatch: () => void;
  onGoToDesigner: () => void;
  onFinishToSheet: () => void;
}

interface UniqueFieldDescriptor {
  fieldName: string;
  groupName: string;
  kinds: Set<TemplateBox['kind']>;
  sides: Set<CardSide>;
  placeholder: string;
  multiline: boolean;
  primaryBox: TemplateBox;
}

export const BatchEditor: React.FC<BatchEditorProps> = ({
  template,
  records,
  activeIndex,
  savedExtractionRegions,
  onSaveExtractionRegions,
  onSelectIndex,
  onUpdateRecordValue,
  onCopyFieldToAll,
  onClearRecord,
  onResetBatchToFive,
  onAddSlots,
  onCloneRecord,
  onMoveRecord,
  onDeleteRecord,
  onImportCsvRows,
  onFillSampleBatch,
  onGoToDesigner,
  onFinishToSheet,
}) => {
  const [previewLayout, setPreviewLayout] = useState<'both' | 'front' | 'back'>('both');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [photoModalState, setPhotoModalState] = useState<{
    fieldName: string;
    aspectRatio: number;
  } | null>(null);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [showExtractorModal, setShowExtractorModal] = useState(false);
  const [dateHelperField, setDateHelperField] = useState<string | null>(null);
  const [dateInputValue, setDateInputValue] = useState('');
  const [dateCalendarMode, setDateCalendarMode] = useState<'gc' | 'ec'>('gc');
  const [amharicHelperField, setAmharicHelperField] = useState<string | null>(null);
  const [amharicInputValue, setAmharicInputValue] = useState('');

  const uniqueFields = useMemo<UniqueFieldDescriptor[]>(() => {
    const map = new Map<string, UniqueFieldDescriptor>();
    for (const box of template.boxes) {
      if (box.kind === 'patch') continue;
      const key = box.fieldName.trim();
      if (!key) continue;
      const existing = map.get(key);
      if (existing) {
        existing.kinds.add(box.kind);
        existing.sides.add(box.side);
        if (box.textStyle.multiline) existing.multiline = true;
      } else {
        map.set(key, {
          fieldName: key,
          groupName: box.groupName?.trim() || (box.kind === 'image' ? 'Photos' : 'General'),
          kinds: new Set([box.kind]),
          sides: new Set([box.side]),
          placeholder: box.placeholder || '',
          multiline: box.kind === 'text' && box.textStyle.multiline,
          primaryBox: box,
        });
      }
    }
    return Array.from(map.values());
  }, [template.boxes]);

  const imageFields = useMemo(
    () => uniqueFields.filter((f) => f.kinds.has('image') && f.kinds.size === 1),
    [uniqueFields]
  );

  const extractableFieldNames = useMemo(
    () =>
      uniqueFields
        .filter((f) => f.kinds.has('image') || f.kinds.has('qrcode') || f.kinds.has('barcode'))
        .map((f) => f.fieldName),
    [uniqueFields]
  );

  const groupedTextFields = useMemo(() => {
    const groups = new Map<string, UniqueFieldDescriptor[]>();
    for (const f of uniqueFields) {
      if (f.kinds.has('image') && f.kinds.size === 1) continue;
      const g = f.groupName || 'General';
      const arr = groups.get(g) || [];
      arr.push(f);
      groups.set(g, arr);
    }
    return Array.from(groups.entries());
  }, [uniqueFields]);

  const activeRecord = records[activeIndex] || records[0];

  const handlePhotoUpload = (fieldName: string, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      onUpdateRecordValue(activeIndex, fieldName, reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const countFilled = (rec: IdRecord) =>
    uniqueFields.filter((f) => Boolean(rec.values[f.fieldName]?.trim())).length;

  const toggleGroup = (name: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  if (uniqueFields.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-50 p-8">
        <div className="max-w-md text-center space-y-4 bg-white border border-slate-200 rounded-xl p-8">
          <h2 className="text-lg font-semibold text-slate-900">No Named Boxes Defined Yet</h2>
          <p className="text-sm text-slate-500">
            First upload your Front & Back ID templates and draw named Text or Photo boxes in the Template Designer.
          </p>
          <button
            type="button"
            onClick={onGoToDesigner}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            <span>Open Template Designer</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden bg-slate-50">
      {/* LEFT SIDEBAR: Unlimited Queue (grouped by 5 per A4 sheet) */}
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col min-h-0 shrink-0">
        <div className="p-3.5 border-b border-slate-200 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900">
              Batch Queue ({records.length} IDs)
            </h2>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {Math.ceil(records.length / 5)} sheet{Math.ceil(records.length / 5) === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onFillSampleBatch}
              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>Sample 5</span>
            </button>
            <button
              type="button"
              onClick={onResetBatchToFive}
              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
              title="Keep template boxes and reset all customer data for a new 5-card batch"
            >
              <RotateCcw className="w-3 h-3" />
              <span>New Batch</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setShowCsvModal(true)}
              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              <FileSpreadsheet className="w-3 h-3 text-emerald-600" />
              <span>CSV Import</span>
            </button>
            <button
              type="button"
              onClick={() => setShowExtractorModal(true)}
              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              <Scissors className="w-3 h-3 text-blue-600" />
              <span>PDF / Crop</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {records.map((rec, idx) => {
            const isSel = idx === activeIndex;
            const filled = countFilled(rec);
            const firstText =
              uniqueFields
                .filter((f) => !(f.kinds.has('image') && f.kinds.size === 1))
                .map((f) => rec.values[f.fieldName])
                .find((v) => v?.trim()) || 'Empty slot';

            const isSheetStart = idx % 5 === 0;
            const sheetNum = Math.floor(idx / 5) + 1;

            return (
              <React.Fragment key={rec.id}>
                {isSheetStart && (
                  <div className="px-2 pt-2 pb-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Sheet {sheetNum} · Rows {(sheetNum - 1) * 5 + 1}–{Math.min(sheetNum * 5, records.length)}
                  </div>
                )}
                <div
                  onClick={() => onSelectIndex(idx)}
                  className={`group px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                    isSel
                      ? 'bg-blue-50 border-blue-300 text-slate-900'
                      : 'bg-white border-transparent hover:bg-slate-50 hover:border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold mb-0.5">
                    <span className="tabular-nums">
                      ID {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="flex items-center gap-0.5">
                      <span className="text-[11px] font-normal text-slate-400 tabular-nums mr-1">
                        {filled}/{uniqueFields.length}
                      </span>
                      <div className="hidden group-hover:flex items-center gap-0.5">
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onMoveRecord(idx, idx - 1);
                            }}
                            className="p-0.5 text-slate-400 hover:text-slate-800 cursor-pointer"
                            title="Move up"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                        )}
                        {idx < records.length - 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onMoveRecord(idx, idx + 1);
                            }}
                            className="p-0.5 text-slate-400 hover:text-slate-800 cursor-pointer"
                            title="Move down"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCloneRecord(idx);
                          }}
                          className="p-0.5 text-slate-400 hover:text-blue-600 cursor-pointer"
                          title="Clone ID to next slot"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        {records.length > 5 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteRecord(idx);
                            }}
                            className="p-0.5 text-slate-400 hover:text-red-600 cursor-pointer"
                            title="Delete slot"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="text-xs text-slate-500 truncate">{firstText}</div>
                </div>
              </React.Fragment>
            );
          })}

          <div className="pt-2 flex items-center gap-1.5 px-1">
            <button
              type="button"
              onClick={() => onAddSlots(1)}
              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>+1 ID</span>
            </button>
            <button
              type="button"
              onClick={() => onAddSlots(5)}
              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>+5 Sheet</span>
            </button>
          </div>
        </div>

        <div className="p-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onFinishToSheet}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <span>Finish & Build Sheet</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>

      {/* CENTER: External Data Entry Form with Collapsible Sections & Smart Helpers */}
      <section className="w-[430px] bg-white border-r border-slate-200 flex flex-col min-h-0 shrink-0">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 tabular-nums">
              ID Card {String(activeIndex + 1).padStart(2, '0')} Details
            </h2>
            <p className="text-xs text-slate-400">
              Same template boxes apply to all {records.length} IDs automatically
            </p>
          </div>
          <button
            type="button"
            onClick={() => onClearRecord(activeIndex)}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-500 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
            title="Clear this ID"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Image / Member Photo Uploads */}
          {imageFields.length > 0 && (
            <div className="space-y-2.5 border border-slate-200 rounded-lg overflow-hidden">
              <button
                type="button"
                onClick={() => toggleGroup('__photos')}
                className="w-full px-3.5 py-2.5 bg-slate-50 flex items-center justify-between text-xs font-semibold text-slate-800 cursor-pointer"
              >
                <span>Member Photos & Images ({imageFields.length})</span>
                {collapsedGroups['__photos'] ? (
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </button>

              {!collapsedGroups['__photos'] && (
                <div className="p-3 space-y-3 bg-white">
                  {imageFields.map((field) => {
                    const val = activeRecord.values[field.fieldName] || '';
                    const aspectRatio =
                      field.primaryBox.width / Math.max(1, field.primaryBox.height);
                    return (
                      <div
                        key={field.fieldName}
                        className="flex items-center gap-3 p-2.5 border border-slate-200 rounded-lg bg-slate-50/60"
                      >
                        {val ? (
                          <img
                            src={val}
                            alt={field.fieldName}
                            className="w-14 h-16 object-cover rounded border border-slate-200 bg-white shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-16 flex items-center justify-center rounded border border-dashed border-slate-300 bg-white text-slate-400 shrink-0">
                            <ImageIcon className="w-5 h-5" />
                          </div>
                        )}

                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold text-slate-800 truncate">
                            {field.fieldName}
                          </div>
                          <div className="text-[11px] text-slate-400 mb-2 capitalize">
                            {Array.from(field.sides).join(' & ')}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <label className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer">
                              <Upload className="w-3 h-3" />
                              <span>{val ? 'Change' : 'Upload'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) handlePhotoUpload(field.fieldName, f);
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setPhotoModalState({
                                  fieldName: field.fieldName,
                                  aspectRatio,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded cursor-pointer"
                            >
                              <Crop className="w-3 h-3" />
                              <span>Crop / Cam</span>
                            </button>
                            {val && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateRecordValue(activeIndex, field.fieldName, '')
                                }
                                className="text-[11px] text-slate-400 hover:text-red-600 px-1 cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Collapsible Sections for Named Text & Code Fields */}
          {groupedTextFields.map(([groupName, fields]) => {
            const isCollapsed = Boolean(collapsedGroups[groupName]);
            return (
              <div
                key={groupName}
                className="border border-slate-200 rounded-lg overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleGroup(groupName)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 flex items-center justify-between text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <span>
                    {groupName} ({fields.length})
                  </span>
                  {isCollapsed ? (
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </button>

                {!isCollapsed && (
                  <div className="p-3.5 space-y-3.5 bg-white">
                    {fields.map((field) => {
                      const val = activeRecord.values[field.fieldName] || '';
                      const sideLabel = Array.from(field.sides).join(' / ');
                      const lowerName = field.fieldName.toLowerCase();
                      const isFan = lowerName.includes('fan');
                      const isFin = lowerName.includes('fin');
                      const isPhone = lowerName.includes('phone') || lowerName.includes('tel');
                      const isDate =
                        lowerName.includes('date') ||
                        lowerName.includes('birth') ||
                        lowerName.includes('expir') ||
                        lowerName.includes('issue');
                      const isName = lowerName.includes('name');
                      const isOverflowing = checkTextBoxOverflow(field.primaryBox, val);

                      return (
                        <div key={field.fieldName} className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-xs font-medium text-slate-800 truncate">
                              {field.fieldName}
                              <span className="ml-1.5 text-[11px] font-normal text-slate-400 capitalize">
                                · {sideLabel}
                              </span>
                            </label>

                            <div className="flex items-center gap-2 shrink-0">
                              {!isFan && !isFin && !isPhone && !isDate && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (amharicHelperField === field.fieldName) {
                                      setAmharicHelperField(null);
                                    } else {
                                      const engPartnerVal =
                                        activeRecord.values['Full Name (English)'] || '';
                                      const seed =
                                        val && /[A-Za-z]/.test(val)
                                          ? val
                                          : lowerName.includes('local') && engPartnerVal
                                          ? engPartnerVal
                                          : '';
                                      setAmharicInputValue(seed);
                                      setAmharicHelperField(field.fieldName);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline cursor-pointer"
                                  title="English to Amharic (ፊደል) Converter"
                                >
                                  <Languages className="w-3 h-3" />
                                  <span>EN→አማ</span>
                                </button>
                              )}
                              {isDate && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDateHelperField(
                                      dateHelperField === field.fieldName ? null : field.fieldName
                                    );
                                    setDateInputValue('');
                                  }}
                                  className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline cursor-pointer"
                                  title="Ethiopian <-> Gregorian Date & Expiry Helper"
                                >
                                  <Calendar className="w-3 h-3" />
                                  <span>EC↔GC</span>
                                </button>
                              )}
                              {isFan && val && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateRecordValue(
                                      activeIndex,
                                      field.fieldName,
                                      formatFanNumber(val)
                                    )
                                  }
                                  className="text-[11px] text-blue-600 hover:underline cursor-pointer"
                                >
                                  4-4-4-4
                                </button>
                              )}
                              {isFin && val && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateRecordValue(
                                      activeIndex,
                                      field.fieldName,
                                      formatFinNumber(val)
                                    )
                                  }
                                  className="text-[11px] text-blue-600 hover:underline cursor-pointer"
                                >
                                  4-4-4
                                </button>
                              )}
                              {isPhone && val && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateRecordValue(
                                      activeIndex,
                                      field.fieldName,
                                      formatEthiopianPhone(val)
                                    )
                                  }
                                  className="text-[11px] text-blue-600 hover:underline cursor-pointer"
                                >
                                  +251
                                </button>
                              )}
                              {isName && val && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateRecordValue(
                                      activeIndex,
                                      field.fieldName,
                                      toTitleCase(val)
                                    )
                                  }
                                  className="text-[11px] text-blue-600 hover:underline cursor-pointer"
                                >
                                  Title
                                </button>
                              )}
                              {val && (
                                <button
                                  type="button"
                                  onClick={() => onCopyFieldToAll(field.fieldName, val)}
                                  className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-blue-600 cursor-pointer"
                                  title="Apply this value to all IDs in the batch"
                                >
                                  <CopyCheck className="w-3 h-3" />
                                  <span>All</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {amharicHelperField === field.fieldName && (
                            <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-md space-y-2 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-800">
                                  English → Amharic (ፊደል) Converter
                                </span>
                                {activeRecord.values['Full Name (English)'] && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setAmharicInputValue(
                                        activeRecord.values['Full Name (English)'] || ''
                                      )
                                    }
                                    className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
                                  >
                                    Use English Name
                                  </button>
                                )}
                              </div>

                              <input
                                type="text"
                                value={amharicInputValue}
                                onChange={(e) => setAmharicInputValue(e.target.value)}
                                placeholder="Type English (e.g. Abebe Kebede, Bole Woreda 03, Male)"
                                className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded"
                              />

                              {amharicInputValue.trim() && (
                                <div className="px-2 py-1.5 bg-white border border-slate-200 rounded text-sm font-medium text-slate-900">
                                  {translateEnglishToAmharic(amharicInputValue)}
                                </div>
                              )}

                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={!amharicInputValue.trim()}
                                  onClick={() => {
                                    const converted = translateEnglishToAmharic(amharicInputValue);
                                    if (converted) {
                                      onUpdateRecordValue(
                                        activeIndex,
                                        field.fieldName,
                                        `${converted} | ${amharicInputValue.trim()}`
                                      );
                                      setAmharicHelperField(null);
                                    }
                                  }}
                                  className="px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 rounded cursor-pointer"
                                >
                                  Insert አማ | EN
                                </button>
                                <button
                                  type="button"
                                  disabled={!amharicInputValue.trim()}
                                  onClick={() => {
                                    const converted = translateEnglishToAmharic(amharicInputValue);
                                    if (converted) {
                                      onUpdateRecordValue(activeIndex, field.fieldName, converted);
                                      setAmharicHelperField(null);
                                    }
                                  }}
                                  className="px-2.5 py-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded cursor-pointer"
                                >
                                  Insert አማርኛ
                                </button>
                              </div>
                            </div>
                          )}

                          {dateHelperField === field.fieldName && (
                            <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-md space-y-2 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-slate-800">
                                  Ethiopian ↔ Gregorian Date Helper
                                </span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setDateCalendarMode('gc')}
                                    className={`px-1.5 py-0.5 rounded text-[11px] cursor-pointer ${
                                      dateCalendarMode === 'gc'
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-white text-slate-600'
                                    }`}
                                  >
                                    From GC
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDateCalendarMode('ec')}
                                    className={`px-1.5 py-0.5 rounded text-[11px] cursor-pointer ${
                                      dateCalendarMode === 'ec'
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-white text-slate-600'
                                    }`}
                                  >
                                    From EC
                                  </button>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={dateInputValue}
                                  onChange={(e) => setDateInputValue(e.target.value)}
                                  placeholder="YYYY/MM/DD (e.g. 1994/05/12)"
                                  className="flex-1 px-2 py-1 text-xs font-mono bg-white border border-slate-200 rounded"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const formatted =
                                      dateCalendarMode === 'gc'
                                        ? formatDualDateFromGregorian(
                                            dateInputValue,
                                            lowerName.includes('expir')
                                          )
                                        : formatDualDateFromEthiopian(
                                            dateInputValue,
                                            lowerName.includes('expir')
                                          );
                                    if (formatted) {
                                      onUpdateRecordValue(
                                        activeIndex,
                                        field.fieldName,
                                        formatted
                                      );
                                      setDateHelperField(null);
                                    }
                                  }}
                                  className="px-2.5 py-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded cursor-pointer"
                                >
                                  Insert
                                </button>
                                {lowerName.includes('expir') && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const base =
                                        dateInputValue ||
                                        new Date().toISOString().slice(0, 10).replace(/-/g, '/');
                                      const exp = addYearsDualExpiry(base, 8);
                                      if (exp) {
                                        onUpdateRecordValue(activeIndex, field.fieldName, exp);
                                        setDateHelperField(null);
                                      }
                                    }}
                                    className="px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer"
                                    title="Add 8 years from date (or today)"
                                  >
                                    +8 Yr
                                  </button>
                                )}
                              </div>
                            </div>
                          )}

                          {val.startsWith('data:image/') ? (
                            <div className="flex items-center justify-between gap-3 p-2 bg-slate-50 border border-slate-200 rounded-md">
                              <div className="flex items-center gap-2.5">
                                <img
                                  src={val}
                                  alt={field.fieldName}
                                  className="h-10 w-auto rounded border border-slate-200 bg-white"
                                />
                                <span className="text-xs text-slate-600">
                                  Cropped image active
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateRecordValue(activeIndex, field.fieldName, '')
                                }
                                className="text-xs text-slate-500 hover:text-red-600 cursor-pointer"
                              >
                                Clear Image
                              </button>
                            </div>
                          ) : field.multiline ? (
                            <textarea
                              rows={2}
                              value={val}
                              onChange={(e) =>
                                onUpdateRecordValue(activeIndex, field.fieldName, e.target.value)
                              }
                              placeholder={field.placeholder || `Enter ${field.fieldName}`}
                              className={`w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white resize-y ${
                                isOverflowing ? 'border-amber-400' : 'border-slate-200'
                              }`}
                            />
                          ) : (
                            <input
                              type="text"
                              value={val}
                              onChange={(e) =>
                                onUpdateRecordValue(activeIndex, field.fieldName, e.target.value)
                              }
                              placeholder={field.placeholder || `Enter ${field.fieldName}`}
                              className={`w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white ${
                                isOverflowing ? 'border-amber-400' : 'border-slate-200'
                              }`}
                            />
                          )}

                          {isOverflowing && (
                            <p className="text-[11px] text-amber-700">
                              Text is tight for this box — consider shortening or widening the box in Designer.
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
          <button
            type="button"
            disabled={activeIndex === 0}
            onClick={() => onSelectIndex(Math.max(0, activeIndex - 1))}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
          >
            Previous ID
          </button>
          {activeIndex < records.length - 1 ? (
            <button
              type="button"
              onClick={() => onSelectIndex(activeIndex + 1)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md cursor-pointer"
            >
              <span>Next: ID {String(activeIndex + 2).padStart(2, '0')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onFinishToSheet}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
            >
              <span>Finish & Build Sheet</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </section>

      {/* RIGHT: Live Real-Time Preview & Quick Switcher Strip */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-studio-mat">
        <div className="h-12 bg-white border-b border-slate-200 px-5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Layers className="w-4 h-4 text-slate-400" />
            <span className="font-semibold text-slate-900 tabular-nums">
              Live Preview · ID Card {String(activeIndex + 1).padStart(2, '0')}
            </span>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {([
              { id: 'both', label: 'Front + Back' },
              { id: 'front', label: 'Front Only' },
              { id: 'back', label: 'Back Only' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPreviewLayout(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  previewLayout === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Active Card Front & Back Live Preview */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center justify-center gap-5">
          <div
            className={`w-full grid gap-5 items-start ${
              previewLayout === 'both'
                ? 'grid-cols-1 xl:grid-cols-2 max-w-5xl'
                : 'grid-cols-1 max-w-xl'
            }`}
          >
            {(previewLayout === 'both' || previewLayout === 'front') && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-600 px-1">
                  <span className="font-semibold text-slate-800">Front Side</span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-500">
                    1073 × 662 px (print)
                  </span>
                </div>
                <div className="rounded-xl overflow-hidden shadow-md bg-white border border-slate-200/80">
                  <CardCanvasPreview
                    template={template}
                    side="front"
                    record={activeRecord}
                    usePlaceholders={false}
                    scale={0.75}
                  />
                </div>
              </div>
            )}

            {(previewLayout === 'both' || previewLayout === 'back') && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-600 px-1">
                  <span className="font-semibold text-slate-800">Back Side</span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-500">
                    1053 × 662 px (print)
                  </span>
                </div>
                <div className="rounded-xl overflow-hidden shadow-md bg-white border border-slate-200/80">
                  <CardCanvasPreview
                    template={template}
                    side="back"
                    record={activeRecord}
                    usePlaceholders={false}
                    scale={0.75}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Current-Sheet 5-Card Proof Strip */}
        <div className="bg-white border-t border-slate-200 px-4 py-3 shrink-0">
          {(() => {
            const sheetIdx = Math.floor(activeIndex / 5);
            const sliceStart = sheetIdx * 5;
            const sheetCards = records.slice(sliceStart, sliceStart + 5);
            return (
              <>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-700">
                    Sheet {sheetIdx + 1} Cards ({sliceStart + 1}–{sliceStart + sheetCards.length})
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Click any card to inspect or edit its fields
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-3">
                  {sheetCards.map((rec, localIdx) => {
                    const globalIdx = sliceStart + localIdx;
                    const isSel = globalIdx === activeIndex;
                    return (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() => onSelectIndex(globalIdx)}
                        className={`p-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          isSel
                            ? 'border-blue-600 bg-blue-50/50'
                            : 'border-slate-200 hover:border-slate-300 bg-slate-50'
                        }`}
                      >
                        <div className="grid grid-cols-2 gap-1 mb-1">
                          <div className="rounded overflow-hidden border border-slate-200 bg-white">
                            <CardCanvasPreview
                              template={template}
                              side="front"
                              record={rec}
                              scale={0.22}
                            />
                          </div>
                          <div className="rounded overflow-hidden border border-slate-200 bg-white">
                            <CardCanvasPreview
                              template={template}
                              side="back"
                              record={rec}
                              scale={0.22}
                            />
                          </div>
                        </div>
                        <div className="text-[11px] font-medium text-slate-700 tabular-nums truncate">
                          ID {String(globalIdx + 1).padStart(2, '0')} · {countFilled(rec)}/
                          {uniqueFields.length}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            );
          })()}
        </div>
      </main>

      {/* Modals */}
      <PhotoStudioModal
        isOpen={Boolean(photoModalState)}
        fieldName={photoModalState?.fieldName || 'Member Photo'}
        initialImageSrc={
          photoModalState ? activeRecord.values[photoModalState.fieldName] : undefined
        }
        aspectRatio={photoModalState?.aspectRatio || 250 / 320}
        onClose={() => setPhotoModalState(null)}
        onSave={(dataUrl) => {
          if (photoModalState) {
            onUpdateRecordValue(activeIndex, photoModalState.fieldName, dataUrl);
          }
        }}
      />

      <CsvImportModal
        isOpen={showCsvModal}
        fieldNames={uniqueFields.map((f) => f.fieldName)}
        onClose={() => setShowCsvModal(false)}
        onImportRows={onImportCsvRows}
      />

      <DocumentExtractorModal
        isOpen={showExtractorModal}
        imageFieldNames={extractableFieldNames}
        activeRecordIndex={activeIndex}
        totalRecords={records.length}
        savedRegions={savedExtractionRegions}
        onSaveRegions={onSaveExtractionRegions}
        onApplyCroppedImage={onUpdateRecordValue}
        onClose={() => setShowExtractorModal(false)}
      />
    </div>
  );
};
