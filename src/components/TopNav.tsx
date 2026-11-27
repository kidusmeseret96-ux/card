import React from 'react';
import { Download } from 'lucide-react';

export type WorkspaceStep = 'designer' | 'batch' | 'sheet';

interface TopNavProps {
  activeStep: WorkspaceStep;
  recordCount: number;
  onSelectStep: (step: WorkspaceStep) => void;
  onExportPrintPng: () => void;
  isExporting: boolean;
}

export const TopNav: React.FC<TopNavProps> = ({
  activeStep,
  recordCount,
  onSelectStep,
  onExportPrintPng,
  isExporting,
}) => {
  const steps: { id: WorkspaceStep; label: string }[] = [
    { id: 'designer', label: '01. Template Designer' },
    { id: 'batch', label: `02. Batch Fill (${recordCount} IDs)` },
    { id: 'sheet', label: '03. Print Sheet' },
  ];

  return (
    <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-8 shrink-0 z-30">
      <button
        type="button"
        onClick={() => onSelectStep('designer')}
        className="text-base font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
      >
        CardPress Studio
      </button>

      <nav className="flex items-center gap-6 overflow-x-auto" aria-label="Workflow steps">
        {steps.map((step) => {
          const isActive = activeStep === step.id;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => onSelectStep(step.id)}
              className={`py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 ${
                isActive
                  ? 'border-blue-600 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              {step.label}
            </button>
          );
        })}
      </nav>

      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onExportPrintPng}
          disabled={isExporting}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{isExporting ? 'Rendering PNG...' : 'Export Print PNG'}</span>
        </button>
      </div>
    </header>
  );
};
