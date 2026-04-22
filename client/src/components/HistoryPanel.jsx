import React from 'react';

export default function HistoryPanel({ history, onSelect }) {
  if (history.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-40 text-center">
        <p className="text-sm text-slate-400">No classifications yet.</p>
        <p className="text-xs text-slate-300 mt-1">Results will appear here after each run.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 overflow-y-auto max-h-[calc(100vh-12rem)]">
      {history.map(item => (
        <button
          key={item.id}
          onClick={() => onSelect(item)}
          className="text-left rounded-xl border border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/40 transition-colors p-3 group"
        >
          <div className="flex items-start gap-2">
            {item.imagePreview && (
              <img
                src={item.imagePreview}
                alt=""
                className="w-12 h-12 rounded-lg object-cover flex-shrink-0 border border-slate-100"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-700 truncate group-hover:text-indigo-700">
                {item.result?.category ?? '—'}
              </p>
              <p className="text-xs text-slate-400 truncate">{item.rubricName}</p>
              <div className="flex items-center gap-1 mt-1">
                <div className="flex-1 h-1 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-indigo-400"
                    style={{ width: `${Math.round((item.result?.confidence ?? 0) * 100)}%` }}
                  />
                </div>
                <span className="text-xs text-slate-400 font-mono">
                  {Math.round((item.result?.confidence ?? 0) * 100)}%
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1">{item.timestamp}</p>
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}
