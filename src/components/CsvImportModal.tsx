import React, { useMemo, useState } from 'react';
import { Check, FileSpreadsheet, Upload, X } from 'lucide-react';
import { parseTabularText } from '../utils/formatters';

interface CsvImportModalProps {
  isOpen: boolean;
  fieldNames: string[];
  onClose: () => void;
  onImportRows: (rows: Record<string, string>[], mode: 'replace' | 'append') => void;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  fieldNames,
  onClose,
  onImportRows,
}) => {
  const [rawText, setRawText] = useState('');
  const [hasHeader, setHasHeader] = useState(true);
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace');
  const [columnMap, setColumnMap] = useState<Record<number, string>>({});

  const parsed = useMemo(() => parseTabularText(rawText), [rawText]);

  const headerRow = useMemo(() => {
    if (parsed.length === 0) return [];
    return hasHeader
      ? parsed[0]
      : parsed[0].map((_, idx) => `Column ${idx + 1}`);
  }, [parsed, hasHeader]);

  const dataRows = useMemo(() => {
    if (parsed.length === 0) return [];
    return hasHeader ? parsed.slice(1) : parsed;
  }, [parsed, hasHeader]);

  const effectiveMapping = useMemo(() => {
    const map: Record<number, string> = {};
    headerRow.forEach((colName, idx) => {
      if (columnMap[idx] !== undefined) {
        map[idx] = columnMap[idx];
      } else {
        // Auto-match by exact or fuzzy field name
        const lower = colName.toLowerCase();
        const match =
          fieldNames.find((fn) => fn.toLowerCase() === lower) ||
          fieldNames.find(
            (fn) =>
              fn.toLowerCase().includes(lower) || lower.includes(fn.toLowerCase())
          ) ||
          fieldNames[idx] ||
          '';
        map[idx] = match;
      }
    });
    return map;
  }, [headerRow, columnMap, fieldNames]);

  if (!isOpen) return null;

  const handleCsvFile = (file: File) => {
    const r = new FileReader();
    r.onload = () => {
      setRawText((r.result as string) || '');
      setColumnMap({});
    };
    r.readAsText(file);
  };

  const handleImport = () => {
    const records: Record<string, string>[] = dataRows.map((row) => {
      const obj: Record<string, string> = {};
      row.forEach((cell, idx) => {
        const target = effectiveMapping[idx];
        if (target) obj[target] = cell;
      });
      return obj;
    });
    onImportRows(records, importMode);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-6">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              CSV / Excel Spreadsheet Import
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Upload .CSV File</span>
              <input
                type="file"
                accept=".csv,.tsv,.txt"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleCsvFile(f);
                }}
              />
            </label>

            <div className="flex items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasHeader}
                  onChange={(e) => setHasHeader(e.target.checked)}
                  className="rounded accent-blue-600"
                />
                <span>First row is headers</span>
              </label>

              <select
                value={importMode}
                onChange={(e) => setImportMode(e.target.value as 'replace' | 'append')}
                className="px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded"
              >
                <option value="replace">Fill from ID 01</option>
                <option value="append">Append to queue</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Or paste rows directly from Excel / Google Sheets:
            </label>
            <textarea
              rows={5}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setColumnMap({});
              }}
              placeholder="Full Name (English), Date of Birth, Sex, Phone Number&#10;Abebe Kebede, 1994/05/12 | 2002/01/20, Male, +251 911 234 567"
              className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>

          {headerRow.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800">
                  Column Mapping ({dataRows.length} data row{dataRows.length === 1 ? '' : 's'} detected)
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {headerRow.map((col, idx) => (
                  <div key={idx} className="p-2 bg-slate-50 border border-slate-200 rounded">
                    <div className="text-[11px] font-medium text-slate-600 truncate mb-1">
                      {col}
                    </div>
                    <select
                      value={effectiveMapping[idx] || ''}
                      onChange={(e) =>
                        setColumnMap((prev) => ({ ...prev, [idx]: e.target.value }))
                      }
                      className="w-full px-1.5 py-1 text-xs bg-white border border-slate-200 rounded"
                    >
                      <option value="">-- Skip --</option>
                      {fieldNames.map((fn) => (
                        <option key={fn} value={fn}>
                          {fn}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={dataRows.length === 0}
            onClick={handleImport}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 rounded-md cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Import {dataRows.length} ID{dataRows.length === 1 ? '' : 's'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
