import React from 'react';
import { LayoutList, Table2 } from 'lucide-react';

interface ViewToggleProps {
  viewMode: 'list' | 'table';
  onChange: (mode: 'list' | 'table') => void;
}

export const ViewToggle: React.FC<ViewToggleProps> = ({ viewMode, onChange }) => {
  return (
    <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold">
      <button
        type="button"
        onClick={() => onChange('list')}
        className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1 transition ${
          viewMode === 'list'
            ? 'bg-white text-slate-900 shadow-xs'
            : 'text-slate-500 hover:text-slate-800'
        }`}
      >
        <LayoutList className="w-3.5 h-3.5" />
        <span>List</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('table')}
        className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1 transition ${
          viewMode === 'table'
            ? 'bg-white text-slate-900 shadow-xs'
            : 'text-slate-500 hover:text-slate-800'
        }`}
      >
        <Table2 className="w-3.5 h-3.5" />
        <span>Table</span>
      </button>
    </div>
  );
};
